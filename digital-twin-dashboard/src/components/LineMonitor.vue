<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { callUE, registerUEInterfaceFunction, UE_EVENTS } from '../utils/ue-bridge'
import TeamRankingPopup from './TeamRankingPopup.vue'
import AnomalyDetailsPopup from './AnomalyDetailsPopup.vue'

/* ========== 类型 ========== */
type LineStatus = 'normal' | 'warning' | 'critical' | 'pending'

/* ========== 顶部 3 个 KPI 指标（按产线数据计算） ==========
 * 在制品数量      = Σ 客户需求数量 - 实际生产数量
 * 产线整体产出速率 = 可用生产时间 / 实际生产数量   （时间/件）
 * 产品流转节拍    = 可用生产时间 / 客户需求数量   （时间/件）
 * 状态判定：实际产出/客户需求 覆盖率
 */
interface ProductionLine {
  key: string
  name: string
  availableTime:  number  // 可用生产时间（分钟/班次）
  actualOutput:   number  // 实际生产数量（件）
  customerDemand: number  // 客户需求数量（件）
  status:         LineStatus
  statusText:     string
}

const lines = ref<ProductionLine[]>([
  { key: 'prep',     name: '生产准备单元',       availableTime: 480, actualOutput: 45, customerDemand: 48, status: 'normal',   statusText: '正常'     },
  { key: 'valve',    name: '功能阀装配单元',     availableTime: 480, actualOutput: 38, customerDemand: 50, status: 'critical', statusText: '异常'     },
  { key: 'module',   name: '模块组件装配单元',   availableTime: 480, actualOutput: 50, customerDemand: 52, status: 'normal',   statusText: '正常'     },
  { key: 'ctrl',     name: '控制模块装配单元',   availableTime: 480, actualOutput: 36, customerDemand: 48, status: 'critical', statusText: '异常'     },
  { key: 'actuator', name: '作动筒装配单元',     availableTime: 480, actualOutput: 42, customerDemand: 45, status: 'pending',  statusText: '待变'     },
  { key: 'final',    name: '总装单元',           availableTime: 480, actualOutput: 32, customerDemand: 50, status: 'critical', statusText: '异常/待停' },
  { key: 'organize', name: '整理单元',           availableTime: 480, actualOutput: 48, customerDemand: 50, status: 'normal',   statusText: '正常'     },
  { key: 'debug',    name: '调试单元',           availableTime: 480, actualOutput: 40, customerDemand: 45, status: 'warning',  statusText: '预警'     }
])

const activeLine = ref<string>('valve')

/* ========== 产线汇总（计算 KPI 卡片用） ========== */
const totalAvailableTime  = computed(() => lines.value.reduce((s, l) => s + l.availableTime,  0))
const totalActualOutput   = computed(() => lines.value.reduce((s, l) => s + l.actualOutput,   0))
const totalCustomerDemand = computed(() => lines.value.reduce((s, l) => s + l.customerDemand, 0))

/* 在制品数量：客户需求总量 - 实际产出总量（待生产件数） */
const kpiInProcess = computed(() => totalCustomerDemand.value - totalActualOutput.value)

/* 产线整体产出速率 = 可用生产时间 / 实际生产数量（分钟/件 → 显示为秒/件） */
const kpiOutputRate = computed(() => {
  if (totalActualOutput.value <= 0) return 0
  return Math.round((totalAvailableTime.value / totalActualOutput.value) * 60)
})

/* 产品流转节拍 = 可用生产时间 / 客户需求数量（秒/件） */
const kpiBeatActual = computed(() => {
  if (totalCustomerDemand.value <= 0) return 0
  return Math.round((totalAvailableTime.value / totalCustomerDemand.value) * 60)
})

/* 状态判定：实际产出对客户需求的覆盖率 */
const beatStatus = computed<'normal' | 'warning' | 'critical'>(() => {
  if (totalCustomerDemand.value <= 0) return 'normal'
  const coverage = totalActualOutput.value / totalCustomerDemand.value
  if (coverage < 0.80) return 'critical'
  if (coverage < 0.92) return 'warning'
  return 'normal'
})

/* 单条产线的派生指标（用于产线列表展示） */
const lineRate = (l: ProductionLine) => {
  if (l.actualOutput <= 0) return 0
  return Math.round((l.availableTime / l.actualOutput) * 60)
}
const lineTakt = (l: ProductionLine) => {
  if (l.customerDemand <= 0) return 0
  return Math.round((l.availableTime / l.customerDemand) * 60)
}
const lineCoverage = (l: ProductionLine) => {
  if (l.customerDemand <= 0) return 0
  return Math.round((l.actualOutput / l.customerDemand) * 100)
}

/* ========== 班组绩效 TOP 3 ========== */
interface TeamPerformance {
  rank: number
  name: string
  alignment: string
  progress: string
  perCapita: number
  timeUtil: number
  skillMatch: number
  score: number
}

const teamTop3 = ref<TeamPerformance[]>([
  { rank: 1, name: '功能阀装配组',     alignment: '班前对齐',                          progress: '5/5', perCapita: 1.3,  timeUtil: 72.6, skillMatch: 66.7, score: 42.9 },
  { rank: 2, name: '作动筒装配组',     alignment: '作动筒装配单元 · 班组',              progress: '2/5', perCapita: 1.1,  timeUtil: 65.0, skillMatch: 60.0, score: 42.9 },
  { rank: 3, name: '模块组件装配组',   alignment: '模块组件装配单元 · 班组',            progress: '1/5', perCapita: 0.9,  timeUtil: 58.0, skillMatch: 55.0, score: 38.5 }
])

/* 完整排名数据（由 UE 端 updateTeamPerformance 推送，无推送时 Popup 内置 mock） */
const fullRanking = ref<any[]>([])

const showFullRanking = ref(false)
const toggleFullRanking = () => {
  showFullRanking.value = !showFullRanking.value
  callUE('onTeamRankingToggle', { visible: showFullRanking.value })
}
const closeFullRanking = () => { showFullRanking.value = false }

/** 弹层内点击「定位到该班组产线」 */
const onPopupLocate = (team: any) => {
  if (!team) return
  const key = team.lineKey || team.key
  if (key) {
    activeLine.value = key
    const line = lines.value.find(l => l.key === key)
    if (line) viewTitle.value.line = line.name
    callUE(UE_EVENTS.LINE_FOCUS, {
      lineKey:   key,
      lineName:  team.lineName || line?.name || key,
      status:    line?.status,
      source:    'team-ranking-popup',
      teamName:  team.name,
      workerId:  team.workerId,
      timestamp: Date.now()
    })
  }
  showFullRanking.value = false
}

/* ========== 3D 视图 - 标题信息 ========== */
const viewTitle = ref({
  scope: '厂房全景',
  flow:  '产品流转航线',
  line:  '功能阀装配单元',
  product: 'FV-A01',
  pOrder: 'P0282607-001',
  workOrder: 'W02610729-003',
  sn: 'SN-20260729-0009'
})

/* ========== 历史回放 ========== */
// 14 个时间节点 = 7 天 × 每天 2 个（12:00 / 21:00）
const DAYS_IN_WEEK = 7
const NODES_PER_DAY = 2
const TOTAL_NODES = DAYS_IN_WEEK * NODES_PER_DAY // 14

const replayStartDate = ref<Date>(parseDate('2026-08-14'))
const replayNodeIndex = ref<number>(0)
const showCalendar = ref(false)
const calendarMonth = ref<Date>(new Date(replayStartDate.value))
const isDragging = ref(false)
const sliderEl = ref<HTMLElement | null>(null)

function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d, 0, 0, 0, 0)
}

function fmtDateShort(d: Date): string {
  return `${d.getMonth() + 1}/${String(d.getDate()).padStart(2, '0')}`
}

function fmtTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

function startOfDay(d: Date): Date {
  const r = new Date(d)
  r.setHours(0, 0, 0, 0)
  return r
}

/** 14 个时间节点对应的实际时间 */
const nodeTimes = computed<Date[]>(() => {
  const arr: Date[] = []
  for (let i = 0; i < TOTAL_NODES; i++) {
    const day = Math.floor(i / NODES_PER_DAY)
    const slot = i % NODES_PER_DAY
    const date = addDays(replayStartDate.value, day)
    date.setHours(slot === 0 ? 12 : 21, 0, 0, 0)
    arr.push(date)
  }
  return arr
})

/** 当前选中的时间节点 */
const selectedTime = computed<Date>(() => nodeTimes.value[replayNodeIndex.value])

/** 滑块进度百分比 */
const sliderPercent = computed(() => {
  if (TOTAL_NODES <= 1) return 0
  return (replayNodeIndex.value / (TOTAL_NODES - 1)) * 100
})

/** 7 天日期标签 */
const dayLabels = computed(() => {
  const arr: { date: Date; label: string; isToday: boolean }[] = []
  const today = startOfDay(new Date())
  for (let i = 0; i < DAYS_IN_WEEK; i++) {
    const d = addDays(replayStartDate.value, i)
    arr.push({
      date: d,
      label: fmtDateShort(d),
      isToday: startOfDay(d).getTime() === today.getTime()
    })
  }
  return arr
})

/** 周区间文案 */
const weekRangeLabel = computed(() => {
  const start = replayStartDate.value
  const end = addDays(replayStartDate.value, 6)
  return `${fmtDateShort(start)} ~ ${fmtDateShort(end)}`
})

/** 拖拽中节流上报：每 200ms 最多发一次 */
let lastDragMoveAt = 0
const DRAG_MOVE_THROTTLE_MS = 200

const setReplayNode = (idx: number, source: 'click' | 'drag' = 'click') => {
  const clamped = Math.max(0, Math.min(TOTAL_NODES - 1, idx))
  if (clamped === replayNodeIndex.value) return
  replayNodeIndex.value = clamped
  const t = nodeTimes.value[clamped]
  const payload = {
    index: clamped,
    day:   Math.floor(clamped / NODES_PER_DAY),
    slot:  clamped % NODES_PER_DAY,
    time:  t.toISOString(),
    source
  }
  // 点击 与 拖拽中 走不同事件
  if (source === 'drag') {
    const now = Date.now()
    if (now - lastDragMoveAt < DRAG_MOVE_THROTTLE_MS) return
    lastDragMoveAt = now
    callUE(UE_EVENTS.REPLAY_NODE_DRAG_MOVE, payload)
  } else {
    callUE(UE_EVENTS.REPLAY_NODE_CLICK, payload)
  }
}

const toggleReplayRealTime = () => {
  callUE(UE_EVENTS.REPLAY_REALTIME, {
    fromTime: selectedTime.value.toISOString(),
    fromIndex: replayNodeIndex.value
  })
}

const setReplayStartDate = (date: Date) => {
  replayStartDate.value = startOfDay(date)
  calendarMonth.value = new Date(replayStartDate.value)
  showCalendar.value = false
  if (replayNodeIndex.value >= TOTAL_NODES) replayNodeIndex.value = 0
  callUE(UE_EVENTS.REPLAY_DATE_SELECT, {
    startDate: replayStartDate.value.toISOString(),
    spanDays:  DAYS_IN_WEEK
  })
}

const toggleCalendar = () => {
  showCalendar.value = !showCalendar.value
  if (showCalendar.value) {
    calendarMonth.value = new Date(replayStartDate.value)
  }
  callUE(UE_EVENTS.REPLAY_CALENDAR_TOGGLE, {
    visible: showCalendar.value
  })
}

const closeCalendar = () => {
  if (!showCalendar.value) return
  showCalendar.value = false
  callUE(UE_EVENTS.REPLAY_CALENDAR_TOGGLE, { visible: false })
}

/* 日历网格 */
const calendarGrid = computed(() => {
  const year = calendarMonth.value.getFullYear()
  const month = calendarMonth.value.getMonth()
  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)
  const startDayOfWeek = firstDay.getDay()
  const daysInMonth = lastDay.getDate()

  const grid: ({ date: Date } | null)[] = []
  for (let i = 0; i < startDayOfWeek; i++) grid.push(null)
  for (let d = 1; d <= daysInMonth; d++) {
    grid.push({ date: new Date(year, month, d) })
  }
  while (grid.length % 7 !== 0) grid.push(null)
  return grid
})

const isStartDate = (date: Date) =>
  startOfDay(date).getTime() === startOfDay(replayStartDate.value).getTime()

const isInRange = (date: Date) => {
  const s = startOfDay(replayStartDate.value).getTime()
  const e = startOfDay(addDays(replayStartDate.value, 6)).getTime()
  const t = startOfDay(date).getTime()
  return t >= s && t <= e
}

const prevMonth = () => {
  calendarMonth.value = new Date(calendarMonth.value.getFullYear(), calendarMonth.value.getMonth() - 1, 1)
}
const nextMonth = () => {
  calendarMonth.value = new Date(calendarMonth.value.getFullYear(), calendarMonth.value.getMonth() + 1, 1)
}

/* 滑块拖拽 */
const updateNodeFromPointer = (clientX: number) => {
  if (!sliderEl.value) return
  const rect = sliderEl.value.getBoundingClientRect()
  const x = clientX - rect.left
  const percent = Math.max(0, Math.min(100, (x / rect.width) * 100))
  const idx = Math.round((percent / 100) * (TOTAL_NODES - 1))
  setReplayNode(idx, 'drag')
}

const onSliderMouseDown = (e: MouseEvent) => {
  isDragging.value = true
  // 拖拽开始：上报起点
  callUE(UE_EVENTS.REPLAY_NODE_DRAG_START, {
    startIndex: replayNodeIndex.value,
    startTime:  selectedTime.value.toISOString()
  })
  updateNodeFromPointer(e.clientX)
}

const onDocumentMouseMove = (e: MouseEvent) => {
  if (!isDragging.value) return
  updateNodeFromPointer(e.clientX)
}

const onDocumentMouseUp = () => {
  if (!isDragging.value) return
  isDragging.value = false
  // 拖拽结束：上报最终落点
  const t = nodeTimes.value[replayNodeIndex.value]
  callUE(UE_EVENTS.REPLAY_NODE_DRAG_END, {
    endIndex: replayNodeIndex.value,
    endTime:  t.toISOString()
  })
}

onMounted(() => {
  document.addEventListener('mousemove', onDocumentMouseMove)
  document.addEventListener('mouseup',   onDocumentMouseUp)
})
onUnmounted(() => {
  document.removeEventListener('mousemove', onDocumentMouseMove)
  document.removeEventListener('mouseup',   onDocumentMouseUp)
})

/* ========== 产线选择 ========== */
/**
 * 产线快速定位：使用通用聚焦事件 `onLineFocus` 一次完成，
 * UE 端按 `lineKey` / `lineName` 自行匹配 8 个生产单元中的目标。
 */
const selectLine = (key: string) => {
  activeLine.value = key
  const line = lines.value.find(l => l.key === key)
  if (line) {
    viewTitle.value.line = line.name
  }

  callUE(UE_EVENTS.LINE_FOCUS, {
    lineKey:   key,
    lineName:  line?.name || key,
    status:    line?.status,
    timestamp: Date.now()
  })
}

/* ========== 右侧 - 异常处置 ========== */
const anomalySummary = ref({
  total: 72,
  critical: 1,
  warning: 5,
  longestStay: 72
})

interface AnomalyLine {
  key: string
  name: string
  station: string
  stayMinutes: number
  count: number
}

const anomalyLines = ref<AnomalyLine[]>([
  { key: 'final',    name: '总装单元',         station: '总装工位3',         stayMinutes: 72, count: 1 },
  { key: 'valve',    name: '功能阀装配单元',   station: '功能阀装配工作站1', stayMinutes: 18, count: 1 },
  { key: 'module',   name: '模块组件装配单元', station: '模块装配工作站',   stayMinutes: 10, count: 1 }
])

/* 完整明细数据（由 UE 端 updateAnomalyMonitor 推送，无推送时 Popup 内置 mock） */
const fullAnomalyDetails = ref<any[]>([])
const showAnomalyDetails = ref(false)

