<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from 'vue'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import { callUE, UE_EVENTS, registerUEInterfaceFunction } from '../utils/ue-bridge'

use([CanvasRenderer, BarChart, GridComponent, TooltipComponent])

/* ========== 类型定义 ========== */
type TimeRange = 'today' | 'week' | 'month' | 'year'

interface SubmitData {
  factory: number  // 成检
  army: number     // 军检
}

interface BalanceData {
  week: number
  month: number
}

interface BeatRateItem {
  line: string
  station: string
  model: string
  rate: number
  count: number
  warning: boolean
}

/* ========== 时间维度切换 ========== */
const timeRange = ref<TimeRange>('today')
const isLoading = ref(false)
const lastUpdatedAt = ref<number>(Date.now())

const timeTabs = [
  { key: 'today' as TimeRange, label: '今日' },
  { key: 'week'  as TimeRange, label: '本周' },
  { key: 'month' as TimeRange, label: '本月' },
  { key: 'year'  as TimeRange, label: '本年' }
]

/* ========== 产线提交 / 平衡率 / 产出数据 ========== */
const submitData = ref<SubmitData>({
  factory: 56,
  army:    31
})

const balanceData = ref<BalanceData>({
  week:  87.4,
  month: 89.2
})

/* ========== 产线产出图表（五大产品类） ========== */
const productCategories = ['整体产品', '作动器', '壳体', '功能阀', '作动筒']
const productOutputData = ref<number[]>([20, 18, 22, 15, 12])

/* ========== 产线提交图表 y 轴自适应 ========== */
const outputMaxY = computed(() => {
  const max = Math.max(...productOutputData.value, 1)
  // 向上取整到 5 的倍数，留出顶部空间放 label
  return Math.ceil(max / 5) * 5 + 5
})

const outputOption = computed(() => ({
  tooltip: {
    trigger: 'axis',
    backgroundColor: 'rgba(10, 30, 60, 0.9)',
    borderColor: 'rgba(0, 212, 255, 0.5)',
    textStyle: { color: '#fff', fontSize: 11 },
    formatter: (params: any) => {
      const p = params[0]
      return `${p.name}<br/><span style="color:#00d4ff">●</span> ${p.seriesName}: <b>${p.value}</b> 件`
    }
  },
  grid: {
    left: '3%',
    right: '3%',
    bottom: '3%',
    top: '8%',
    containLabel: true
  },
  xAxis: {
    type: 'category',
    data: productCategories,
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: {
      color: '#a0c4e8',
      fontSize: 10,
      interval: 0,
      rotate: 0
    }
  },
  yAxis: {
    type: 'value',
    max: outputMaxY.value,
    interval: outputMaxY.value / 5,
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { lineStyle: { color: 'rgba(0, 212, 255, 0.08)' } },
    axisLabel: { color: '#a0c4e8', fontSize: 9 }
  },
  series: [
    {
      name: '全厂产出',
      type: 'bar',
      data: productOutputData.value,
      barWidth: '55%',
      itemStyle: {
        color: {
          type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [
            { offset: 0, color: '#00d4ff' },
            { offset: 1, color: '#0066ff' }
          ]
        },
        borderRadius: [3, 3, 0, 0]
      },
      label: {
        show: true,
        position: 'top',
        color: '#fff',
        fontSize: 10,
        fontWeight: 600
      }
    }
  ]
}))

/* ========== 节拍达成率表格 ========== */
const beatRateData = ref<BeatRateItem[]>([
  { line: '功能阀', station: '功能阀装配工作站1', model: 'FV-A01', rate: 58.9, count: 20, warning: true  },
  { line: '功能阀', station: '功能阀装配工作站2', model: 'FV-A01', rate: 58.9, count: 20, warning: true  },
  { line: '功能阀', station: '功能阀装配工作站3', model: 'FV-A01', rate: 58.9, count: 20, warning: true  },
  { line: '壳体',   station: '壳体装配准备工作站', model: 'HS-A01', rate: 58.9, count: 20, warning: true  },
  { line: '壳体',   station: '壳体装配工作站2',     model: 'HS-A01', rate: 58.9, count: 20, warning: true  },
  { line: '壳体',   station: '壳体装配工作站3',     model: 'HS-A01', rate: 58.9, count: 20, warning: true  },
  { line: '壳体',   station: '冷冻装配工作站2',     model: 'HS-A01', rate: 78.9, count: 14, warning: false }
])

/* ========== 时间维度切换 → UE 交互 ========== */
const rangeLabelMap: Record<TimeRange, string> = {
  today: '今日',
  week:  '本周',
  month: '本月',
  year:  '本年'
}