const viewAllAnomalies = () => {
  showAnomalyDetails.value = true
  callUE('onViewAllAnomalies', { source: 'line-monitor' })
}
const closeAnomalyDetails = () => { showAnomalyDetails.value = false }

/** 异常明细弹层「定位到该产线场景」回调 */
const onAnomalyDetailsLocate = (line: any) => {
  if (!line) return
  const key = line.lineKey || line.key
  if (key) {
    activeLine.value = key
    const ln = lines.value.find(l => l.key === key)
    if (ln) viewTitle.value.line = ln.name
    callUE(UE_EVENTS.LINE_FOCUS, {
      lineKey:  key,
      lineName: line.name,
      status:   line.status,
      source:   'anomaly-details-popup',
      timestamp: Date.now()
    })
  }
  showAnomalyDetails.value = false
}

const selectAnomalyLine = (al: AnomalyLine) => {
  callUE('onAnomalyLineFocus', {
    line: al.key,
    station: al.station,
    stayMinutes: al.stayMinutes,
    source: 'anomaly-panel'
  })
}

/* ========== UE 接口：全产线异常监控（含明细弹层数据） ========== */
/*
 * updateAnomalyMonitor(data)
 *   完整更新异常面板（汇总 + 简表 + 弹层明细）
 *
 * 入参 JSON 案例（最小集 - 仅更新汇总）:
 * {
 *   "summary": {
 *     "total":       72,
 *     "critical":    1,
 *     "warning":     5,
 *     "longestStay": 72
 *   }
 * }
 *
 * 入参 JSON 案例（完整 - 汇总 + 简表）:
 * {
 *   "summary": {
 *     "total":       86,
 *     "critical":    2,
 *     "warning":     7,
 *     "longestStay": 95
 *   },
 *   "lines": [
 *     { "key": "final",    "name": "总装单元",         "station": "总装工位3",         "stayMinutes": 95, "count": 2 },
 *     { "key": "valve",    "name": "功能阀装配单元",   "station": "功能阀装配工作站1", "stayMinutes": 32, "count": 1 },
 *     { "key": "ctrl",     "name": "控制模块装配单元", "station": "控制模块装配工位2", "stayMinutes": 18, "count": 1 }
 *   ]
 * }
 *
 * 入参 JSON 案例（含完整明细 - 弹层使用）:
 * {
 *   "summary": { "total": 67, "critical": 1, "warning": 5, "longestStay": 72 },
 *   "lines":   [ { "key":"actuator","name":"作动器装调产线","station":"作动器整理工作站3","stayMinutes":72,"count":2 } ],
 *   "details": [
 *     { "id":"L01", "name":"功能阀组件产线",       "lineKey":"valve",    "status":"critical", "inProcess":13, "outputRate":0.9, "actualTakt":541, "standardTakt":540, "watchCount":1, "stations":[] },
 *     { "id":"L02", "name":"壳体组件装调产线",     "lineKey":"final",    "status":"normal",   "inProcess":13, "outputRate":0.9, "actualTakt":543, "standardTakt":540, "watchCount":1, "stations":[] },
 *     { "id":"L03", "name":"门筒分离组件装调产线", "lineKey":"module",   "status":"critical", "inProcess":13, "outputRate":0.9, "actualTakt":544, "standardTakt":540, "watchCount":1, "stations":[] },
 *     { "id":"L04", "name":"作动筒装调产线",       "lineKey":"actuator", "status":"critical", "inProcess":13, "outputRate":0.9, "actualTakt":546, "standardTakt":540, "watchCount":1, "stations":[] },
 *     { "id":"L05", "name":"作动器装调产线",       "lineKey":"actuator", "status":"paused",   "inProcess":15, "outputRate":0.6, "actualTakt":547, "standardTakt":540, "watchCount":2,
 *       "stations":[
 *         { "id":"S01", "name":"作动器整理工作站3", "stationNo":"工位卡塞", "desc":"未响应",                 "sn":"SN-20260729-0009", "stayMinutes":72, "type":"anomaly" },
 *         { "id":"S02", "name":"作动器调试工作站", "stationNo":"节拍滞留", "desc":"未关联 SN · 节拍滞留", "sn":"",                "stayMinutes":10, "type":"block"   }
 *       ]
 *     }
 *   ]
 * }
 *
 * 入参 JSON 案例（仅更新列表）:
 * {
 *   "lines": [
 *     { "key": "debug",    "name": "调试单元",         "station": "调试工位1",         "stayMinutes": 45, "count": 1 }
 *   ]
 * }
 *
 * 入参 JSON 案例（字符串形式）:
 * '{"summary":{"total":50,"critical":1,"warning":3,"longestStay":50},"lines":[{"key":"actuator","name":"作动筒装配单元","station":"作动筒装配工位2","stayMinutes":50,"count":1}]}'
 */
const updateAnomalyMonitor = (data: any) => {
  const payload = typeof data === 'string' ? JSON.parse(data) : (data || {})
  if (payload.summary && typeof payload.summary === 'object') {
    const s = payload.summary
    if (typeof s.total      === 'number') anomalySummary.value.total      = s.total
    if (typeof s.critical   === 'number') anomalySummary.value.critical   = s.critical
    if (typeof s.warning    === 'number') anomalySummary.value.warning    = s.warning
    if (typeof s.longestStay=== 'number') anomalySummary.value.longestStay= s.longestStay
  }
  if (Array.isArray(payload.lines)) {
    anomalyLines.value = payload.lines
  }
  if (Array.isArray(payload.details)) {
    // 弹层明细数据：字段级清洗
    fullAnomalyDetails.value = payload.details
      .filter((it: any) => it && typeof it === 'object' && typeof it.id === 'string')
      .map((it: any) => ({
        id:            it.id,
        name:          typeof it.name          === 'string' ? it.name          : '',
        lineKey:       typeof it.lineKey       === 'string' ? it.lineKey       : '',
        status:        typeof it.status        === 'string' ? it.status        : 'normal',
        inProcess:     typeof it.inProcess     === 'number' ? it.inProcess     : 0,
        outputRate:    typeof it.outputRate    === 'number' ? it.outputRate    : 0,
        actualTakt:    typeof it.actualTakt    === 'number' ? it.actualTakt    : 0,
        standardTakt:  typeof it.standardTakt  === 'number' ? it.standardTakt  : 0,
        watchCount:    typeof it.watchCount    === 'number' ? it.watchCount    : 0,
        stations: Array.isArray(it.stations)
          ? it.stations
              .filter((st: any) => st && typeof st === 'object')
              .map((st: any) => ({
                id:          typeof st.id          === 'string' ? st.id          : '',
                name:        typeof st.name        === 'string' ? st.name        : '',
                stationNo:   typeof st.stationNo   === 'string' ? st.stationNo   : '',
                desc:        typeof st.desc        === 'string' ? st.desc        : '',
                sn:          typeof st.sn          === 'string' ? st.sn          : '',
                stayMinutes: typeof st.stayMinutes === 'number' ? st.stayMinutes : 0,
                type:        typeof st.type        === 'string' ? st.type        : 'anomaly'
              }))
          : []
      }))
    console.log(`[AnomalyMonitor] 弹层明细 ${fullAnomalyDetails.value.length} 条已更新`)
  }
}

// 字段说明
// 字段	类型	必填	说明
// summary.total	number	否	异常总件数（汇总区大数字）
// summary.critical	number	否	红色"异常"数
// summary.warning	number	否	黄色"预警"数
// summary.longestStay	number	否	最长停留时长（分钟）
// lines[].key	string	是	产线 key（与产线列表 key 对应，点击可联动）
// lines[].name	string	是	产线显示名
// lines[].station	string	是	异常工位名称
// lines[].stayMinutes	number	是	当前最长停留分钟数
// lines[].count	number	是	该产线异常件数
// 接口设计要点
// 增量更新友好：summary 和 lines 都是可选字段，未传则保留原值，便于 UE 端"只更新我关心的部分"
// 类型宽松：所有 number 字段用 typeof === 'number' 校验，避免 UE 端传字符串时崩溃
// 字符串兼容：data 接受 JSON 字符串或已解析对象（直接传对象也支持）
// 三组别名：updateAnomalyMonitor / updateAnomalyPanel / updateAnomalyData 指向同一函数，UE 端可用任意一种命名约定
// 联动事件：点击异常条目时同时触发 selectAnomalyLine → 同步切到对应产线 + 向 UE 发送 onAnomalyLineFocus 事件

registerUEInterfaceFunction('updateAnomalyMonitor', updateAnomalyMonitor)
registerUEInterfaceFunction('updateAnomalyPanel',   updateAnomalyMonitor)
registerUEInterfaceFunction('updateAnomalyData',    updateAnomalyMonitor)

/* ========== 右侧 - 执行看板（订单 → 工位 → 工单，3 级导航） ========== */
/**
 * 数据模型（3 级嵌套）
 *  ProductionOrder：单个生产订单
 *    - 订单号 / 产品 SN / 起止时间 / 状态
 *    - 工位列表 stations
 *  WorkStation：订单下的物理工位
 *    - 工位名称 / 工位 ID
 *    - 人员列表 personnel
 *    - 工单列表 workOrders
 *  WorkOrder：工位上的工序工单
 *    - 工单 ID / 工时 / 加工 SN / 批次 / 工序名称 / 状态 / 故障原因
 */
interface WorkOrder {
  workOrderId: string                       // 工单 ID
  workHours: number                         // 工时（分钟）
  productSn: string                         // 加工的产品 SN
  batch: string                             // 批次
  processName: string                       // 工序名称
  status: 'pending' | 'running' | 'finished' | 'fault' | 'paused'
  faultReason?: string                      // 故障原因（fault/paused 时存在）
  startTime?: string                        // 工单开始时间
  endTime?: string                          // 工单结束时间
}

interface Personnel {
  id: string                                // 人员 ID
  name: string                              // 姓名
  role: string                              // 角色（操作员/班组长/质检员）
}

interface WorkStation {
  stationId: string                         // 工位 ID
  stationName: string                       // 工位名称
  personnel: Personnel[]                    // 人员列表
  workOrders: WorkOrder[]                   // 工单列表
}

interface ProductionOrder {
  orderId: string                           // 订单号（搜索主键）
  productSn: string                         // 产品 SN（搜索主键）
  productName: string                       // 产品名称
  productType: string                       // 产品型号
  startTime: string                         // 订单开始时间
  endTime: string                           // 订单结束时间（— 表示进行中）
  status: 'waiting' | 'running' | 'finished' | 'paused'
  stations: WorkStation[]                   // 工位列表
}

const productionOrders = ref<ProductionOrder[]>([
  {
    orderId: 'PQ282607-001',
    productSn: 'SN-20260729-0009',
    productName: '功能阀组件',
    productType: 'FV-A01',
    startTime: '07-28 21:00',
    endTime:   '—',
    status: 'running',
    stations: [
      {
        stationId: 'ST-001', stationName: '生产准备工位',
        personnel: [
          { id: 'P01', name: '张建国', role: '操作员' },
          { id: 'P02', name: '李志强', role: '操作员' }
        ],
        workOrders: [
          { workOrderId: 'W02610729-001', workHours: 45, productSn: 'SN-20260729-0009', batch: 'BAT-20260729-A', processName: '生产准备', status: 'finished', startTime: '07-28 21:00', endTime: '07-28 21:45' }
        ]
      },
      {
        stationId: 'ST-002', stationName: '壳体加工工位',
        personnel: [
          { id: 'P03', name: '王明',   role: '操作员' },
          { id: 'P04', name: '赵小红', role: '质检员' }
        ],
        workOrders: [
          { workOrderId: 'W02610729-002', workHours: 60, productSn: 'SN-20260729-0009', batch: 'BAT-20260729-A', processName: '壳体加工', status: 'finished', startTime: '07-28 21:45', endTime: '07-28 22:45' }
        ]
      },
      {
        stationId: 'ST-003', stationName: '功能阀装配工位',
        personnel: [
          { id: 'P05', name: '陈大伟', role: '班组长' },
          { id: 'P06', name: '孙丽',   role: '操作员' },
          { id: 'P07', name: '周建',   role: '操作员' }
        ],
        workOrders: [
          { workOrderId: 'W02610729-003', workHours: 90, productSn: 'SN-20260729-0009', batch: 'BAT-20260729-A', processName: '功能阀装配', status: 'running', startTime: '07-28 22:45', endTime: '—' }
        ]
      },
      {
        stationId: 'ST-004', stationName: '模块组件装配工位',
        personnel: [
          { id: 'P08', name: '吴军', role: '操作员' }
        ],
        workOrders: [
          { workOrderId: 'W02610729-004', workHours: 70, productSn: 'SN-20260729-0009', batch: 'BAT-20260729-A', processName: '模块组件装配', status: 'pending', startTime: '—', endTime: '—' }
        ]
      },
      {
        stationId: 'ST-005', stationName: '总装工位',
        personnel: [
          { id: 'P09', name: '郑爽',   role: '操作员' },
          { id: 'P10', name: '冯志远', role: '操作员' }
        ],
        workOrders: [
          { workOrderId: 'W02610729-005', workHours: 80, productSn: 'SN-20260729-0009', batch: 'BAT-20260729-A', processName: '总装', status: 'pending', startTime: '—', endTime: '—' },
          { workOrderId: 'W02610729-006', workHours: 40, productSn: 'SN-20260729-0009', batch: 'BAT-20260729-A', processName: '调试', status: 'pending', startTime: '—', endTime: '—' }
        ]
      }
    ]
  },
  {
    orderId: 'PQ282607-002',
    productSn: 'SN-20260730-0002',
    productName: '壳体组件',
    productType: 'FV-B02',
    startTime: '07-29 06:00',
    endTime:   '07-29 18:30',
    status: 'finished',
    stations: [
      {
        stationId: 'ST-101', stationName: '壳体加工工位 A',
        personnel: [
          { id: 'P11', name: '何明', role: '操作员' }
        ],
        workOrders: [
          { workOrderId: 'W02610730-001', workHours: 40, productSn: 'SN-20260730-0002', batch: 'BAT-20260730-B', processName: '壳体加工', status: 'finished', startTime: '07-29 06:00', endTime: '07-29 06:40' },
          { workOrderId: 'W02610730-002', workHours: 50, productSn: 'SN-20260730-0002', batch: 'BAT-20260730-B', processName: '壳体装配', status: 'finished', startTime: '07-29 06:40', endTime: '07-29 07:30' }
        ]
      },
      {
        stationId: 'ST-102', stationName: '总装工位 B',
        personnel: [
          { id: 'P12', name: '吕芳', role: '班组长' },
          { id: 'P13', name: '钱伟', role: '操作员' }
        ],
        workOrders: [
          { workOrderId: 'W02610730-003', workHours: 60, productSn: 'SN-20260730-0002', batch: 'BAT-20260730-B', processName: '总装', status: 'finished', startTime: '07-29 07:30', endTime: '07-29 08:30' },
          { workOrderId: 'W02610730-004', workHours: 35, productSn: 'SN-20260730-0002', batch: 'BAT-20260730-B', processName: '调试', status: 'finished', startTime: '07-29 08:30', endTime: '07-29 09:05' }
        ]
      }
    ]
  },
  {
    orderId: 'PQ282607-003',
    productSn: 'SN-20260730-0007',
    productName: '作动筒组件',
    productType: 'AC-D04',
    startTime: '07-29 14:00',
    endTime:   '—',
    status: 'paused',
    stations: [
      {
        stationId: 'ST-201', stationName: '生产准备工位 2',
        personnel: [
          { id: 'P14', name: '马超', role: '操作员' }
        ],
        workOrders: [
          { workOrderId: 'W02610730-101', workHours: 30, productSn: 'SN-20260730-0007', batch: 'BAT-20260730-D', processName: '生产准备', status: 'finished', startTime: '07-29 14:00', endTime: '07-29 14:30' }
        ]
      },
      {
        stationId: 'ST-202', stationName: '作动筒装配工位',
        personnel: [
          { id: 'P15', name: '韩磊', role: '班组长' },
          { id: 'P16', name: '杨光', role: '操作员' },
          { id: 'P17', name: '尤丽', role: '操作员' },
          { id: 'P18', name: '许峰', role: '质检员' }
        ],
        workOrders: [
          { workOrderId: 'W02610730-102', workHours: 55, productSn: 'SN-20260730-0007', batch: 'BAT-20260730-D', processName: '壳体加工',   status: 'finished', startTime: '07-29 14:30', endTime: '07-29 15:25' },
          { workOrderId: 'W02610730-103', workHours: 80, productSn: 'SN-20260730-0007', batch: 'BAT-20260730-D', processName: '作动筒装配', status: 'fault',     startTime: '07-29 15:25', endTime: '—', faultReason: '工位卡塞 · 治具偏移 · 已停机 42 分钟，需人工复位' }
        ]
      },
      {
        stationId: 'ST-203', stationName: '总装工位 2',
        personnel: [
          { id: 'P19', name: '邹宇', role: '操作员' }
        ],
        workOrders: [
          { workOrderId: 'W02610730-104', workHours: 65, productSn: 'SN-20260730-0007', batch: 'BAT-20260730-D', processName: '总装', status: 'pending', startTime: '—', endTime: '—' }
        ]
      }
    ]
  }
])

/* ========== UE 接口：执行看板 - 订单列表更新 ========== */
/**
 * updateProductionOrders(data)
 * 由 UE 端在订单数据变更时调用，把订单列表（含工位、工单、人员）整体推送到前端。
 * 入参支持对象或 JSON 字符串；任意子段缺失都不会报错，会跳过该子项。
 * 兼容三种命名约定：updateProductionOrders / updateOrderList / refreshProductionOrders
 *
 * 字段说明：
 *   - orders : ProductionOrder[]  订单列表（含嵌套工位 / 工单 / 人员）
 *
 * 选中态保持：
 *   - 若 selectedOrder 的 orderId 仍存在新列表中，保留它（避免闪烁）
 *   - 若 selectedStation 的 stationId 仍存在新工位中，保留它
 *   - 否则清空相关选中态，回到 L1 列表
 *
 * JSON 用例 1：完整更新
 * {
 *   "orders": [
 *     {
 *       "orderId": "PQ282607-001", "productSn": "SN-20260729-0009",
 *       "productName": "功能阀组件", "productType": "FV-A01",
 *       "startTime": "07-28 21:00", "endTime": "—",
 *       "status": "running",
 *       "stations": [
 *         {
 *           "stationId": "ST-003", "stationName": "功能阀装配工位",
 *           "personnel": [{ "id":"P05","name":"陈大伟","role":"班组长" }],
 *           "workOrders": [
 *             { "workOrderId":"W02610729-003","workHours":90,"productSn":"SN-...","batch":"BAT-...","processName":"功能阀装配","status":"running","startTime":"07-28 22:45","endTime":"—" }
 *           ]
 *         }
 *       ]
 *     }
 *   ]
 * }
 *
 * JSON 用例 2：JSON 字符串入参
 * '{"orders":[{"orderId":"PQ282607-001","productSn":"SN-...","productName":"功能阀组件","productType":"FV-A01","startTime":"07-28 21:00","endTime":"—","status":"running","stations":[]}]}'
 */
const updateProductionOrders = (data: any) => {
  const payload = typeof data === 'string' ? JSON.parse(data) : (data || {})
  if (!Array.isArray(payload.orders)) {
    console.warn('[updateProductionOrders] 入参缺少 orders 数组，已忽略', payload)
    return
  }

  // 字段白名单清洗：剔除前端不支持的字段，缺失字段保持现状（按原订单回退）
  const cleaned: ProductionOrder[] = payload.orders
    .filter((o: any) => o && typeof o.orderId === 'string')
    .map((o: any): ProductionOrder => {
      const stations: WorkStation[] = Array.isArray(o.stations)
        ? o.stations
            .filter((s: any) => s && typeof s.stationId === 'string')
            .map((s: any): WorkStation => ({
              stationId:   s.stationId,
              stationName: typeof s.stationName === 'string' ? s.stationName : s.stationId,
              personnel:   Array.isArray(s.personnel)
                ? s.personnel
                    .filter((p: any) => p && typeof p.id === 'string')
                    .map((p: any): Personnel => ({
                      id:   p.id,
                      name: typeof p.name === 'string' ? p.name : p.id,
                      role: typeof p.role === 'string' ? p.role : '操作员'
                    }))
                : [],
              workOrders:  Array.isArray(s.workOrders)
                ? s.workOrders
                    .filter((w: any) => w && typeof w.workOrderId === 'string')
                    .map((w: any): WorkOrder => ({
                      workOrderId:  w.workOrderId,
                      workHours:    typeof w.workHours === 'number' ? w.workHours : Number(w.workHours) || 0,
                      productSn:    typeof w.productSn === 'string' ? w.productSn : '',
                      batch:        typeof w.batch === 'string' ? w.batch : '',
                      processName:  typeof w.processName === 'string' ? w.processName : '',
                      status:       ['pending', 'running', 'finished', 'fault', 'paused'].includes(w.status) ? w.status : 'pending',
                      faultReason:  typeof w.faultReason === 'string' ? w.faultReason : undefined,
                      startTime:    typeof w.startTime === 'string' ? w.startTime : undefined,
                      endTime:      typeof w.endTime === 'string' ? w.endTime : undefined
                    }))
                : []
            }))
        : []

      return {
        orderId:     o.orderId,
        productSn:   typeof o.productSn === 'string' ? o.productSn : '',
        productName: typeof o.productName === 'string' ? o.productName : '',
        productType: typeof o.productType === 'string' ? o.productType : '',
        startTime:   typeof o.startTime === 'string' ? o.startTime : '—',
        endTime:     typeof o.endTime === 'string' ? o.endTime : '—',
        status:      ['waiting', 'running', 'finished', 'paused'].includes(o.status) ? o.status : 'waiting',
        stations
      }
    })

  productionOrders.value = cleaned

  // 选中态保护：当前选中的订单 / 工位若仍存在新数据中，保留；否则清空
  if (selectedOrder.value) {
    const stillOrder = cleaned.find(o => o.orderId === selectedOrder.value!.orderId)
    if (!stillOrder) {
      selectedOrder.value = null
      selectedStation.value = null
    } else {
      selectedOrder.value = stillOrder
      if (selectedStation.value) {
        const stillStation = stillOrder.stations.find(s => s.stationId === selectedStation.value!.stationId)
        selectedStation.value = stillStation || null
      }
    }
  }

  console.log(`[updateProductionOrders] 订单列表已更新，共 ${cleaned.length} 条`)
}
// 三组别名：UE 端可用任意一种命名约定
registerUEInterfaceFunction('updateProductionOrders',    updateProductionOrders)
registerUEInterfaceFunction('updateOrderList',           updateProductionOrders)
registerUEInterfaceFunction('refreshProductionOrders',   updateProductionOrders)

/* ========== 选中状态（3 级导航） ========== */
const orderSearch = ref('')
const selectedOrder   = ref<ProductionOrder | null>(null)
const selectedStation = ref<WorkStation | null>(null)

/** 过滤订单：按 orderId / productSn 模糊匹配；空关键字返回全部 */
const filteredOrders = computed<ProductionOrder[]>(() => {
  const kw = orderSearch.value.trim().toLowerCase()
  if (!kw) return productionOrders.value
  return productionOrders.value.filter(o =>
    o.orderId.toLowerCase().includes(kw) ||
    o.productSn.toLowerCase().includes(kw)
  )
})

/** 输入即自动选中第一个匹配项 */
watch(orderSearch, (val) => {
  const kw = val.trim()
  if (!kw) {
    selectedOrder.value = null
    selectedStation.value = null
    return
  }
  const first = filteredOrders.value[0] || null
  selectedOrder.value = first
  selectedStation.value = null
  if (first) {
    callUE('onOrderSearch', {
      orderId:    first.orderId,
      productSn:  first.productSn,
      matchCount: filteredOrders.value.length
    })
  }
})

const selectOrder = (o: ProductionOrder) => {
  selectedOrder.value = o
  selectedStation.value = null
  callUE('onOrderFocus', {
    orderId:   o.orderId,
    productSn: o.productSn,
    status:    o.status
  })
}

const selectStation = (st: WorkStation) => {
  selectedStation.value = st
  callUE('onStationFocus', {
    stationId:   st.stationId,
    stationName: st.stationName,
    orderId:     selectedOrder.value?.orderId,
    personnel:   st.personnel.length
  })
}

const backToOrder = () => {
  selectedStation.value = null
  callUE('onStationBack', { orderId: selectedOrder.value?.orderId })
}

const backToOrderList = () => {
  const orderId = selectedOrder.value?.orderId
  selectedOrder.value = null
  selectedStation.value = null
  callUE('onOrderBack', { orderId })
}

const clearOrderSearch = () => {
  orderSearch.value = ''
  selectedOrder.value = null
  selectedStation.value = null
}

/* ========== 派生：选中订单的工单完成统计 ========== */
const orderWorkOrderStats = computed(() => {
  if (!selectedOrder.value) return { total: 0, finished: 0, running: 0, pending: 0, fault: 0, percent: 0 }
  let total = 0, finished = 0, running = 0, pending = 0, fault = 0
  for (const st of selectedOrder.value.stations) {
    for (const wo of st.workOrders) {
      total++
      if      (wo.status === 'finished') finished++
      else if (wo.status === 'running')  running++
      else if (wo.status === 'pending')  pending++
      else if (wo.status === 'fault' || wo.status === 'paused') fault++
    }
  }
  return {
    total, finished, running, pending, fault,
    percent: total ? Math.round((finished / total) * 100) : 0
  }
})

/* ========== 派生：选中工位的工单统计 ========== */
const stationWorkOrderStats = computed(() => {
  if (!selectedStation.value) return { total: 0, finished: 0, running: 0, pending: 0, fault: 0, percent: 0, totalHours: 0 }
  const wos = selectedStation.value.workOrders
  const total = wos.length
  const finished = wos.filter(w => w.status === 'finished').length
  const running  = wos.filter(w => w.status === 'running').length
  const pending  = wos.filter(w => w.status === 'pending').length
  const fault    = wos.filter(w => w.status === 'fault' || w.status === 'paused').length
  const totalHours = wos.reduce((s, w) => s + w.workHours, 0)
  return {
    total, finished, running, pending, fault,
    percent: total ? Math.round((finished / total) * 100) : 0,
    totalHours
  }
})

/* ========== 派生：订单池统计（顶部 4 卡：待派/执行中/已完成/已停滞） ========== */
const orderPool = computed(() => {
  const list = productionOrders.value
  return {
    waiting:  list.filter(o => o.status === 'waiting').length,
    running:  list.filter(o => o.status === 'running').length,
    finished: list.filter(o => o.status === 'finished').length,
    paused:   list.filter(o => o.status === 'paused').length
  }
})

/* ========== 工具函数：工单状态 文案 / 类名 ========== */
const woStatusText = (s: WorkOrder['status']) => {
  const map: Record<string, string> = {
    pending:  '待派',
    running:  '执行中',
    finished: '已完成',
    fault:    '故障',
    paused:   '停滞'
  }
  return map[s] || s
}
const woStatusClass = (s: WorkOrder['status']) => `wo-${s}`

/* ========== 工具函数：订单状态 文案 / 类名 ========== */
const orderStatusText = (s: ProductionOrder['status']) => {
  const map: Record<string, string> = {
    waiting:  '待派',
    running:  '执行中',
    finished: '已完成',
    paused:   '已停滞'
  }
  return map[s] || s
}
const orderStatusClass = (s: ProductionOrder['status']) => `os-${s}`

/* ========== UE 接口：产线检测面板（产线 + KPI + 异常 联合更新） ========== */
/**
 * updateLineMonitor(data)
 * 由 UE 端在产线数据 / 异常状态变更时调用，把产线列表与异常统计一次性推送到前端。
 * 入参支持对象或 JSON 字符串；任意子段缺失都不会报错，会跳过该子项。
 * availableTime 是 KPI 的分母，是新 KPI 公式的核心输入：
  * 产线整体产出速率 = 可用生产时间 / 实际生产数量
  * 产品流转节拍     = 可用生产时间 / 客户需求数量
  * 480 是默认值（单位：分钟，8 小时班次），代表该产线当日可用的生产时长。三个产线属性是一组联动的：
 * KPI 卡片（在制品数量 / 产线整体产出速率 / 产品流转节拍）由 `lines` 自动计算，
 * 但 `kpis.lines` 仍可作为备用覆盖源（兼容旧版 UE 端）。
 *
 * 字段说明：
 *   - lines             : ProductionLine[]   产线列表（8 个生产单元）
 *   - kpis.lines        : ProductionLine[]   备选：产线列表覆盖（与顶层 lines 等价）
 *   - anomalySummary    : { total, critical, warning, longestStay }  异常总览计数
 *   - anomalyLines      : AnomalyLine[]      异常产线列表
 *
 * JSON 用例 1：完整更新（产线 + 异常 + KPI 备选）
 * {
 *   "lines": [
 *     { "id":"L01", "name":"生产准备单元",   "status":"running", "availableTime":480, "actualOutput":18, "customerDemand":20 },
 *     { "id":"L02", "name":"功能阀装配单元", "status":"running", "availableTime":480, "actualOutput":20, "customerDemand":20 }
 *   ],
 *   "anomalySummary": { "total": 6, "critical": 1, "warning": 3, "longestStay": 42 },
 *   "anomalyLines": [
 *     { "id":"A01", "lineId":"L03", "lineName":"模块组件装配单元", "type":"故障", "level":"critical", "stayMinutes":42, "startedAt":"2026-08-21 09:12" }
 *   ],
 *   "kpis": { "lines": [ // 同上 lines，覆盖用 ] }
 * }
 *
 * JSON 用例 2：仅刷新产线数据（异常区保持不变）
 * {
 *   "lines": [
 *     { "id":"L01", "name":"生产准备单元",   "status":"running", "availableTime":480, "actualOutput":19, "customerDemand":20 },
 *     { "id":"L02", "name":"功能阀装配单元", "status":"running", "availableTime":480, "actualOutput":20, "customerDemand":20 },
 *     { "id":"L03", "name":"模块组件装配单元","status":"fault",   "availableTime":480, "actualOutput":12, "customerDemand":20 }
 *   ]
 * }
 *
 * JSON 用例 3：仅刷新异常（产线列表保持不变）
 * {
 *   "anomalySummary": { "total": 3, "critical": 0, "warning": 2, "longestStay": 15 },
 *   "anomalyLines": [
 *     { "id":"A02", "lineId":"L05", "lineName":"作动筒装配单元", "type":"提示", "level":"warning", "stayMinutes":15, "startedAt":"2026-08-21 10:30" }
 *   ]
 * }
 *
 * JSON 用例 4：JSON 字符串入参
 * '{"lines":[{"id":"L01","name":"生产准备单元","status":"running","availableTime":480,"actualOutput":20,"customerDemand":20}]}'
 */
const updateLineMonitor = (data: any) => {
  const payload = typeof data === 'string' ? JSON.parse(data) : (data || {})

  // 更新产线数据（KPI 由产线数据自动计算）
  if (Array.isArray(payload.lines)) {
    lines.value = payload.lines
  }
  if (payload.kpis && typeof payload.kpis === 'object') {
    // 可选：允许 UE 端通过 kpis.lines 备选覆盖产线列表
    const k = payload.kpis
    if (Array.isArray(k.lines)) {
      lines.value = k.lines
    }
  }
  if (payload.anomalySummary && typeof payload.anomalySummary === 'object') {
    const a = payload.anomalySummary
    if (typeof a.total      === 'number') anomalySummary.value.total      = a.total
    if (typeof a.critical   === 'number') anomalySummary.value.critical   = a.critical
    if (typeof a.warning    === 'number') anomalySummary.value.warning    = a.warning
    if (typeof a.longestStay=== 'number') anomalySummary.value.longestStay= a.longestStay
  }
  if (Array.isArray(payload.anomalyLines)) {
    anomalyLines.value = payload.anomalyLines
  }
}
registerUEInterfaceFunction('updateLineMonitor',      updateLineMonitor)
registerUEInterfaceFunction('updateLineMonitorData',  updateLineMonitor)
registerUEInterfaceFunction('refreshLineMonitor',     updateLineMonitor)