const handleTimeRangeChange = (key: TimeRange) => {
  if (timeRange.value === key && !isLoading.value) {
    // 重复点击同一 Tab：触发手动刷新
    console.log('[产线面板] 重复点击，触发手动刷新:', rangeLabelMap[key])
  } else {
    timeRange.value = key
    console.log('[产线面板] 时间维度切换为:', rangeLabelMap[key])
  }

  isLoading.value = true

  callUE(
    UE_EVENTS.PRODUCTION_TIME_CHANGE,
    {
      source:   'productionPanel',
      range:    key,
      rangeLabel: rangeLabelMap[key],
      currentData: {
        submit:   { ...submitData.value },
        balance:  { ...balanceData.value },
        output:   [...productOutputData.value],
        beat:     beatRateData.value.length
      },
      timestamp: Date.now()
    },
    (response) => {
      // UE 端同步回调（可选）
      console.log('[产线面板] UE 同步回调:', response)
    }
  )
}

/* ========== UE → JS: 数据回填 ========== */
const applyProductionPayload = (payload: any) => {
  if (!payload || typeof payload !== 'object') return

  if (payload.range && payload.range !== timeRange.value) {
    // 允许 UE 端反向同步当前选中维度
    timeRange.value = payload.range
  }

  if (payload.submitData && typeof payload.submitData === 'object') {
    if (typeof payload.submitData.factory === 'number') submitData.value.factory = payload.submitData.factory
    if (typeof payload.submitData.army    === 'number') submitData.value.army    = payload.submitData.army
  }

  if (payload.balanceData && typeof payload.balanceData === 'object') {
    if (typeof payload.balanceData.week  === 'number') balanceData.value.week  = payload.balanceData.week
    if (typeof payload.balanceData.month === 'number') balanceData.value.month = payload.balanceData.month
  }

  if (Array.isArray(payload.productOutputData) && payload.productOutputData.length === productCategories.length) {
    productOutputData.value = payload.productOutputData.map((v: any) => Number(v) || 0)
  }

  if (Array.isArray(payload.beatRateData)) {
    beatRateData.value = payload.beatRateData
      .filter((it: any) => it && typeof it === 'object')
      .map((it: any) => ({
        line:    String(it.line    ?? ''),
        station: String(it.station ?? ''),
        model:   String(it.model   ?? ''),
        rate:    Number(it.rate    ?? 0),
        count:   Number(it.count   ?? 0),
        warning: Boolean(it.warning)
      }))
  }

  lastUpdatedAt.value = Date.now()
}

const updateProductionData = (data: any) => {
  console.log('[产线面板] 收到 UE 数据更新:', data)
  try {
    const payload = typeof data === 'string' ? JSON.parse(data) : data
    applyProductionPayload(payload)
  } catch (err) {
    console.error('[产线面板] 数据解析失败:', err, '原始数据:', data)
  } finally {
    isLoading.value = false
    nextTick(() => updateBeatScrollState())
  }
}

const updateProductionPanel = updateProductionData

registerUEInterfaceFunction('updateProductionData',  updateProductionData)
registerUEInterfaceFunction('updateProductionPanel', updateProductionPanel)

/* ========== 拖动滚动支持 ========== */
const beatScrollRef = ref<HTMLElement | null>(null)
const beatScrollProgress = ref(0)
const beatCanScrollDown = ref(true)
const isDraggingBeat = ref(false)
let dragStartY = 0
let dragStartScrollTop = 0

const updateBeatScrollState = () => {
  const el = beatScrollRef.value
  if (!el) return
  const maxScroll = el.scrollHeight - el.clientHeight
  beatCanScrollDown.value = el.scrollTop < maxScroll - 2
  beatScrollProgress.value = maxScroll > 0 ? (el.scrollTop / maxScroll) * 100 : 0
}

const startDragScroll = (e: MouseEvent) => {
  const el = beatScrollRef.value
  if (!el) return
  isDraggingBeat.value = true
  dragStartY = e.clientY
  dragStartScrollTop = el.scrollTop
  document.addEventListener('mousemove', onDragScroll)
  document.addEventListener('mouseup', stopDragScroll)
  e.preventDefault()
}

const onDragScroll = (e: MouseEvent) => {
  if (!isDraggingBeat.value) return
  const el = beatScrollRef.value
  if (!el) return
  const dy = e.clientY - dragStartY
  el.scrollTop = dragStartScrollTop - dy
}

const stopDragScroll = () => {
  isDraggingBeat.value = false
  document.removeEventListener('mousemove', onDragScroll)
  document.removeEventListener('mouseup', stopDragScroll)
}