/* ========== UE 接口：班组绩效（UE 仅推完整排名，TOP 3 由前端按 rank 取前 3 自动派生） ========== */
/**
 * updateTeamPerformance(data)
 * 由 UE 端在班组绩效排名更新时调用，一次性推送「完整排名」数据。
 * 「班组绩效 TOP 3」面板的 3 条记录由前端按 rank 升序自动从完整排名中取前 3 派生。
 *
 * 入参支持对象或 JSON 字符串；缺字段的项会被丢弃，其余字段按字段级类型校验更新。
 *
 * 【ranking 字段说明（完整排名）】—— 必含字段
 *   - rank        : number        排名
 *   - name        : string        班组名称
 *   - lineName    : string        所属产线（中文）
 *   - lineKey     : string        产线 key（prep/valve/module/ctrl/actuator/final/organize/debug）
 *   - workerId    : string        班组长 / 主操作员工号
 *   - shift       : string        班次（白班 / 中班 / 夜班）
 *   - perCapita   : number        人均产出（件/人）
 *   - timeUtil    : number        工时利用率（%）
 *   - skillMatch  : number        技能匹配度（%）
 *   - qualityRate : number        质量合格率（%）
 *   - score       : number        综合得分
 * 可选（用于右侧详情面板）：
 *   - teamLeader  : string        班组长姓名
 *   - attendance  : number        出勤人数
 *   - headcount   : number        编制人数
 *
 * 【TOP 3 派生逻辑】前端将 ranking 按 rank 升序排序后取前 3，alignment / progress 字段沿用上一次
 * 推送的值（首次无值时取空字符串 / '0/0'），其余指标从 ranking 直接映射。
 *
 * JSON 用例 1：完整排名（标准入参）
 * {
 *   "ranking": [
 *     { "rank":1, "name":"作动器装调产线班组",   "lineName":"作动器装调产线",   "lineKey":"actuator", "workerId":"演示员工27", "shift":"中班", "perCapita":0.3, "timeUtil":94.6, "skillMatch":62.5, "qualityRate":100.0, "score":42.9, "teamLeader":"演示员工27", "attendance":14, "headcount":14 },
 *     { "rank":2, "name":"作动筒装调产线班组",   "lineName":"作动筒装调产线",   "lineKey":"actuator", "workerId":"演示员工23", "shift":"白班", "perCapita":1.3, "timeUtil":86.1, "skillMatch":66.7, "qualityRate":85.7,  "score":40.0, "teamLeader":"演示员工23", "attendance":13, "headcount":14 },
 *     { "rank":3, "name":"门筒分离组件装调产线班组","lineName":"门筒分离组件装调产线","lineKey":"module", "workerId":"演示员工14", "shift":"夜班", "perCapita":0.7, "timeUtil":83.6, "skillMatch":60.0, "qualityRate":85.7, "score":38.3, "teamLeader":"演示员工14", "attendance":12, "headcount":14 },
 *     { "rank":4, "name":"壳体组件装调产线班组", "lineName":"壳体组件装调产线",   "lineKey":"final",   "workerId":"演示员工05", "shift":"中班", "perCapita":0.6, "timeUtil":79.1, "skillMatch":80.0, "qualityRate":87.5,  "score":36.2, "teamLeader":"演示员工05", "attendance":13, "headcount":14 },
 *     { "rank":5, "name":"功能阀组件产线班组",   "lineName":"功能阀组件产线",   "lineKey":"valve",   "workerId":"演示员工01", "shift":"白班", "perCapita":1.3, "timeUtil":72.6, "skillMatch":66.7, "qualityRate":88.9,  "score":34.0, "teamLeader":"演示员工01", "attendance":12, "headcount":14 }
 *   ]
 * }
 * → 前端自动派生 TOP 3：取 rank 1/2/3 三条，alignment / progress 沿用上次的值
 *
 * JSON 用例 2：使用 fullRanking 字段名（兼容）
 * { "fullRanking": [ { "rank":1, "name":"作动器装调产线班组", "lineName":"作动器装调产线", "lineKey":"actuator", "workerId":"演示员工27", "shift":"中班", "perCapita":0.3, "timeUtil":94.6, "skillMatch":62.5, "qualityRate":100.0, "score":42.9 } ] }
 *
 * JSON 用例 3：使用 list 字段名（兼容）
 * { "list": [ { "rank":1, "name":"作动器装调产线班组", "lineName":"作动器装调产线", "lineKey":"actuator", "workerId":"演示员工27", "shift":"中班", "perCapita":0.3, "timeUtil":94.6, "skillMatch":62.5, "qualityRate":100.0, "score":42.9 } ] }
 *
 * JSON 用例 4：JSON 字符串入参
 * '{"ranking":[{"rank":1,"name":"作动器装调产线班组","lineName":"作动器装调产线","lineKey":"actuator","workerId":"演示员工27","shift":"中班","perCapita":0.3,"timeUtil":94.6,"skillMatch":62.5,"qualityRate":100.0,"score":42.9}]}'
 */
const updateTeamPerformance = (data: any) => {
  let payload: any = {}
  try {
    payload = typeof data === 'string' ? JSON.parse(data) : (data || {})
  } catch (err) {
    console.error('[TeamPerformance] JSON 解析失败:', err, '原始数据:', data)
    return
  }

  // ============ 取完整排名数组（兼容 ranking / fullRanking / list） ============
  const fullList: any[] = Array.isArray(payload.ranking)
    ? payload.ranking
    : (Array.isArray(payload.fullRanking) ? payload.fullRanking
       : (Array.isArray(payload.list) ? payload.list : []))

  if (!fullList.length) {
    console.warn('[TeamPerformance] 收到数据但未包含 ranking / fullRanking / list 数组，已忽略')
    return
  }

  // 字段级清洗：过滤非对象、rank 非数字的项
  const cleaned = fullList
    .filter((it: any) => it && typeof it === 'object' && typeof it.rank === 'number')
    .map((it: any) => ({
      rank:        it.rank,
      name:        typeof it.name        === 'string' ? it.name        : '',
      lineName:    typeof it.lineName    === 'string' ? it.lineName    : '',
      lineKey:     typeof it.lineKey     === 'string' ? it.lineKey     : '',
      workerId:    typeof it.workerId    === 'string' ? it.workerId    : '',
      shift:       typeof it.shift       === 'string' ? it.shift       : '',
      perCapita:   typeof it.perCapita   === 'number' ? it.perCapita   : 0,
      timeUtil:    typeof it.timeUtil    === 'number' ? it.timeUtil    : 0,
      skillMatch:  typeof it.skillMatch  === 'number' ? it.skillMatch  : 0,
      qualityRate: typeof it.qualityRate === 'number' ? it.qualityRate : 0,
      score:       typeof it.score       === 'number' ? it.score       : 0,
      teamLeader:  typeof it.teamLeader  === 'string' ? it.teamLeader  : '',
      attendance:  typeof it.attendance  === 'number' ? it.attendance  : 0,
      headcount:   typeof it.headcount   === 'number' ? it.headcount   : 0
    }))

  // 弹层使用
  fullRanking.value = cleaned

  // ============ 自动派生 TOP 3（按 rank 升序取前 3，alignment / progress 沿用原值） ============
  const sorted = [...cleaned].sort((a, b) => a.rank - b.rank)
  const prevMap = new Map<number, TeamPerformance>(
    teamTop3.value.map(t => [t.rank, { ...t }])
  )
  const top3: TeamPerformance[] = []
  for (let i = 0; i < Math.min(3, sorted.length); i++) {
    const src = sorted[i]
    const prev = prevMap.get(src.rank) || {
      rank: src.rank, name: '', alignment: '', progress: '0/0',
      perCapita: 0, timeUtil: 0, skillMatch: 0, score: 0
    }
    top3.push({
      rank:       src.rank,
      name:       src.name        || prev.name,
      alignment:  prev.alignment,                     // 沿用上一次的 alignment
      progress:   prev.progress,                      // 沿用上一次的 progress
      perCapita:  src.perCapita,
      timeUtil:   src.timeUtil,
      skillMatch: src.skillMatch,
      score:      src.score
    })
  }
  // 不够 3 条时补占位
  while (top3.length < 3 && teamTop3.value[top3.length]) {
    top3.push(teamTop3.value[top3.length])
  }
  teamTop3.value = top3

  console.log(`[TeamPerformance] 完整排名 ${cleaned.length} 条已更新；自动派生 TOP ${teamTop3.value.length}`)
}
registerUEInterfaceFunction('updateTeamPerformance',  updateTeamPerformance)
registerUEInterfaceFunction('updateTeamTop3',         updateTeamPerformance)
registerUEInterfaceFunction('updateTeamPanel',        updateTeamPerformance)
registerUEInterfaceFunction('refreshTeamPerformance', updateTeamPerformance)
registerUEInterfaceFunction('updateTeamRanking',      updateTeamPerformance)

/* ========== 计算属性：进度百分比 ========== */
const getStatusClass = (status: LineStatus): string => `status-${status}`
</script>

<template>
  <div class="line-monitor">
    <!-- 顶部 3 卡片 KPI（按产线数据计算） -->
    <div class="top-kpis">
      <div class="kpi-card">
        <div class="kpi-icon">🏭</div>
        <div class="kpi-content">
          <div class="kpi-label">在制品数量</div>
          <div class="kpi-value-row">
            <span class="kpi-num">{{ kpiInProcess }}</span>
            <span class="kpi-unit">件</span>
          </div>
          <div class="kpi-sub">全部 8 个生产单元 · 客户需求 − 实际产出</div>
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-icon">📈</div>
        <div class="kpi-content">
          <div class="kpi-label">产线整体产出速率</div>
          <div class="kpi-value-row">
            <span class="kpi-num">{{ kpiOutputRate }}</span>
            <span class="kpi-unit">秒/件</span>
          </div>
          <div class="kpi-sub">可用生产时间 ÷ 实际生产数量（全部 8 个生产单元）</div>
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-icon">⏱</div>
        <div class="kpi-content">
          <div class="kpi-label">产品流转节拍</div>
          <div class="kpi-value-row">
            <span class="kpi-num" :class="beatStatus">{{ kpiBeatActual }}</span>
            <span class="kpi-unit">秒/件</span>
          </div>
          <div class="kpi-sub">可用生产时间 ÷ 客户需求数量（全部 8 个生产单元）</div>
        </div>
      </div>
    </div>

    <!-- 主体三列布局 -->
    <div class="lm-body">
      <!-- 左侧：产线快速定位 + 班组绩效 -->
      <div class="lm-sidebar">
        <!-- 产线快速定位 -->
        <div class="panel lines-panel">
          <div class="panel-header">
            <span class="panel-title">产线快速定位</span>
            <span class="panel-meta">8个生产单元</span>
          </div>
          <div class="lines-list">
            <div
              v-for="line in lines"
              :key="line.key"
              class="line-item"
              :class="[getStatusClass(line.status), { active: activeLine === line.key }]"
              @click="selectLine(line.key)"
            >
              <div class="line-icon">
                <span class="line-icon-glyph">⚙</span>
              </div>
              <div class="line-info">
                <div class="line-name">{{ line.name }}</div>
                <div class="line-meta">
                  <span class="line-stat">产出 {{ line.actualOutput }}/{{ line.customerDemand }}件</span>
                  <span class="line-coverage" :class="lineCoverage(line) >= 92 ? 'good' : lineCoverage(line) >= 80 ? 'mid' : 'bad'">
                    {{ lineCoverage(line) }}%
                  </span>
                </div>
                <div class="line-meta-sub">
                  速率 {{ lineRate(line) }}秒/件 · 节拍 {{ lineTakt(line) }}秒/件
                </div>
              </div>
              <div class="line-status" :class="getStatusClass(line.status)">
                {{ line.statusText }}
              </div>
            </div>
          </div>

          <!-- 辅助单元（已合并入 8 个生产单元，此处仅做说明） -->
          <div class="aux-section">
            <div class="aux-header">
              <span class="aux-icon">📦</span>
              <span class="aux-name">产线概览</span>
              <span class="aux-tip">8 个生产单元覆盖：生产准备 → 装配 → 总装 → 整理 → 调试</span>
            </div>
          </div>
        </div>

        <!-- 班组绩效 TOP 3 -->
        <div class="panel team-panel">
          <div class="panel-header">
            <span class="panel-title">班组绩效 TOP 3</span>
            <span class="panel-link" @click="toggleFullRanking">
              完整排名 {{ showFullRanking ? '▲' : '▶' }}
            </span>
          </div>
          <div class="team-list">
            <div
              v-for="team in teamTop3"
              :key="team.rank"
              class="team-item"
            >
              <div class="team-rank-row">
                <span class="team-rank" :class="'rank-' + team.rank">{{ team.rank }}</span>
                <span class="team-name">{{ team.name }}</span>
                <span class="team-score">{{ team.score }}<span class="team-score-unit">分</span></span>
              </div>
              <div class="team-detail">
                <div class="team-detail-item">
                  <span class="td-label">人均产出</span>
                  <span class="td-value">{{ team.perCapita }}<span class="td-unit">件/人</span></span>
                </div>
                <div class="team-detail-item">
                  <span class="td-label">工时利用率</span>
                  <span class="td-value green">{{ team.timeUtil }}%</span>
                </div>
                <div class="team-detail-item">
                  <span class="td-label">技能匹配度</span>
                  <span class="td-value">{{ team.skillMatch }}%</span>
                </div>
              </div>
              <div class="team-sub">{{ team.alignment }} · 班组 {{ team.progress }}</div>
            </div>
          </div>
        </div>
      </div>

      <!-- 中央：3D 工厂视图（透明 + 描边） -->
      <div class="lm-center">
        <div class="factory-3d-wrap">
          <!-- 视图标题栏 -->
          <div class="view-titlebar">
            <div class="view-title-left">
              <span class="vt-scope">{{ viewTitle.scope }}</span>
              <span class="vt-dot">·</span>
              <span class="vt-flow">{{ viewTitle.flow }}</span>
              <span class="vt-line">{{ viewTitle.line }}</span>
              <span class="vt-sn">{{ viewTitle.product }} - {{ viewTitle.pOrder }} - {{ viewTitle.workOrder }} - {{ viewTitle.sn }}</span>
            </div>
          </div>

          <!-- 透明 3D 容器 -->
          <div class="factory-3d">
            <!-- 纯透明，UE 端叠加 3D 场景 -->
          </div>

          <!-- 底部历史回放（起点 + 周跨度 + 14 节点滑块 + 倍速 + 实时） -->
          <div class="replay-bar">
            <!-- 第一行：标题 + 起点日期选择 + 当前选中时间 + 倍速 + 实时 -->
            <div class="replay-top">
              <div class="replay-left">
                <span class="replay-label">⏪ 历史回放</span>
                <span class="replay-sep">·</span>
                <button class="date-picker" :class="{ open: showCalendar }" @click="toggleCalendar">
                  📅 起点 {{ fmtDateShort(replayStartDate) }}
                  <span class="date-caret">{{ showCalendar ? '▲' : '▼' }}</span>
                </button>
                <span class="replay-span">跨度 1 周 · {{ weekRangeLabel }}</span>
              </div>
              <div class="replay-right">
                <span class="current-time">
                  🕒 {{ fmtDateShort(selectedTime) }} {{ fmtTime(selectedTime) === '12:00' ? '中午 12:00' : '晚上 21:00' }}
                </span>
                <span class="replay-sep">·</span>
                <button class="realtime-btn" @click="toggleReplayRealTime">
                  <span class="rt-icon">⟳</span>
                  <span class="rt-label">切回实时</span>
                </button>
              </div>
            </div>

            <!-- 第二行：14 节点滑块（7 天 × 12:00 / 21:00） -->
            <div class="replay-bottom">
              <div
                class="slider-wrap"
                ref="sliderEl"
                @mousedown="onSliderMouseDown"
                :class="{ dragging: isDragging }"
              >
                <div class="slider-track">
                  <div class="slider-fill" :style="{ width: sliderPercent + '%' }"></div>
                  <span
                    v-for="(_, i) in nodeTimes"
                    :key="i"
                    class="slider-tick"
                    :class="{
                      active: i <= replayNodeIndex,
                      current: i === replayNodeIndex,
                      midday:  i % 2 === 0,
                      evening: i % 2 === 1
                    }"
                    :style="{ left: ((i / (TOTAL_NODES - 1)) * 100) + '%' }"
                    @mousedown.stop="setReplayNode(i, 'click')"
                  ></span>
                  <div
                    class="slider-thumb"
                    :style="{ left: sliderPercent + '%' }"
                  ></div>
                </div>
                <div class="slider-labels">
                  <div
                    v-for="(d, dayIdx) in dayLabels"
                    :key="'day-' + dayIdx"
                    class="slider-day-block"
                  >
                    <div class="day-label" :class="{ today: d.isToday }">{{ d.label }}</div>
                    <div class="day-slots">
                      <span
                        class="slot-label"
                        :class="{
                          active: replayNodeIndex === dayIdx * 2,
                          current: replayNodeIndex === dayIdx * 2
                        }"
                        @mousedown.stop="setReplayNode(dayIdx * 2, 'click')"
                      >12:00</span>
                      <span
                        class="slot-label"
                        :class="{
                          active: replayNodeIndex === dayIdx * 2 + 1,
                          current: replayNodeIndex === dayIdx * 2 + 1
                        }"
                        @mousedown.stop="setReplayNode(dayIdx * 2 + 1, 'click')"
                      >21:00</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- 日历弹窗 -->
            <div v-if="showCalendar" class="calendar-popup" @click.stop>
              <div class="cal-header">
                <button class="cal-nav" @click="prevMonth">‹</button>
                <span class="cal-title">
                  {{ calendarMonth.getFullYear() }} 年 {{ calendarMonth.getMonth() + 1 }} 月
                </span>
                <button class="cal-nav" @click="nextMonth">›</button>
              </div>
              <div class="cal-weekdays">
                <span v-for="w in ['日','一','二','三','四','五','六']" :key="w">{{ w }}</span>
              </div>
              <div class="cal-grid">
                <div
                  v-for="(cell, i) in calendarGrid"
                  :key="'cal-' + i"
                  class="cal-cell"
                  :class="{
                    empty:   !cell,
                    inrange: cell && isInRange(cell.date),
                    start:   cell && isStartDate(cell.date)
                  }"
                  @click="cell && setReplayStartDate(cell.date)"
                >
                  <span v-if="cell">{{ cell.date.getDate() }}</span>
                </div>
              </div>
              <div class="cal-footer">
                <span class="cal-tip">点击日期设置回放起点，回放跨度 1 周</span>
                <button class="cal-close" @click="closeCalendar">关闭</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 右侧：异常处置 + 执行看板 -->
      <div class="lm-right">
        <!-- 异常处置 -->
        <div class="panel anomaly-panel">
          <div class="panel-header">
            <span class="panel-tag-red">异常处置</span>
            <span class="panel-title">全产线异常监控</span>
            <span class="panel-link" @click="viewAllAnomalies">查看全部</span>
          </div>

          <div class="anomaly-summary">
            <div class="as-total">
              <div class="as-num">{{ anomalySummary.total }}</div>
              <div class="as-unit">件</div>
            </div>
            <div class="as-stats">
              <div class="as-stat">
                <span class="as-dot critical"></span>
                <span class="as-label">异常</span>
                <span class="as-value critical">{{ anomalySummary.critical }}</span>
              </div>
              <div class="as-stat">
                <span class="as-dot warning"></span>
                <span class="as-label">预警</span>
                <span class="as-value warning">{{ anomalySummary.warning }}</span>
              </div>
              <div class="as-stat">
                <span class="as-dot info"></span>
                <span class="as-label">最长停留</span>
                <span class="as-value">{{ anomalySummary.longestStay }}<span class="as-min">分</span></span>
              </div>
            </div>
          </div>

          <div class="anomaly-list">
            <div
              v-for="al in anomalyLines"
              :key="al.key"
              class="anomaly-item"
              @click="selectAnomalyLine(al)"
            >
              <div class="ai-left">
                <span class="ai-dot"></span>
                <div class="ai-info">
                  <div class="ai-name">{{ al.name }}</div>
                  <div class="ai-station">{{ al.station }} · 最长停留 {{ al.stayMinutes }} 分钟</div>
                </div>
              </div>
              <div class="ai-right">
                <span class="ai-count">{{ al.count }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 执行看板 -->
        <div class="panel board-panel">
          <div class="panel-header">
            <span class="panel-tag-blue">订单加工单</span>
            <span class="panel-title">执行看板</span>
            <!-- 面包屑：订单 > 工位 > 工单 -->
            <span v-if="selectedOrder" class="board-breadcrumb">
              <span v-if="!selectedStation" class="crumb-current">{{ selectedOrder.orderId }}</span>
              <template v-else>
                <span class="crumb-link" @click="backToOrder">{{ selectedOrder.orderId }}</span>
                <span class="crumb-sep">›</span>
                <span class="crumb-current">{{ selectedStation!.stationName }}</span>
              </template>
            </span>
          </div>
          <div class="board-pool-inline">
            <span class="pool-pill"><i>待派</i>{{ orderPool.waiting }}</span>
            <span class="pool-pill running"><i>执行中</i>{{ orderPool.running }}</span>
            <span class="pool-pill finished"><i>已完成</i>{{ orderPool.finished }}</span>
            <span class="pool-pill paused"><i>已停滞</i>{{ orderPool.paused }}</span>
          </div>

          <!-- 搜索栏：按 订单号 / SN 码 定位 -->
          <div class="board-search">
            <span class="board-search-icon">⌕</span>
            <input
              v-model="orderSearch"
              class="board-search-input"
              type="text"
              placeholder="搜索 订单号 / 产品 SN 码 快速定位"
              spellcheck="false"
            />
            <button v-if="orderSearch" class="board-search-clear" @click="clearOrderSearch" title="清空">×</button>
          </div>

          <!-- ===== L1：订单列表（无选中时） ===== -->
          <div v-if="!selectedOrder" class="order-list">
            <div class="ol-head">
              <span>订单列表</span>
              <small>共 {{ filteredOrders.length }} 条 · 点击查看工位</small>
            </div>
            <div
              v-for="o in filteredOrders"
              :key="o.orderId"
              class="ol-card"
              :class="orderStatusClass(o.status)"
              @click="selectOrder(o)"
            >
              <div class="olc-top">
                <span class="olc-id">{{ o.orderId }}</span>
                <span class="st-pill" :class="orderStatusClass(o.status)">{{ orderStatusText(o.status) }}</span>
                <span class="olc-arrow">›</span>
              </div>
              <div class="olc-mid">
                <span class="olc-name">{{ o.productName }} <em>· {{ o.productType }}</em></span>
              </div>
              <div class="olc-bot">
                <span class="olc-sn" :title="o.productSn"><i>SN</i>{{ o.productSn }}</span>
                <span class="olc-time"><i>时段</i>{{ o.startTime }} → {{ o.endTime }}</span>
              </div>
            </div>
            <div v-if="!filteredOrders.length" class="order-empty">
              <span>无匹配订单</span>
              <small>试试订单号 PQ282607-001 或 SN 20260729</small>
            </div>
          </div>

          <!-- ===== L2：选中订单 - 概览 + 工位列表 ===== -->
          <div v-else-if="selectedOrder && !selectedStation" class="order-detail">
            <div class="od-summary">
              <div class="ods-row">
                <span class="ods-label">订单号</span>
                <span class="ods-value">{{ selectedOrder.orderId }}</span>
                <span class="st-pill" :class="orderStatusClass(selectedOrder.status)">{{ orderStatusText(selectedOrder.status) }}</span>
              </div>
              <div class="ods-row">
                <span class="ods-label">起止时间</span>
                <span class="ods-value">{{ selectedOrder.startTime }} → {{ selectedOrder.endTime }}</span>
              </div>
              <div class="ods-row">
                <span class="ods-label">产品 SN</span>
                <span class="ods-value">{{ selectedOrder.productSn }}</span>
              </div>
              <div class="ods-row">
                <span class="ods-label">产品</span>
                <span class="ods-value">{{ selectedOrder.productName }} · {{ selectedOrder.productType }}</span>
              </div>
            </div>

            <!-- 4 联统计：工单总数 + 完成率（合并）、已完成、执行中、待派/故障合并 -->
            <div class="od-stats">
              <div class="ods-card total">
                <span class="ods-num">{{ orderWorkOrderStats.total }}</span>
                <span class="ods-cap">工单总数</span>
              </div>
              <div class="ods-card finished">
                <span class="ods-num">{{ orderWorkOrderStats.finished }}</span>
                <span class="ods-cap">已完成</span>
              </div>
              <div class="ods-card running">
                <span class="ods-num">{{ orderWorkOrderStats.running }}</span>
                <span class="ods-cap">执行中</span>
              </div>
              <div class="ods-card percent">
                <span class="ods-num">{{ orderWorkOrderStats.percent }}<i>%</i></span>
                <span class="ods-cap">完成率</span>
              </div>
            </div>
            <div class="od-stats-sub">
              <span class="ods-sub-item"><i>待派</i><b>{{ orderWorkOrderStats.pending }}</b></span>
              <span class="ods-sub-sep"></span>
              <span class="ods-sub-item fault"><i>故障 / 停滞</i><b>{{ orderWorkOrderStats.fault }}</b></span>
              <button class="back-list-btn" @click="backToOrderList" title="返回订单列表">
                <span class="blb-icon">‹</span>
                <span class="blb-text">返回订单列表</span>
              </button>
            </div>

            <div class="od-stations-head">
              <span>工位列表（{{ selectedOrder.stations.length }}）</span>
              <small>点击工位查看工单卡片</small>
            </div>
            <div class="od-stations">
              <div
                v-for="(st, idx) in selectedOrder.stations"
                :key="st.stationId"
                class="station-card"
                @click="selectStation(st)"
              >
                <div class="stc-head">
                  <span class="stc-idx">{{ String(idx + 1).padStart(2, '0') }}</span>
                  <div class="stc-title">
                    <span class="stc-name">{{ st.stationName }}</span>
                    <span class="stc-id">{{ st.stationId }} · {{ st.workOrders.length }} 工单</span>
                  </div>
                  <span class="stc-arrow">›</span>
                </div>
                <div class="stc-personnel">
                  <span
                    v-for="p in st.personnel"
                    :key="p.id"
                    class="ppl-chip"
                    :class="p.role === '班组长' ? 'ppl-leader' : (p.role === '质检员' ? 'ppl-qc' : 'ppl-op')"
                    :title="p.role"
                  >{{ p.name }}<i v-if="p.role === '班组长'">★</i></span>
                </div>
                <div class="stc-foot">
                  <span class="stc-sum">总工时 <i>{{ st.workOrders.reduce((s, w) => s + w.workHours, 0) }}</i> 分</span>
                  <div class="stc-progress">
                    <div class="stc-progress-fill" :style="{ width: st.workOrders.length ? (st.workOrders.filter(w => w.status === 'finished').length / st.workOrders.length * 100) + '%' : '0%' }"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- ===== L3：选中工位 - 工位信息 + 工单卡片列表 ===== -->
          <div v-else class="station-detail">
            <div class="sd-head">
              <div class="sdh-main">
                <div class="sdh-name">{{ selectedStation!.stationName }}</div>
                <div class="sdh-id">工位 ID · {{ selectedStation!.stationId }} · 总工时 {{ stationWorkOrderStats.totalHours }} 分钟</div>
              </div>
              <div class="sdh-percent">
                <span class="sdh-pct-num">{{ stationWorkOrderStats.percent }}<i>%</i></span>
                <span class="sdh-pct-bar"><i :style="{ width: stationWorkOrderStats.percent + '%' }"></i></span>
                <span class="sdh-cap">{{ stationWorkOrderStats.finished }} / {{ stationWorkOrderStats.total }}</span>
              </div>
            </div>

            <div class="sd-personnel">
              <span class="sdp-label">人员</span>
              <div class="sdp-list">
                <span
                  v-for="p in selectedStation!.personnel"
                  :key="p.id"
                  class="ppl-chip"
                  :class="p.role === '班组长' ? 'ppl-leader' : (p.role === '质检员' ? 'ppl-qc' : 'ppl-op')"
                  :title="p.role"
                >{{ p.name }}<i v-if="p.role === '班组长'">★</i></span>
              </div>
            </div>

            <div class="sd-orders-head">
              <span>工单卡片列表（{{ selectedStation!.workOrders.length }}）</span>
              <small>故障 / 停滞 工单会高亮显示</small>
            </div>
            <div class="sd-orders">
              <div
                v-for="wo in selectedStation!.workOrders"
                :key="wo.workOrderId"
                class="wo-card"
                :class="woStatusClass(wo.status)"
              >
                <div class="wo-head">
                  <span class="wo-id">{{ wo.workOrderId }}</span>
                  <span class="wo-process">{{ wo.processName }}</span>
                  <span class="wo-status">{{ woStatusText(wo.status) }}</span>
                </div>
                <div class="wo-meta">
                  <span class="wo-meta-item"><i>工时</i><b>{{ wo.workHours }}</b> 分</span>
                  <span class="wo-meta-item"><i>SN</i>{{ wo.productSn }}</span>
                  <span class="wo-meta-item"><i>批次</i>{{ wo.batch }}</span>
                  <span class="wo-meta-item time"><i>⏱</i>{{ wo.startTime || '—' }} → {{ wo.endTime || '—' }}</span>
                </div>
                <div v-if="wo.faultReason" class="wo-fault">
                  <span class="wo-fault-icon">!</span>
                  <span class="wo-fault-text">{{ wo.faultReason }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 班组绩效完整排名弹层 -->
    <TeamRankingPopup
      :visible="showFullRanking"
      :top3="teamTop3"
      :full-ranking="fullRanking"
      @close="closeFullRanking"
      @locate="onPopupLocate"
    />

    <!-- 全产线运行与异常明细弹层 -->
    <AnomalyDetailsPopup
      :visible="showAnomalyDetails"
      :details="fullAnomalyDetails"
      :summary="anomalySummary"
      @close="closeAnomalyDetails"
      @locate="onAnomalyDetailsLocate"
    />
  </div>
</template>

<style scoped>
.line-monitor {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  background: transparent;
  padding: 0;
  gap: 8px;
}

/* ===== 顶部 3 卡片 KPI ===== */
.top-kpis {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  flex-shrink: 0;
}

.kpi-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  background:
    linear-gradient(180deg, rgba(0, 30, 60, 0.85) 0%, rgba(0, 20, 45, 0.65) 100%);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 4px;
  position: relative;
  min-height: 64px;
  box-shadow: inset 0 1px 0 rgba(0, 212, 255, 0.08);
}

.kpi-card::before,
.kpi-card::after {
  content: '';
  position: absolute;
  width: 8px;
  height: 8px;
  border: 1.5px solid var(--primary-blue);
  opacity: 0.7;
}

.kpi-card::before { top: 0; left: 0; border-right: none; border-bottom: none; }
.kpi-card::after  { bottom: 0; right: 0; border-left: none; border-top: none; }

.kpi-icon {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 20, 45, 0.7);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 4px;
  font-size: 18px;
  flex-shrink: 0;
}

.kpi-content {
  flex: 1;
  min-width: 0;
}

.kpi-label {
  font-size: 11px;
  color: var(--text-secondary);
  white-space: nowrap;
}

.kpi-value-row {
  display: flex;
  align-items: baseline;
  gap: 4px;
  margin-top: 2px;
}