const onBeatWheel = (e: WheelEvent) => {
  const el = beatScrollRef.value
  if (!el) return
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    el.scrollTop += e.deltaY
    e.preventDefault()
  }
}

/* ========== 格式化最后更新时间 ========== */
const lastUpdatedText = computed(() => {
  const d = new Date(lastUpdatedAt.value)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
})

onMounted(() => {
  nextTick(() => updateBeatScrollState())
})
</script>

<template>
  <div class="panel production-panel">
    <div class="panel-header">
      <span class="title">产线效率指标</span>
      <div class="time-tabs">
        <span
          v-for="tab in timeTabs"
          :key="tab.key"
          class="tab"
          :class="{ active: timeRange === tab.key }"
          @click="handleTimeRangeChange(tab.key)"
        >{{ tab.label }}</span>
      </div>
      <span class="update-time" :class="{ loading: isLoading }">
        <span class="dot"></span>
        {{ isLoading ? '数据更新中' : '更新于 ' + lastUpdatedText }}
      </span>
    </div>

    <div class="panel-content">
      <!-- 产线提交 / 总体平衡率 -->
      <div class="stat-row">
        <div class="stat-block">
          <span class="stat-label">产线提交</span>
          <div class="stat-items">
            <div class="mini-item">
              <span class="mini-name">成检</span>
              <span class="mini-value">{{ submitData.factory }}</span>
              <span class="mini-unit">件</span>
            </div>
            <div class="mini-item">
              <span class="mini-name">军检</span>
              <span class="mini-value">{{ submitData.army }}</span>
              <span class="mini-unit">件</span>
            </div>
          </div>
        </div>
        <div class="stat-block">
          <span class="stat-label">总体平衡率</span>
          <div class="stat-items">
            <div class="mini-item">
              <span class="mini-name">周</span>
              <span class="mini-value" :class="balanceData.week >= 80 ? 'good' : 'warn'">
                {{ balanceData.week }}%
              </span>
            </div>
            <div class="mini-item">
              <span class="mini-name">月</span>
              <span class="mini-value" :class="balanceData.month >= 80 ? 'good' : 'warn'">
                {{ balanceData.month }}%
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- 产线产出（全厂统计） -->
      <div class="output-section">
        <div class="section-header">
          <span class="section-title">产线产出（全厂）</span>
        </div>
        <div class="output-chart">
          <v-chart :option="outputOption" autoresize />
        </div>
      </div>

      <!-- 节拍达成率(件数法) -->
      <div class="beat-section">
        <div class="section-header">
          <span class="section-title">节拍达成率（件数法）</span>
          <span class="sort-tip">拖动滚动 · 按工位 / 产品型号</span>
        </div>
        <div class="beat-table-wrap">
          <div
            ref="beatScrollRef"
            class="beat-table"
            :class="{ dragging: isDraggingBeat }"
            @scroll="updateBeatScrollState"
            @mousedown="startDragScroll"
            @wheel="onBeatWheel"
          >
            <div class="beat-header">
              <span class="col-line">产线</span>
              <span class="col-station">工位</span>
              <span class="col-model">产品型号</span>
              <span class="col-rate">节拍达成率</span>
              <span class="col-count">件数</span>
            </div>
            <div
              v-for="(item, idx) in beatRateData"
              :key="idx"
              class="beat-row"
            >
              <span class="col-line">{{ item.line }}</span>
              <span class="col-station">{{ item.station }}</span>
              <span class="col-model">{{ item.model }}</span>
              <span class="col-rate" :class="item.warning ? 'warn' : 'good'">{{ item.rate }}%</span>
              <span class="col-count">{{ item.count }}</span>
            </div>
          </div>
          <!-- 滚动进度条 -->
          <div class="beat-scroll-indicator">
            <div
              class="beat-scroll-thumb"
              :style="{ top: beatScrollProgress + '%' }"
            ></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.production-panel {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}

.production-panel .panel-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 10px;
  flex: 1;
  min-height: 0;
}

.production-panel .panel-header {
  display: flex;
  align-items: center;
}

.title {
  font-size: 12px;
  font-weight: 600;
  color: var(--primary-blue);
}

.update-time {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 8px;
  font-size: 9px;
  color: var(--text-secondary);
  opacity: 0.85;
  white-space: nowrap;
}

.update-time .dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent-green);
  box-shadow: 0 0 4px var(--accent-green);
  flex-shrink: 0;
}

.update-time.loading .dot {
  background: var(--accent-yellow);
  box-shadow: 0 0 4px var(--accent-yellow);
  animation: pulse-dot 1s ease-in-out infinite;
}