.kpi-num {
  font-size: 26px;
  font-weight: 700;
  color: var(--text-primary);
  font-family: 'Consolas', monospace;
  line-height: 1;
  text-shadow: 0 0 8px rgba(0, 212, 255, 0.3);
}

.kpi-num.normal   { color: var(--accent-green); }
.kpi-num.warning  { color: var(--accent-yellow); }
.kpi-num.critical { color: var(--accent-red); }

.kpi-sep {
  font-size: 18px;
  color: var(--text-secondary);
  margin: 0 2px;
  font-weight: 300;
}

.kpi-num-sub {
  font-size: 18px;
  font-weight: 600;
  color: var(--text-secondary);
  font-family: 'Consolas', monospace;
}

.kpi-unit {
  font-size: 12px;
  color: var(--text-secondary);
  margin-left: 2px;
}

.kpi-sub {
  font-size: 10px;
  color: var(--text-secondary);
  opacity: 0.7;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ===== 主体三列 ===== */
.lm-body {
  flex: 1;
  display: flex;
  gap: 8px;
  min-height: 0;
}

/* 左侧 */
.lm-sidebar {
  width: 280px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}

.lines-panel,
.team-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.lines-panel { flex: 1.4 1 0; }
.team-panel  { flex: 1 1 0; }

.panel-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px 6px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.1);
  flex-shrink: 0;
}

.panel-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--primary-blue);
  flex: 1;
}

.panel-meta {
  font-size: 10px;
  color: var(--text-secondary);
  opacity: 0.7;
}

.panel-link {
  font-size: 10px;
  color: var(--primary-blue);
  cursor: pointer;
  opacity: 0.85;
}

.panel-link:hover { opacity: 1; }

.panel-tag-red,
.panel-tag-blue {
  font-size: 9px;
  padding: 1px 6px;
  border-radius: 8px;
  font-weight: 600;
}

.panel-tag-red {
  background: rgba(255, 68, 68, 0.15);
  color: var(--accent-red);
  border: 1px solid rgba(255, 68, 68, 0.3);
}

.panel-tag-blue {
  background: rgba(0, 212, 255, 0.15);
  color: var(--primary-blue);
  border: 1px solid rgba(0, 212, 255, 0.3);
}

.panel-status {
  font-size: 9px;
  padding: 1px 6px;
  border-radius: 8px;
  background: rgba(255, 68, 68, 0.15);
  color: var(--accent-red);
  border: 1px solid rgba(255, 68, 68, 0.3);
  font-weight: 600;
}

/* 产线列表 */
.lines-list {
  flex: 1;
  overflow-y: auto;
  padding: 6px 8px;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.lines-list::-webkit-scrollbar { width: 4px; }
.lines-list::-webkit-scrollbar-track { background: rgba(0, 212, 255, 0.05); border-radius: 2px; }
.lines-list::-webkit-scrollbar-thumb { background: rgba(0, 212, 255, 0.4); border-radius: 2px; }

.line-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  background: rgba(0, 60, 120, 0.08);
  border: 1px solid rgba(0, 212, 255, 0.08);
  border-radius: 3px;
  cursor: pointer;
  transition: all 0.2s;
}

.line-item:hover {
  background: rgba(0, 212, 255, 0.1);
  border-color: rgba(0, 212, 255, 0.3);
}

.line-item.active {
  background: linear-gradient(180deg, rgba(0, 212, 255, 0.18) 0%, rgba(0, 102, 255, 0.10) 100%);
  border-color: var(--primary-blue);
  box-shadow: 0 0 6px rgba(0, 212, 255, 0.3);
}

.line-icon {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 212, 255, 0.08);
  border-radius: 3px;
  flex-shrink: 0;
  font-size: 14px;
  color: var(--primary-blue);
}

.line-item.status-critical .line-icon {
  background: rgba(255, 68, 68, 0.1);
  color: var(--accent-red);
}

.line-item.status-warning .line-icon {
  background: rgba(255, 170, 0, 0.1);
  color: var(--accent-yellow);
}

.line-item.status-pending .line-icon {
  background: rgba(160, 196, 232, 0.1);
  color: var(--text-secondary);
}

.line-info { flex: 1; min-width: 0; }

.line-name {
  font-size: 11px;
  color: var(--text-primary);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.line-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 9px;
  color: var(--text-secondary);
  margin-top: 1px;
  opacity: 0.9;
}

.line-stat {
  font-family: 'Consolas', monospace;
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.line-coverage {
  font-family: 'Consolas', monospace;
  font-weight: 700;
  font-size: 10px;
  padding: 0 4px;
  border-radius: 2px;
  flex-shrink: 0;
}

.line-coverage.good { color: var(--accent-green);  background: rgba(0, 255, 136, 0.12); }
.line-coverage.mid  { color: var(--accent-yellow); background: rgba(255, 170, 0, 0.12); }
.line-coverage.bad  { color: var(--accent-red);    background: rgba(255, 68, 68, 0.12); }

.line-meta-sub {
  font-size: 8px;
  color: var(--text-secondary);
  opacity: 0.7;
  font-family: 'Consolas', monospace;
  margin-top: 1px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.line-status {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 2px;
  font-weight: 600;
  flex-shrink: 0;
}

.line-status.status-normal {
  background: rgba(0, 255, 136, 0.12);
  color: var(--accent-green);
}

.line-status.status-warning,
.line-status.status-pending {
  background: rgba(255, 170, 0, 0.12);
  color: var(--accent-yellow);
}

.line-status.status-critical {
  background: rgba(255, 68, 68, 0.15);
  color: var(--accent-red);
}

/* 辅助单元 */
.aux-section {
  border-top: 1px solid rgba(0, 212, 255, 0.08);
  flex-shrink: 0;
}

.aux-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  cursor: pointer;
  font-size: 10px;
}

.aux-icon  { color: var(--primary-blue); }
.aux-name  { color: var(--text-primary); font-weight: 500; }
.aux-tip   { color: var(--text-secondary); opacity: 0.7; flex: 1; }
.aux-toggle{ color: var(--primary-blue); font-size: 8px; }

.aux-content {
  padding: 0 10px 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.aux-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  color: var(--text-primary);
  padding: 3px 6px;
  background: rgba(0, 60, 120, 0.06);
  border-radius: 2px;
}

.aux-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent-green);
  box-shadow: 0 0 4px var(--accent-green);
}

.aux-status {
  margin-left: auto;
  font-size: 9px;
  color: var(--accent-green);
}

/* 班组绩效 */
.team-list {
  flex: 1;
  overflow-y: auto;
  padding: 6px 8px;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.team-list::-webkit-scrollbar { width: 4px; }
.team-list::-webkit-scrollbar-track { background: rgba(0, 212, 255, 0.05); border-radius: 2px; }
.team-list::-webkit-scrollbar-thumb { background: rgba(0, 212, 255, 0.4); border-radius: 2px; }

.team-item {
  padding: 6px 8px;
  background: rgba(0, 60, 120, 0.06);
  border: 1px solid rgba(0, 212, 255, 0.08);
  border-radius: 3px;
}

.team-rank-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 3px;
}

.team-rank {
  width: 16px;
  height: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  border-radius: 2px;
  background: rgba(0, 212, 255, 0.15);
  color: var(--primary-blue);
}

.team-rank.rank-1 { background: rgba(255, 200, 0, 0.2); color: #ffc800; }
.team-rank.rank-2 { background: rgba(180, 180, 180, 0.15); color: #c0c0c0; }
.team-rank.rank-3 { background: rgba(205, 127, 50, 0.15); color: #cd7f32; }

.team-name {
  flex: 1;
  font-size: 11px;
  color: var(--text-primary);
  font-weight: 500;
}

.team-score {
  font-size: 13px;
  font-weight: 700;
  color: var(--accent-green);
  font-family: 'Consolas', monospace;
}

.team-score-unit { font-size: 9px; color: var(--text-secondary); margin-left: 1px; }

.team-detail {
  display: flex;
  gap: 4px;
  margin: 4px 0;
}

.team-detail-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 3px 2px;
  background: rgba(0, 102, 255, 0.05);
  border-radius: 2px;
}

.td-label {
  font-size: 8px;
  color: var(--text-secondary);
  white-space: nowrap;
}

.td-value {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-primary);
  font-family: 'Consolas', monospace;
}

.td-value.green { color: var(--accent-green); }

.td-unit {
  font-size: 8px;
  color: var(--text-secondary);
  margin-left: 1px;
}

.team-sub {
  font-size: 9px;
  color: var(--text-secondary);
  opacity: 0.7;
  margin-top: 2px;
}

/* 中央 3D 视图 */
.lm-center {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.factory-3d-wrap {
  flex: 1;
  display: flex;
  flex-direction: column;
  border: 1px solid rgba(0, 212, 255, 0.35);
  border-radius: 4px;
  background: transparent;
  min-height: 0;
  overflow: hidden;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
}

.view-titlebar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: linear-gradient(180deg, rgba(0, 30, 60, 0.85) 0%, rgba(0, 20, 45, 0.65) 100%);
  border-bottom: 1px solid rgba(0, 212, 255, 0.25);
  flex-shrink: 0;
  font-size: 11px;
  gap: 8px;
  box-shadow: inset 0 1px 0 rgba(0, 212, 255, 0.08);
}

.view-title-left {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
}

.vt-scope { color: var(--primary-blue); font-weight: 700; font-size: 12px; }
.vt-dot   { color: var(--text-secondary); opacity: 0.5; }
.vt-flow  { color: var(--primary-blue); font-weight: 500; }
.vt-line  { color: var(--text-primary); }
.vt-sn    { color: var(--text-secondary); font-family: 'Consolas', monospace; font-size: 10px; opacity: 0.85; }

.view-title-right {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  color: var(--text-secondary);
}

.vt-tab {
  cursor: pointer;
  padding: 1px 4px;
  border-radius: 2px;
}

.vt-tab.active {
  color: var(--primary-blue);
  background: rgba(0, 212, 255, 0.15);
  font-weight: 600;
}

.vt-divider { color: var(--text-secondary); opacity: 0.4; }

.vt-tag {
  padding: 1px 6px;
  background: rgba(0, 212, 255, 0.08);
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-radius: 8px;
  font-size: 9px;
}

.vt-tag.current {
  background: rgba(0, 255, 136, 0.12);
  border-color: rgba(0, 255, 136, 0.3);
  color: var(--accent-green);
}

.factory-3d {
  flex: 1;
  background: transparent;
  min-height: 0;
  position: relative;
}

.replay-bar {
  position: relative;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, rgba(0, 30, 60, 0.85) 0%, rgba(0, 20, 45, 0.75) 100%);
  border-top: 1px solid rgba(0, 212, 255, 0.25);
  flex-shrink: 0;
  font-size: 10px;
}

.replay-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  gap: 8px;
}

.replay-left,
.replay-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}

.replay-label {
  color: var(--text-secondary);
  font-weight: 600;
  letter-spacing: 0.5px;
}

.replay-sep {
  color: var(--text-secondary);
  opacity: 0.4;
}

.replay-span {
  color: var(--text-secondary);
  opacity: 0.8;
  font-family: 'Consolas', monospace;
}

/* 日期选择按钮 */
.date-picker {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  background: rgba(0, 102, 255, 0.10);
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-radius: 2px;
  color: var(--primary-blue);
  font-size: 10px;
  font-family: 'Consolas', monospace;
  cursor: pointer;
  transition: all 0.2s;
}

.date-picker:hover { background: rgba(0, 212, 255, 0.18); }

.date-picker.open {
  background: rgba(0, 212, 255, 0.25);
  border-color: var(--primary-blue);
  box-shadow: 0 0 6px rgba(0, 212, 255, 0.3);
}

.date-caret {
  font-size: 8px;
  opacity: 0.7;
}

.current-time {
  color: var(--accent-green);
  font-family: 'Consolas', monospace;
  font-weight: 600;
  text-shadow: 0 0 4px rgba(0, 255, 136, 0.3);
  white-space: nowrap;
}

/* 切回实时按钮（显著化） */
.realtime-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: 4px;
  padding: 5px 14px;
  background: linear-gradient(135deg, rgba(0, 255, 136, 0.25) 0%, rgba(0, 212, 255, 0.30) 100%);
  border: 1.5px solid var(--accent-green);
  border-radius: 4px;
  color: var(--accent-green);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 1px;
  cursor: pointer;
  position: relative;
  box-shadow:
    0 0 10px rgba(0, 255, 136, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.15);
  transition: all 0.2s;
  text-shadow: 0 0 6px rgba(0, 255, 136, 0.5);
  animation: rt-pulse 1.8s ease-in-out infinite;
}

.realtime-btn::before,
.realtime-btn::after {
  content: '';
  position: absolute;
  width: 6px;
  height: 6px;
  border: 1.5px solid var(--accent-green);
  opacity: 0.85;
}

.realtime-btn::before { top: -1.5px; left: -1.5px;  border-right: none; border-bottom: none; }
.realtime-btn::after  { bottom: -1.5px; right: -1.5px; border-left: none; border-top: none; }

.realtime-btn:hover {
  background: linear-gradient(135deg, rgba(0, 255, 136, 0.35) 0%, rgba(0, 212, 255, 0.40) 100%);
  box-shadow:
    0 0 14px rgba(0, 255, 136, 0.6),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
  transform: translateY(-1px);
}

.realtime-btn:active {
  transform: translateY(0);
  box-shadow: 0 0 8px rgba(0, 255, 136, 0.5);
}

.rt-icon {
  font-size: 16px;
  line-height: 1;
  display: inline-block;
  animation: rt-spin 2.5s linear infinite;
}

.rt-label { white-space: nowrap; }

@keyframes rt-pulse {
  0%, 100% {
    box-shadow:
      0 0 10px rgba(0, 255, 136, 0.4),
      inset 0 1px 0 rgba(255, 255, 255, 0.15);
  }
  50% {
    box-shadow:
      0 0 18px rgba(0, 255, 136, 0.7),
      inset 0 1px 0 rgba(255, 255, 255, 0.2);
  }
}

@keyframes rt-spin {
  from { transform: rotate(0deg);   }
  to   { transform: rotate(360deg); }
}

/* 第二行：滑块 */
.replay-bottom {
  padding: 4px 16px 12px;
  display: flex;
  align-items: stretch;
  position: relative;
}

.slider-wrap {
  position: relative;
  width: 100%;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  user-select: none;
}

.slider-wrap.dragging { cursor: grabbing; }

.slider-track {
  position: relative;
  height: 6px;
  background: rgba(0, 212, 255, 0.08);
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-radius: 3px;
  margin: 8px 12px 0;
  flex-shrink: 0;
}

.slider-fill {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  background: linear-gradient(90deg, var(--primary-blue), var(--accent-green));
  border-radius: 3px;
  pointer-events: none;
  transition: width 0.05s;
  box-shadow: 0 0 4px rgba(0, 212, 255, 0.4);
}

.slider-tick {
  position: absolute;
  top: 50%;
  width: 2px;
  height: 10px;
  margin-left: -1px;
  background: rgba(0, 212, 255, 0.4);
  border-radius: 1px;
  transform: translateY(-50%);
  cursor: pointer;
  transition: all 0.15s;
}

.slider-tick:hover { background: var(--primary-blue); height: 14px; }

.slider-tick.active { background: var(--primary-blue); }

.slider-tick.current {
  background: var(--accent-green);
  box-shadow: 0 0 6px var(--accent-green);
  width: 3px;
  height: 14px;
  margin-left: -1.5px;
}

.slider-tick.evening { background: rgba(255, 170, 0, 0.5); }
.slider-tick.evening.active,
.slider-tick.evening.current { background: var(--accent-yellow); }

.slider-thumb {
  position: absolute;
  top: 50%;
  width: 12px;
  height: 12px;
  background: var(--accent-green);
  border: 2px solid #fff;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
  box-shadow: 0 0 8px var(--accent-green);
  transition: left 0.05s;
}

.slider-labels {
  position: relative;
  display: flex;
  justify-content: space-between;
  padding: 6px 12px 0;
  pointer-events: none;
  flex: 1;
  min-height: 0;
}

.slider-day-block {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
}

.day-label {
  font-size: 12px;
  color: var(--text-primary);
  font-family: 'Consolas', monospace;
  font-weight: 600;
  margin-bottom: 3px;
  padding-top: 0;
  border-top: none;
  width: 100%;
  text-align: center;
  letter-spacing: 0.5px;
  line-height: 1.2;
}

.day-label.today {
  color: var(--accent-green);
  font-weight: 700;
  text-shadow: 0 0 4px rgba(0, 255, 136, 0.4);
}

.day-slots {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  width: 100%;
  pointer-events: auto;
  padding-bottom: 2px;
}

.slot-label {
  font-size: 10px;
  color: var(--text-secondary);
  opacity: 0.7;
  font-family: 'Consolas', monospace;
  cursor: pointer;
  padding: 1px 4px;
  border-radius: 1px;
  transition: all 0.15s;
}

.slot-label:hover {
  color: var(--primary-blue);
  background: rgba(0, 212, 255, 0.15);
}

.slot-label.active {
  opacity: 1;
  color: var(--primary-blue);
  font-weight: 700;
  font-size: 11px;
}

.slot-label.current {
  color: var(--accent-green);
  background: rgba(0, 255, 136, 0.18);
  box-shadow: 0 0 6px rgba(0, 255, 136, 0.4);
  font-size: 11px;
  font-weight: 700;
}

/* 日历弹窗 */
.calendar-popup {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 80px;
  width: 260px;
  background: rgba(8, 20, 40, 0.96);
  border: 1px solid var(--primary-blue);
  border-radius: 4px;
  padding: 8px;
  z-index: 100;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.6), 0 0 8px rgba(0, 212, 255, 0.3);
  backdrop-filter: blur(6px);
  font-size: 10px;
  cursor: default;
}

.cal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 4px 6px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
  margin-bottom: 4px;
}

.cal-title {
  color: var(--primary-blue);
  font-weight: 700;
  font-size: 11px;
  font-family: 'Consolas', monospace;
}

.cal-nav {
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 212, 255, 0.1);
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-radius: 2px;
  color: var(--primary-blue);
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
}

.cal-nav:hover { background: rgba(0, 212, 255, 0.25); }

.cal-weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
  margin-bottom: 4px;
}

.cal-weekdays span {
  text-align: center;
  font-size: 9px;
  color: var(--text-secondary);
  padding: 2px 0;
  font-weight: 600;
}

.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
}

.cal-cell {
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  color: var(--text-primary);
  background: rgba(0, 60, 120, 0.08);
  border: 1px solid transparent;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s;
  font-family: 'Consolas', monospace;
}

.cal-cell.empty {
  background: transparent;
  cursor: default;
}

.cal-cell:hover:not(.empty) {
  background: rgba(0, 212, 255, 0.2);
  border-color: rgba(0, 212, 255, 0.4);
}

.cal-cell.inrange {
  background: rgba(0, 212, 255, 0.10);
  color: var(--primary-blue);
}

.cal-cell.start {
  background: linear-gradient(135deg, var(--primary-blue), var(--accent-green));
  color: #fff;
  font-weight: 700;
  border-color: var(--accent-green);
  box-shadow: 0 0 6px rgba(0, 255, 136, 0.4);
}

.cal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid rgba(0, 212, 255, 0.15);
}

.cal-tip {
  color: var(--text-secondary);
  font-size: 9px;
  opacity: 0.75;
}

.cal-close {
  padding: 2px 8px;
  background: rgba(0, 212, 255, 0.15);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 2px;
  color: var(--primary-blue);
  font-size: 9px;
  cursor: pointer;
}

.cal-close:hover { background: rgba(0, 212, 255, 0.25); }

/* 右侧 */
.lm-right {
  width: 380px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}

.anomaly-panel { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
.board-panel   { flex: 1.4 1 0; min-height: 0; display: flex; flex-direction: column; }

/* 异常处置 */
.anomaly-summary {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 10px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.08);
  flex-shrink: 0;
}

.as-total {
  display: flex;
  align-items: baseline;
  gap: 2px;
  flex-shrink: 0;
}

.as-num {
  font-size: 24px;
  font-weight: 700;
  color: var(--accent-red);
  font-family: 'Consolas', monospace;
  line-height: 1;
  text-shadow: 0 0 6px rgba(255, 68, 68, 0.4);
}

.as-unit {
  font-size: 11px;
  color: var(--text-secondary);
}

.as-stats {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.as-stat {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
}

.as-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.as-dot.critical { background: var(--accent-red); box-shadow: 0 0 4px var(--accent-red); }
.as-dot.warning  { background: var(--accent-yellow); box-shadow: 0 0 4px var(--accent-yellow); }
.as-dot.info     { background: var(--primary-blue); box-shadow: 0 0 4px var(--primary-blue); }

.as-label {
  flex: 1;
  color: var(--text-secondary);
}

.as-value {
  font-weight: 700;
  color: var(--text-primary);
  font-family: 'Consolas', monospace;
}

.as-value.critical { color: var(--accent-red); }
.as-value.warning  { color: var(--accent-yellow); }

.as-min {
  font-size: 8px;
  color: var(--text-secondary);
  margin-left: 1px;
}

.anomaly-list {
  flex: 1;
  overflow-y: auto;
  padding: 4px 8px 8px;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.anomaly-list::-webkit-scrollbar { width: 4px; }
.anomaly-list::-webkit-scrollbar-track { background: rgba(0, 212, 255, 0.05); border-radius: 2px; }
.anomaly-list::-webkit-scrollbar-thumb { background: rgba(0, 212, 255, 0.4); border-radius: 2px; }

.anomaly-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 6px;
  background: rgba(255, 68, 68, 0.06);
  border: 1px solid rgba(255, 68, 68, 0.2);
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.2s;
}

.anomaly-item:hover {
  background: rgba(255, 68, 68, 0.12);
  border-color: rgba(255, 68, 68, 0.4);
}

.ai-left {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
}

.ai-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent-red);
  box-shadow: 0 0 4px var(--accent-red);
  flex-shrink: 0;
  animation: ai-pulse 1.5s infinite;
}

@keyframes ai-pulse {
  0%, 100% { opacity: 1; }
  50%      { opacity: 0.4; }
}

.ai-info { min-width: 0; }

.ai-name {
  font-size: 11px;
  color: var(--text-primary);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ai-station {
  font-size: 9px;
  color: var(--text-secondary);
  opacity: 0.85;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ai-count {
  font-size: 14px;
  font-weight: 700;
  color: var(--accent-red);
  font-family: 'Consolas', monospace;
  flex-shrink: 0;
  margin-left: 6px;
}

/* 执行看板 */
.board-sn {
  padding: 8px 10px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.08);
  flex-shrink: 0;
}

.sn-label {
  font-size: 9px;
  color: var(--text-secondary);
  opacity: 0.7;
}

.sn-value {
  font-size: 13px;
  color: var(--primary-blue);
  font-family: 'Consolas', monospace;
  font-weight: 600;
  margin: 2px 0 4px;
  word-break: break-all;
}

.sn-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  font-size: 10px;
  color: var(--text-primary);
}

.sn-tag {
  color: var(--text-secondary);
  margin-right: 2px;
  opacity: 0.7;
}

.sn-progress {
  color: var(--accent-green);
  font-weight: 600;
  font-family: 'Consolas', monospace;
}

.sn-state {
  color: var(--accent-yellow);
  font-weight: 600;
}

.order-progress {
  padding: 6px 10px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.08);
  flex-shrink: 0;
}

.op-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10px;
  color: var(--text-secondary);
  margin-bottom: 4px;
}

.op-id {
  color: var(--primary-blue);
  font-family: 'Consolas', monospace;
  font-weight: 600;
}

.op-percent {
  font-size: 18px;
  font-weight: 700;
  color: var(--text-primary);
  font-family: 'Consolas', monospace;
  margin-bottom: 3px;
}

.op-bar {
  height: 4px;
  background: rgba(0, 212, 255, 0.08);
  border-radius: 2px;
  overflow: hidden;
  margin-bottom: 6px;
}

.op-bar-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--primary-blue), var(--accent-green));
  border-radius: 2px;
  transition: width 0.4s;
}

.op-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
}

.op-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 3px 2px;
  background: rgba(0, 102, 255, 0.05);
  border-radius: 2px;
}

.op-num {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
  font-family: 'Consolas', monospace;
  line-height: 1;
}

.op-cap {
  font-size: 9px;
  color: var(--text-secondary);
}

.pool-row {
  display: flex;
  gap: 4px;
  padding: 6px 10px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.08);
  flex-shrink: 0;
}

.pool-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 4px 2px;
  background: rgba(0, 102, 255, 0.06);
  border: 1px solid rgba(0, 212, 255, 0.12);
  border-radius: 2px;
}

.pool-label {
  font-size: 9px;
  color: var(--text-secondary);
}

.pool-num {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
  font-family: 'Consolas', monospace;
  line-height: 1;
}

.pool-num.running  { color: var(--accent-yellow); }
.pool-num.finished { color: var(--accent-green); }

.workorder-grid {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
  padding: 8px 10px 10px;
  min-height: 0;
  overflow-y: auto;
  align-content: start;
}

.workorder-grid::-webkit-scrollbar { width: 4px; }
.workorder-grid::-webkit-scrollbar-track { background: rgba(0, 212, 255, 0.05); border-radius: 2px; }
.workorder-grid::-webkit-scrollbar-thumb { background: rgba(0, 212, 255, 0.4); border-radius: 2px; }

.wo-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 6px 8px;
  background: rgba(0, 30, 60, 0.45);
  border: 1px solid rgba(0, 212, 255, 0.18);
  border-radius: 3px;
  cursor: pointer;
  transition: all 0.2s;
  min-width: 0;
}

.wo-card:hover { background: rgba(0, 212, 255, 0.12); border-color: rgba(0, 212, 255, 0.35); }

.wo-card.order-running  { border-color: rgba(255, 170, 0, 0.4);  background: rgba(255, 170, 0, 0.08); }
.wo-card.order-waiting  { border-color: rgba(160, 196, 232, 0.25); }
.wo-card.order-finished { border-color: rgba(0, 255, 136, 0.35);  background: rgba(0, 255, 136, 0.06); }

.wo-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.wo-id {
  font-size: 11px;
  color: var(--primary-blue);
  font-family: 'Consolas', monospace;
  font-weight: 700;
  white-space: nowrap;
}

.wo-status {
  font-size: 9px;
  padding: 1px 6px;
  border-radius: 8px;
  background: rgba(0, 212, 255, 0.18);
  color: var(--primary-blue);
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
}

.wo-card.order-running  .wo-status { background: rgba(255, 170, 0, 0.25); color: var(--accent-yellow); }
.wo-card.order-waiting  .wo-status { background: rgba(160, 196, 232, 0.2); color: var(--text-secondary); }
.wo-card.order-finished .wo-status { background: rgba(0, 255, 136, 0.2);  color: var(--accent-green); }

.wo-sn {
  font-size: 9px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.2;
}

.wo-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 9px;
  color: var(--text-secondary);
}

.wo-station {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
  min-width: 0;
  opacity: 0.85;
}

.wo-time {
  display: flex;
  align-items: center;
  gap: 3px;
  font-size: 9px;
  color: var(--text-secondary);
  opacity: 0.85;
  font-family: 'Consolas', monospace;
}

.wo-time-icon {
  font-size: 9px;
  opacity: 0.7;
}

.wo-progress-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
}

.wo-progress-bar {
  flex: 1;
  height: 4px;
  background: rgba(0, 212, 255, 0.08);
  border-radius: 2px;
  overflow: hidden;
  min-width: 0;
}

.wo-progress-fill {
  height: 100%;
  border-radius: 2px;
  transition: width 0.3s;
  background: linear-gradient(90deg, var(--primary-blue), var(--accent-green));
}