@keyframes pulse-dot {
  0%, 100% { opacity: 1;   transform: scale(1);   }
  50%      { opacity: 0.4; transform: scale(0.6); }
}

.time-tabs {
  margin-left: auto;
  display: flex;
  gap: 2px;
  background: rgba(0, 212, 255, 0.05);
  border: 1px solid rgba(0, 212, 255, 0.15);
  border-radius: 3px;
  padding: 1px;
}

.tab {
  padding: 1px 8px;
  font-size: 10px;
  color: var(--text-secondary);
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.2s;
}

.tab.active {
  background: rgba(0, 212, 255, 0.25);
  color: var(--primary-blue);
}

/* 数据条：固定高度 */
.stat-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  flex-shrink: 0;
  height: 56px;
}

.stat-block {
  background: rgba(0, 102, 255, 0.06);
  border: 1px solid rgba(0, 212, 255, 0.12);
  border-radius: 4px;
  padding: 5px 8px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.stat-label {
  display: block;
  font-size: 10px;
  color: var(--text-secondary);
  margin-bottom: 4px;
}

.stat-items {
  display: flex;
  gap: 10px;
  align-items: baseline;
}

.mini-item {
  display: inline-flex;
  align-items: baseline;
  gap: 3px;
}

.mini-name {
  font-size: 10px;
  color: var(--text-secondary);
}

.mini-value {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1;
}

.mini-value.good { color: var(--accent-green); }
.mini-value.warn { color: var(--accent-red); }

.mini-unit {
  font-size: 9px;
  color: var(--text-secondary);
}

/* 产线产出：固定高度 */
.output-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex-shrink: 0;
  height: 160px;
}

/* 节拍达成率：弹性填满剩余 */
.beat-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1 1 0;
  min-height: 0;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.section-title {
  font-size: 11px;
  color: var(--primary-blue);
  font-weight: 600;
}

.sort-tip {
  font-size: 9px;
  color: var(--text-secondary);
  opacity: 0.7;
}
.output-chart {
  flex: 1;
  min-height: 0;
  background: rgba(0, 50, 120, 0.08);
  border-radius: 3px;
  padding: 2px;
}

/* 节拍表格：可拖动滚动 */
.beat-table-wrap {
  flex: 1;
  display: flex;
  gap: 4px;
  min-height: 0;
  position: relative;
}

.beat-table {
  flex: 1;
  font-size: 10px;
  overflow-y: auto;
  overflow-x: hidden;
  min-height: 0;
  cursor: grab;
  user-select: none;
  scroll-behavior: smooth;
  padding-right: 4px;
}

.beat-table.dragging {
  cursor: grabbing;
  scroll-behavior: auto;
}

.beat-table::-webkit-scrollbar {
  width: 4px;
}

.beat-table::-webkit-scrollbar-track {
  background: rgba(0, 212, 255, 0.05);
  border-radius: 2px;
}

.beat-table::-webkit-scrollbar-thumb {
  background: rgba(0, 212, 255, 0.4);
  border-radius: 2px;
  transition: background 0.2s;
}

.beat-table::-webkit-scrollbar-thumb:hover {
  background: rgba(0, 212, 255, 0.7);
}

.beat-scroll-indicator {
  width: 3px;
  background: rgba(0, 212, 255, 0.08);
  border-radius: 2px;
  position: relative;
  flex-shrink: 0;
}

.beat-scroll-thumb {
  position: absolute;
  left: 0;
  right: 0;
  height: 30%;
  background: linear-gradient(180deg, var(--primary-blue), var(--secondary-blue));
  border-radius: 2px;
  box-shadow: 0 0 4px rgba(0, 212, 255, 0.5);
  transition: top 0.1s;
  min-height: 20px;
}

.beat-header,
.beat-row {
  display: grid;
  grid-template-columns: 60px 1fr 70px 70px 40px;
  align-items: center;
  padding: 4px 0;
  border-bottom: 1px solid rgba(0, 212, 255, 0.06);
}

.beat-header {
  color: var(--text-secondary);
  font-size: 10px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
  position: sticky;
  top: 0;
  background: var(--panel-bg);
}

.col-line    { color: var(--text-primary); font-weight: 500; }
.col-station { color: var(--text-secondary); }
.col-model   { color: var(--text-secondary); }
.col-rate    { text-align: center; font-weight: 600; }
.col-count   { text-align: right; color: var(--text-primary); }

.col-rate.good { color: var(--accent-green); }
.col-rate.warn { color: var(--accent-red); }

.beat-row:hover {
  background: rgba(0, 212, 255, 0.05);
}
</style>