.wo-progress-fill.order-running  { background: linear-gradient(90deg, var(--accent-yellow), var(--accent-orange, #ff8800)); }
.wo-progress-fill.order-waiting  { background: rgba(160, 196, 232, 0.4); }
.wo-progress-fill.order-finished { background: var(--accent-green); box-shadow: 0 0 4px var(--accent-green); }

.wo-progress-text {
  font-size: 10px;
  color: var(--text-primary);
  font-weight: 700;
  font-family: 'Consolas', monospace;
  flex-shrink: 0;
  min-width: 26px;
  text-align: right;
}

/* =================== 执行看板 - 3 级导航样式 =================== */
.board-panel {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

/* 头部：面包屑 + 订单池 */
.board-breadcrumb {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 50%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.crumb-link {
  color: var(--text-secondary);
  cursor: pointer;
  transition: color 0.2s;
}
.crumb-link:hover { color: var(--primary-blue); text-decoration: underline; }
.crumb-sep { opacity: 0.4; }
.crumb-current { color: var(--primary-blue); font-weight: 600; }

.board-pool-inline {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px 6px;
  font-size: 10px;
  background: rgba(0, 30, 60, 0.3);
  border-bottom: 1px solid rgba(0, 212, 255, 0.08);
  flex-shrink: 0;
  flex-wrap: wrap;
}
.pool-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  background: rgba(160, 196, 232, 0.1);
  border: 1px solid rgba(160, 196, 232, 0.25);
  border-radius: 10px;
  color: var(--text-secondary);
  font-family: 'Consolas', monospace;
}
.pool-pill i { font-style: normal; opacity: 0.7; font-size: 9px; }
.pool-pill.running  { background: rgba(255, 170, 0, 0.12);  border-color: rgba(255, 170, 0, 0.35);  color: var(--accent-yellow); }
.pool-pill.finished { background: rgba(0, 255, 136, 0.1);   border-color: rgba(0, 255, 136, 0.35);  color: var(--accent-green); }
.pool-pill.paused   { background: rgba(255, 68, 68, 0.12);  border-color: rgba(255, 68, 68, 0.35);  color: var(--accent-red); }

/* 搜索栏 */
.board-search {
  position: relative;
  display: flex;
  align-items: center;
  margin: 6px 10px 4px;
  background: rgba(0, 30, 60, 0.5);
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-radius: 4px;
  padding: 0 8px;
  height: 26px;
  flex-shrink: 0;
}
.board-search:focus-within { border-color: var(--primary-blue); box-shadow: 0 0 0 1px rgba(0, 212, 255, 0.25); }
.board-search-icon { color: var(--text-secondary); font-size: 12px; margin-right: 6px; opacity: 0.7; }
.board-search-input {
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  color: var(--text-primary);
  font-size: 12px;
  font-family: inherit;
  letter-spacing: 0.3px;
}
.board-search-input::placeholder { color: rgba(160, 196, 232, 0.5); }
.board-search-clear {
  background: transparent;
  border: none;
  color: var(--text-secondary);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  padding: 0 4px;
  opacity: 0.7;
  transition: opacity 0.2s;
}
.board-search-clear:hover { opacity: 1; color: var(--accent-red); }

/* =========== L1：订单列表（卡片式，纵向堆叠） =========== */
.order-list {
  flex: 1;
  overflow-y: auto;
  padding: 4px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 0;
}
.order-list::-webkit-scrollbar { width: 4px; }
.order-list::-webkit-scrollbar-track { background: rgba(0, 212, 255, 0.05); border-radius: 2px; }
.order-list::-webkit-scrollbar-thumb { background: rgba(0, 212, 255, 0.4); border-radius: 2px; }

.ol-head {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 4px 4px 2px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
  flex-shrink: 0;
}
.ol-head small { color: var(--text-secondary); opacity: 0.6; font-size: 10px; font-weight: 400; margin-left: auto; }

.ol-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px 8px 12px;
  background: linear-gradient(135deg, rgba(0, 30, 60, 0.5), rgba(0, 20, 45, 0.4));
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s;
  flex-shrink: 0;
}
.ol-card::before { content: ''; position: absolute; left: 0; top: 8px; bottom: 8px; width: 3px; background: var(--primary-blue); border-radius: 0 2px 2px 0; opacity: 0.5; transition: opacity 0.2s; }
.ol-card:hover { background: linear-gradient(135deg, rgba(0, 50, 100, 0.55), rgba(0, 30, 70, 0.45)); border-color: var(--primary-blue); transform: translateX(2px); }
.ol-card:hover::before { opacity: 1; }
.ol-card.os-running::before  { background: var(--accent-yellow); }
.ol-card.os-finished::before { background: var(--accent-green); }
.ol-card.os-paused::before   { background: var(--accent-red); }
.ol-card.os-waiting::before  { background: var(--text-secondary); }

.olc-top { display: flex; align-items: center; gap: 6px; }
.olc-id { font-size: 12px; font-weight: 700; color: var(--primary-blue); font-family: 'Consolas', monospace; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.olc-arrow { font-size: 16px; color: var(--primary-blue); opacity: 0.4; transition: all 0.2s; flex-shrink: 0; }
.ol-card:hover .olc-arrow { opacity: 1; transform: translateX(2px); }

.olc-mid { font-size: 12px; color: var(--text-primary); }
.olc-name { font-weight: 500; }
.olc-name em { color: var(--text-secondary); font-style: normal; opacity: 0.7; font-size: 11px; margin-left: 2px; }

.olc-bot { display: flex; align-items: center; gap: 10px; font-size: 10px; color: var(--text-secondary); font-family: 'Consolas', monospace; flex-wrap: wrap; }
.olc-bot i { font-style: normal; opacity: 0.55; margin-right: 4px; }
.olc-sn { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.olc-time { flex-shrink: 0; opacity: 0.85; }

.st-pill {
  display: inline-block;
  padding: 1px 8px;
  border-radius: 10px;
  font-size: 10px;
  font-weight: 500;
  background: rgba(160, 196, 232, 0.15);
  color: var(--text-secondary);
  border: 1px solid rgba(160, 196, 232, 0.3);
  flex-shrink: 0;
}
.st-pill.os-running  { background: rgba(255, 170, 0, 0.15);  color: var(--accent-yellow); border-color: rgba(255, 170, 0, 0.4); }
.st-pill.os-finished { background: rgba(0, 255, 136, 0.12);   color: var(--accent-green);  border-color: rgba(0, 255, 136, 0.35); }
.st-pill.os-paused   { background: rgba(255, 68, 68, 0.15);  color: var(--accent-red);    border-color: rgba(255, 68, 68, 0.4); }
.st-pill.os-waiting  { background: rgba(160, 196, 232, 0.12); color: var(--text-secondary); }

.order-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 0;
  gap: 6px;
  color: var(--text-secondary);
  opacity: 0.6;
}
.order-empty small { font-size: 10px; opacity: 0.7; }

/* =========== L2：订单详情 =========== */
.order-detail {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.od-summary {
  margin: 6px 10px 0;
  padding: 6px 10px;
  background: rgba(0, 30, 60, 0.4);
  border: 1px solid rgba(0, 212, 255, 0.18);
  border-radius: 4px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px 16px;
  flex-shrink: 0;
}
.ods-row { display: flex; align-items: center; gap: 6px; font-size: 11px; min-width: 0; }
.ods-label { color: var(--text-secondary); opacity: 0.7; min-width: 50px; flex-shrink: 0; }
.ods-value { color: var(--text-primary); font-family: 'Consolas', monospace; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ods-row .st-pill { margin-left: auto; flex-shrink: 0; }

.od-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
  padding: 6px 10px 0;
  flex-shrink: 0;
}
.ods-card {
  background: rgba(0, 30, 60, 0.35);
  border: 1px solid rgba(0, 212, 255, 0.18);
  border-radius: 4px;
  padding: 4px 4px;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.ods-card .ods-num { font-size: 18px; font-weight: 700; color: var(--text-primary); font-family: 'Consolas', monospace; line-height: 1.1; }
.ods-card .ods-num i { font-size: 11px; font-style: normal; opacity: 0.7; margin-left: 1px; font-weight: 400; }
.ods-card .ods-cap { font-size: 9px; color: var(--text-secondary); opacity: 0.75; }
.ods-card.total    .ods-num { color: var(--text-primary); }
.ods-card.finished .ods-num { color: var(--accent-green); }
.ods-card.running  .ods-num { color: var(--accent-yellow); }
.ods-card.percent  .ods-num { color: var(--primary-blue); }
.ods-card.percent  { background: linear-gradient(135deg, rgba(0, 30, 60, 0.5), rgba(0, 50, 100, 0.4)); border-color: rgba(0, 212, 255, 0.35); }

.od-stats-sub {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px 0;
  font-size: 10px;
  color: var(--text-secondary);
  flex-shrink: 0;
}
.ods-sub-item { display: inline-flex; align-items: baseline; gap: 4px; }
.ods-sub-item i { font-style: normal; opacity: 0.7; }
.ods-sub-item b { color: var(--text-primary); font-weight: 600; font-family: 'Consolas', monospace; font-size: 11px; }
.ods-sub-item.fault b { color: var(--accent-red); }
.ods-sub-sep { width: 1px; height: 10px; background: rgba(0, 212, 255, 0.15); }

.back-list-btn {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px 2px 4px;
  background: rgba(0, 212, 255, 0.1);
  border: 1px solid rgba(0, 212, 255, 0.35);
  border-radius: 10px;
  color: var(--primary-blue);
  font-family: inherit;
  font-size: 10px;
  cursor: pointer;
  transition: all 0.2s;
  flex-shrink: 0;
}
.back-list-btn:hover {
  background: rgba(0, 212, 255, 0.22);
  border-color: var(--primary-blue);
  box-shadow: 0 0 6px rgba(0, 212, 255, 0.3);
}
.back-list-btn:active { transform: scale(0.97); }
.back-list-btn .blb-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 12px;
  height: 12px;
  font-size: 12px;
  line-height: 1;
  color: var(--primary-blue);
  font-weight: 700;
}

.od-stations-head {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 6px 10px 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
  border-top: 1px solid rgba(0, 212, 255, 0.1);
  margin-top: 4px;
  flex-shrink: 0;
}
.od-stations-head small { color: var(--text-secondary); opacity: 0.6; font-size: 10px; font-weight: 400; margin-left: auto; }

.od-stations {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 2px 10px 10px;
  min-height: 0;
}
.od-stations::-webkit-scrollbar { width: 4px; }
.od-stations::-webkit-scrollbar-track { background: rgba(0, 212, 255, 0.05); }
.od-stations::-webkit-scrollbar-thumb { background: rgba(0, 212, 255, 0.4); border-radius: 2px; }

.station-card {
  position: relative;
  padding: 7px 10px 6px 14px;
  background: linear-gradient(135deg, rgba(0, 30, 60, 0.5), rgba(0, 20, 45, 0.4));
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.station-card::before { content: ''; position: absolute; left: 0; top: 8px; bottom: 8px; width: 3px; background: var(--primary-blue); border-radius: 0 2px 2px 0; opacity: 0.6; transition: opacity 0.2s; }
.station-card:hover { background: linear-gradient(135deg, rgba(0, 50, 100, 0.55), rgba(0, 30, 70, 0.45)); border-color: var(--primary-blue); transform: translateX(2px); }
.station-card:hover::before { opacity: 1; }

.stc-head { display: flex; align-items: center; gap: 6px; }
.stc-idx {
  font-family: 'Consolas', monospace;
  font-size: 10px;
  color: var(--text-secondary);
  background: rgba(0, 212, 255, 0.12);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 2px;
  padding: 1px 4px;
  flex-shrink: 0;
}
.stc-title { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0; }
.stc-name { font-size: 12px; font-weight: 600; color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.stc-id { font-size: 9px; color: var(--text-secondary); opacity: 0.65; font-family: 'Consolas', monospace; }
.stc-arrow { font-size: 14px; color: var(--primary-blue); opacity: 0.5; transition: all 0.2s; flex-shrink: 0; }
.station-card:hover .stc-arrow { opacity: 1; transform: translateX(2px); }

.stc-personnel { display: flex; flex-wrap: wrap; gap: 3px; }
.ppl-chip {
  display: inline-flex;
  align-items: center;
  gap: 1px;
  padding: 0 6px;
  font-size: 10px;
  border-radius: 8px;
  background: rgba(160, 196, 232, 0.1);
  border: 1px solid rgba(160, 196, 232, 0.25);
  color: var(--text-secondary);
  line-height: 16px;
}
.ppl-chip i { font-style: normal; color: var(--accent-yellow); font-size: 8px; margin-left: 1px; }
.ppl-chip.ppl-leader { background: rgba(255, 170, 0, 0.15); border-color: rgba(255, 170, 0, 0.4); color: var(--accent-yellow); }
.ppl-chip.ppl-qc     { background: rgba(255, 68, 68, 0.12); border-color: rgba(255, 68, 68, 0.3); color: var(--accent-red); }
.ppl-chip.ppl-op     { background: rgba(0, 212, 255, 0.1);  border-color: rgba(0, 212, 255, 0.3); color: var(--primary-blue); }

.stc-foot { display: flex; align-items: center; gap: 8px; }
.stc-sum { font-size: 10px; color: var(--text-secondary); white-space: nowrap; flex-shrink: 0; }
.stc-sum i { color: var(--text-primary); font-weight: 600; font-style: normal; margin-right: 2px; font-family: 'Consolas', monospace; }
.stc-progress { flex: 1; height: 3px; background: rgba(0, 212, 255, 0.1); border-radius: 2px; overflow: hidden; min-width: 0; }
.stc-progress-fill { height: 100%; background: linear-gradient(90deg, var(--primary-blue), var(--accent-green)); transition: width 0.3s; }

/* =========== L3：工位详情 =========== */
.station-detail {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.sd-head {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  background: linear-gradient(135deg, rgba(0, 50, 100, 0.5), rgba(0, 30, 70, 0.4));
  border-bottom: 1px solid rgba(0, 212, 255, 0.25);
  flex-shrink: 0;
}
.sdh-main { min-width: 0; }
.sdh-name { font-size: 13px; font-weight: 700; color: var(--text-primary); margin-bottom: 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sdh-id { font-size: 10px; color: var(--text-secondary); opacity: 0.7; font-family: 'Consolas', monospace; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.sdh-percent { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.sdh-pct-num { font-size: 16px; font-weight: 700; color: var(--accent-green); font-family: 'Consolas', monospace; }
.sdh-pct-num i { font-size: 11px; font-style: normal; opacity: 0.7; font-weight: 400; }
.sdh-pct-bar { width: 64px; height: 4px; background: rgba(0, 212, 255, 0.1); border-radius: 2px; overflow: hidden; }
.sdh-pct-bar i { display: block; height: 100%; background: linear-gradient(90deg, var(--primary-blue), var(--accent-green)); transition: width 0.3s; }
.sdh-cap { font-size: 10px; color: var(--text-secondary); opacity: 0.75; font-family: 'Consolas', monospace; }

.sd-personnel {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  background: rgba(0, 30, 60, 0.3);
  border-bottom: 1px solid rgba(0, 212, 255, 0.08);
  flex-shrink: 0;
  flex-wrap: wrap;
}
.sdp-label { font-size: 10px; color: var(--text-secondary); opacity: 0.7; }
.sdp-list { display: flex; gap: 4px; flex-wrap: wrap; flex: 1; }
.sdp-list .ppl-chip { font-size: 10px; padding: 0 6px; line-height: 16px; }

.sd-orders-head {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 6px 10px 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
  flex-shrink: 0;
}
.sd-orders-head small { color: var(--text-secondary); opacity: 0.6; font-size: 10px; font-weight: 400; margin-left: auto; }

.sd-orders {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 2px 10px 10px;
  min-height: 0;
}
.sd-orders::-webkit-scrollbar { width: 4px; }
.sd-orders::-webkit-scrollbar-track { background: rgba(0, 212, 255, 0.05); }
.sd-orders::-webkit-scrollbar-thumb { background: rgba(0, 212, 255, 0.4); border-radius: 2px; }

/* =========== 工单卡片（紧凑 1 行 + 1 行 meta） =========== */
.wo-card {
  position: relative;
  padding: 6px 10px 7px 12px;
  background: linear-gradient(135deg, rgba(0, 30, 60, 0.5), rgba(0, 20, 45, 0.4));
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-radius: 4px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  transition: all 0.2s;
  flex-shrink: 0;
}
.wo-card::before { content: ''; position: absolute; left: 0; top: 6px; bottom: 6px; width: 3px; background: var(--primary-blue); border-radius: 0 2px 2px 0; opacity: 0.5; transition: opacity 0.2s; }
.wo-card:hover { border-color: rgba(0, 212, 255, 0.45); transform: translateX(2px); }
.wo-card:hover::before { opacity: 1; }

.wo-card.wo-finished::before { background: var(--accent-green); }
.wo-card.wo-running::before  { background: var(--accent-yellow); }
.wo-card.wo-pending::before  { background: var(--text-secondary); }
.wo-card.wo-fault::before    { background: var(--accent-red); }
.wo-card.wo-paused::before   { background: #ff8800; }

.wo-card.wo-finished { border-color: rgba(0, 255, 136, 0.3); background: linear-gradient(135deg, rgba(0, 60, 30, 0.25), rgba(0, 40, 25, 0.2)); }
.wo-card.wo-running  { border-color: rgba(255, 170, 0, 0.35); background: linear-gradient(135deg, rgba(60, 40, 0, 0.25), rgba(40, 25, 0, 0.2)); }
.wo-card.wo-pending  { opacity: 0.8; }
.wo-card.wo-fault    { border-color: rgba(255, 68, 68, 0.5);  background: linear-gradient(135deg, rgba(80, 10, 10, 0.35), rgba(50, 5, 5, 0.25)); box-shadow: 0 0 6px rgba(255, 68, 68, 0.12); }
.wo-card.wo-paused   { border-color: rgba(255, 136, 0, 0.45); background: linear-gradient(135deg, rgba(60, 30, 0, 0.3), rgba(40, 20, 0, 0.2)); }

.wo-head { display: flex; align-items: center; gap: 6px; min-width: 0; }
.wo-id { font-size: 12px; font-weight: 700; color: var(--primary-blue); font-family: 'Consolas', monospace; flex-shrink: 0; }
.wo-process { font-size: 12px; color: var(--text-primary); font-weight: 500; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wo-status {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 8px;
  background: rgba(160, 196, 232, 0.15);
  color: var(--text-secondary);
  flex-shrink: 0;
}
.wo-status.wo-finished { background: rgba(0, 255, 136, 0.2); color: var(--accent-green); }
.wo-status.wo-running  { background: rgba(255, 170, 0, 0.25); color: var(--accent-yellow); }
.wo-status.wo-pending  { background: rgba(160, 196, 232, 0.15); color: var(--text-secondary); }
.wo-status.wo-fault    { background: rgba(255, 68, 68, 0.25); color: var(--accent-red); }
.wo-status.wo-paused   { background: rgba(255, 136, 0, 0.25); color: #ff8800; }

.wo-meta { display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: 10px; color: var(--text-secondary); align-items: baseline; }
.wo-meta-item { display: inline-flex; align-items: baseline; gap: 3px; min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wo-meta-item i { font-style: normal; opacity: 0.55; }
.wo-meta-item b { color: var(--text-primary); font-weight: 600; font-family: 'Consolas', monospace; }
.wo-meta-item.time { font-family: 'Consolas', monospace; opacity: 0.85; margin-left: auto; }

.wo-fault {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 4px 8px;
  background: rgba(255, 68, 68, 0.12);
  border: 1px solid rgba(255, 68, 68, 0.35);
  border-radius: 3px;
  margin-top: 1px;
}
.wo-fault-icon {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--accent-red);
  color: #fff;
  border-radius: 50%;
  font-size: 10px;
  font-weight: 700;
  margin-top: 1px;
}
.wo-fault-text { font-size: 10px; color: var(--accent-red); line-height: 1.4; }
</style>
