<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { callUE, registerUEInterfaceFunction, UE_EVENTS } from '../utils/ue-bridge'

/* ========== 类型 ========== */
type WsStatus = 'running' | 'pending' | 'fault' | 'finished'

interface Workstation {
  key: string
  name: string                         // 工位名称
  lineName: string                     // 所属产线
  snPrefix: string                     // 当前加工 SN 标识
  beat: number                         // 节拍（秒/件）
  status: WsStatus
  statusText: string
}

interface StationProcess {
  stationKey: string                   // 关联工位 key
  stationName: string                  // 工位显示名
  processName: string                  // 工序名称
  startTime: string
  endTime: string
  durationMin: number                  // 工时（分钟）
  operator: string
  batch: string
  carrier: string
  status: 'done' | 'current' | 'pending'
}

interface SnapshotKpi {
  label: string
  value: string
  unit: string
  trend?: string                       // 变化范围
  color: 'blue' | 'red' | 'yellow' | 'green'
}

interface SnapshotPerson {
  name: string
  role: string
  enterAt: string
  carrier: string
}

interface WorkOrderSnapshot {
  orderId: string
  productName: string
  productType: string
  sn: string
  batch: string
  carrier: string
  stationName: string
  stationId: string
}

interface VideoTwin {
  stationId: string
  stationName: string
  thumb: string                        // 占位图
}

/* ========== 顶部 4 个 KPI 概览（与产线监测一致） ========== */
const kpiStrip = ref<SnapshotKpi[]>([
  { label: '在产工位数',    value: '4',  unit: '座',  color: 'blue'   },
  { label: '一次装配成功率', value: '83.3', unit: '%',  trend: '16.7%', color: 'green'  },
  { label: '顺平均作业耗时', value: '22', unit: '分钟', color: 'yellow' },
  { label: '偏差标准差操作', value: '9',  unit: '%',  color: 'red'    }
])

/* ========== 左侧：工位列表（41 个工位，按产线过滤） ========== */
const workstations = ref<Workstation[]>([
  { key: 'ws01', name: '功能阀装配工作站1', lineName: '功能阀装配单元', snPrefix: 'SN-DEMO-001', beat: 0.84, status: 'finished', statusText: '完工' },
  { key: 'ws02', name: '功能阀装配工作站2', lineName: '功能阀装配单元', snPrefix: 'SN-DEMO-005', beat: 15.8, status: 'finished', statusText: '完工' },
  { key: 'ws03', name: '功能阀装配工作站3', lineName: '功能阀装配单元', snPrefix: 'SN-20260720-0003', beat: 25.0, status: 'finished', statusText: '完工' },
  { key: 'ws04', name: '功能阀装配工作站4', lineName: '功能阀装配单元', snPrefix: 'SN-20260720-0012', beat: 0.50, status: 'finished', statusText: '完工' },
  { key: 'ws05', name: '壳体装配准备工作站',  lineName: '壳体组件装调',  snPrefix: 'SN-20260720-0017', beat: 26.6, status: 'finished', statusText: '完工' },
  { key: 'ws06', name: '壳体装配工作站1',  lineName: '壳体组件装调',  snPrefix: 'SN-20260720-0021', beat: 0.66, status: 'finished', statusText: '完工' },
  { key: 'ws07', name: '壳体装配工作站2',  lineName: '壳体组件装调',  snPrefix: 'SN-20260720-0025', beat: 19.4, status: 'finished', statusText: '完工' },
  { key: 'ws08', name: '油箱安装工作站',    lineName: '壳体组件装调',  snPrefix: 'SN-20260720-0029', beat: 25.0, status: 'finished', statusText: '完工' },
  { key: 'ws09', name: '冷冻装配工作站1',  lineName: '门筒分离组件',  snPrefix: 'SN-20260720-0033', beat: 0.66, status: 'finished', statusText: '完工' },
  { key: 'ws10', name: '冷冻装配工作站2',  lineName: '门筒分离组件',  snPrefix: 'SN-20260720-0037', beat: 18.8, status: 'fault',    statusText: '故障' },
  { key: 'ws11', name: '壳体总装工作站',    lineName: '门筒分离组件',  snPrefix: 'SN-20260720-0041', beat: 23.4, status: 'finished', statusText: '完工' },
  { key: 'ws12', name: '壳体整理检查工作站', lineName: '门筒分离组件',  snPrefix: 'SN-20260720-0045', beat: 0.66, status: 'finished', statusText: '完工' }
])

/* ========== 产线筛选下拉 ========== */
const lineFilter = ref('all')
const lineOptions = ['全部产线', '功能阀装配单元', '壳体组件装调', '门筒分离组件', '作动筒装调', '冷冻装配单元']
const filteredWorkstations = computed(() => {
  if (lineFilter.value === 'all') return workstations.value
  const target = lineOptions[Number(lineFilter.value)]
  return workstations.value.filter(w => w.lineName === target)
})

/* ========== 顶部搜索：按 SN / 工序 / 人员 / 产线 ========== */
const wsSearch = ref('')
watch(wsSearch, (val) => {
  if (val.trim()) {
    callUE('onWorkstationSearch', { keyword: val.trim(), matchCount: filteredWorkstations.value.length })
  }
})
const clearWsSearch = () => { wsSearch.value = '' }

const selectWorkstation = (ws: Workstation) => {
  selectedWsKey.value = ws.key
  callUE('onWorkstationFocus', {
    stationKey:  ws.key,
    stationName: ws.name,
    lineName:    ws.lineName,
    status:      ws.status
  })
}

/* ========== 厂房全景：工位空间定位（mock 6 个工位锚点）============ */
const sceneAnchors = [
  { key: 'a1', x: 22, y: 18, label: '生产准备单元' },
  { key: 'a2', x: 47, y: 14, label: '温湿度监测单元' },
  { key: 'a3', x: 50, y: 26, label: '物料缓存区'    },
  { key: 'a4', x: 56, y: 38, label: '清洗间'        },
  { key: 'a5', x: 62, y: 18, label: '质检区'        },
  { key: 'a6', x: 70, y: 30, label: '仓储货架A'     },
  { key: 'a7', x: 83, y: 30, label: '仓储货架B'     },
  { key: 'a8', x: 30, y: 50, label: '功能阀组件产线' },
  { key: 'a9', x: 40, y: 50, label: '壳体组件装调产线' },
  { key: 'a10', x: 50, y: 50, label: '门筒分离组件装调产线' },
  { key: 'a11', x: 60, y: 50, label: '作动器装调产线' },
  { key: 'a12', x: 70, y: 50, label: '作动筒装调产线' }
]
const selectedWsKey = ref<string>('ws01')

/* ========== 右侧：实时快照数据 ========== */
const snapshotKpis = ref<SnapshotKpi[]>([
  { label: '工位节拍', value: '573.8', unit: '秒',  trend: '453.3~586.5秒', color: 'blue'   },
  { label: '扭矩',     value: '24.8',  unit: '牛·米', trend: '16~22N·m',     color: 'red'    },
  { label: '压力',     value: '0.62',  unit: 'MPa',  trend: '0.55~0.7MPa',   color: 'yellow' }
])

const currentSnapshot = ref<WorkOrderSnapshot>({
  orderId:    'ORD-001 / W0260720-001',
  productName: '功能阀组件',
  productType: 'FV-A01',
  sn:         'SN-DEMO-001',
  batch:      'BATCH-01-01',
  carrier:    'CARRIER-001',
  stationName: '功能阀装配工作站1',
  stationId:  'ST-0101'
})

const peopleList = ref<SnapshotPerson[]>([
  { name: '演示员工群', role: '操作员', enterAt: '17:12:05', carrier: 'CARRIER-001' }
])

const videoTwins = ref<VideoTwin[]>([
  { stationId: 'ST-0303', stationName: '壳体装配工作站1', thumb: '' },
  { stationId: 'ST-0302', stationName: '总成工位1',       thumb: '' },
  { stationId: 'ST-0401', stationName: '总装工位2',       thumb: '' },
  { stationId: 'ST-0402', stationName: '冷冻装配工作站1', thumb: '' }
])

/* ========== 底部：产品工序履历（按当前选中工位过滤） ========== */
const processHistory = ref<StationProcess[]>([
  { stationKey: 'ws01', stationName: '功能阀装配工作站1', processName: '功能阀装配工位工序', startTime: '07-29 01:00', endTime: '07-29 02:30', durationMin: 90, operator: '演示员工群1', batch: '批次-20260720-001', carrier: '一次性托盘-WX-001', status: 'done' },
  { stationKey: 'ws02', stationName: '功能阀装配工作站2', processName: '功能阀装配工位工序', startTime: '07-29 02:30', endTime: '07-29 03:30', durationMin: 60, operator: '演示员工群2', batch: '批次-20260720-001', carrier: '一次性托盘-WX-001', status: 'done' },
  { stationKey: 'ws03', stationName: '功能阀装配工作站3', processName: '功能阀装配工位工序', startTime: '07-29 04:00', endTime: '07-29 05:30', durationMin: 90, operator: '演示员工群1', batch: '批次-20260720-001', carrier: '一次性托盘-WX-001', status: 'done' }
])

const currentProcess = computed<StationProcess | null>(() => {
  const key = selectedWsKey.value
  return processHistory.value.find(p => p.stationKey === key) || processHistory.value[0] || null
})

/* ========== 工具：工位状态 ========== */
const wsStatusText = (s: WsStatus) => {
  const map: Record<WsStatus, string> = { running: '执行中', pending: '待派', fault: '故障', finished: '完工' }
  return map[s]
}
const wsStatusClass = (s: WsStatus) => `ws-${s}`

const wsBtnClass = (s: WsStatus) => {
  const map: Record<WsStatus, string> = { running: 'on', pending: 'hold', fault: 'fault', finished: 'off' }
  return `wsbtn-${map[s]}`
}

/* ========== 视图切换：厂房全景 / 顶视图 / 列表 ========== */
type ViewMode = 'global' | 'top' | 'list'
const viewMode = ref<ViewMode>('global')
const handleViewMode = (m: ViewMode) => {
  viewMode.value = m
  callUE(UE_EVENTS.PANEL_SWITCH, { panel: 'workstation', viewMode: m, source: 'scene-toolbar' })
}

/* ========== UE 接口：实时更新（mock 实现）============ */
const updateWorkstationMonitor = (data: any) => {
  const payload = typeof data === 'string' ? JSON.parse(data) : (data || {})
  if (Array.isArray(payload.kpis) && payload.kpis.length) {
    kpiStrip.value = payload.kpis.map((k: any) => ({
      label: k.label || '',
      value: String(k.value ?? ''),
      unit:  k.unit || '',
      trend: k.trend,
      color: ['blue','red','yellow','green'].includes(k.color) ? k.color : 'blue'
    }))
  }
  if (Array.isArray(payload.workstations)) {
    workstations.value = payload.workstations
  }
  if (payload.snapshot) {
    currentSnapshot.value = { ...currentSnapshot.value, ...payload.snapshot }
  }
  console.log('[WorkstationMonitor] 已更新', payload)
}
registerUEInterfaceFunction('updateWorkstationMonitor', updateWorkstationMonitor)
registerUEInterfaceFunction('refreshWorkstationMonitor', updateWorkstationMonitor)

onMounted(() => {
  callUE(UE_EVENTS.PANEL_SWITCH, { panel: 'workstation', source: 'mount' })
})
</script>

<template>
  <div class="ws-monitor">
    <!-- 顶部 4 卡 KPI（与产线监测一致） -->
    <div class="ws-kpis">
      <div class="ws-kpi" v-for="(k, i) in kpiStrip" :key="i" :class="`kpi-${k.color}`">
        <div class="ws-kpi-label">{{ k.label }}</div>
        <div class="ws-kpi-value">
          <span class="num">{{ k.value }}</span>
          <span class="unit">{{ k.unit }}</span>
          <span v-if="k.trend" class="trend">↑</span>
        </div>
        <div v-if="k.trend" class="ws-kpi-trend">{{ k.trend }}</div>
      </div>
    </div>

    <!-- 主体三列 -->
    <div class="ws-body">
      <!-- 左列：工位列表 -->
      <div class="panel ws-list-panel">
        <div class="panel-header">
          <span class="panel-tag-blue">工位列表</span>
          <span class="panel-meta">共 {{ filteredWorkstations.length }} 个工位</span>
        </div>
        <div class="ws-list-toolbar">
          <div class="ws-search">
            <span class="ws-search-icon">⌕</span>
            <input v-model="wsSearch" class="ws-search-input" placeholder="搜索工位 / 工序 / 人员 / 产线" spellcheck="false" />
            <button v-if="wsSearch" class="ws-search-clear" @click="clearWsSearch" title="清空">×</button>
          </div>
          <div class="ws-line-filter">
            <select v-model="lineFilter">
              <option v-for="(o, idx) in lineOptions" :key="idx" :value="idx === 0 ? 'all' : String(idx)">
                {{ o }}
              </option>
            </select>
          </div>
        </div>
        <div class="ws-list">
          <div
            v-for="ws in filteredWorkstations"
            :key="ws.key"
            class="ws-item"
            :class="[wsStatusClass(ws.status), { active: selectedWsKey === ws.key }]"
            @click="selectWorkstation(ws)"
          >
            <div class="ws-dot" :class="wsStatusClass(ws.status)"></div>
            <div class="ws-info">
              <div class="ws-name">{{ ws.name }}</div>
              <div class="ws-sn"><i>SN</i>{{ ws.snPrefix }}</div>
            </div>
            <div class="ws-meta">
              <div class="ws-beat"><i>节拍</i>{{ ws.beat.toFixed(2) }} <em>s</em></div>
              <button class="ws-state" :class="wsBtnClass(ws.status)">{{ wsStatusText(ws.status) }}</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 中列：厂房全景 -->
      <div class="panel ws-scene-panel">
        <div class="panel-header">
          <span class="panel-tag-blue">厂房全景</span>
          <span class="panel-title">工位空间定位</span>
          <span class="ws-selected-tag">
            <i class="dot"></i>
            当前已选：<b>{{ currentSnapshot.stationName }}</b>
            <em v-if="currentProcess" class="ws-sel-proc">· {{ currentProcess.processName }}</em>
          </span>
          <div class="ws-scene-toolbar">
            <button :class="{ on: viewMode === 'global' }" @click="handleViewMode('global')" title="全局视角">
              <span class="tb-ico">▦</span> 全局
            </button>
            <button :class="{ on: viewMode === 'top' }" @click="handleViewMode('top')" title="顶视图">
              <span class="tb-ico">◳</span> 顶视
            </button>
            <button class="ws-home" @click="handleViewMode('list')" title="返回列表">
              <span class="tb-ico">⌂</span>
            </button>
          </div>
        </div>
        <div class="ws-scene">
          <!-- 透明背景 + 占位 SVG 厂房轮廓（UE 3D 场景会叠在前面） -->
          <svg class="scene-floor" viewBox="0 0 100 60" preserveAspectRatio="none">
            <!-- 厂房外墙 -->
            <rect x="4" y="6" width="92" height="48" fill="none" stroke="rgba(0,212,255,0.35)" stroke-width="0.3" stroke-dasharray="0.6 0.4" />
            <!-- 顶部装料区 -->
            <rect x="18" y="9" width="14" height="7" fill="rgba(0,212,255,0.06)" stroke="rgba(0,212,255,0.25)" stroke-width="0.15" />
            <rect x="35" y="9" width="14" height="7" fill="rgba(0,212,255,0.06)" stroke="rgba(0,212,255,0.25)" stroke-width="0.15" />
            <rect x="52" y="9" width="14" height="7" fill="rgba(0,212,255,0.06)" stroke="rgba(0,212,255,0.25)" stroke-width="0.15" />
            <rect x="69" y="9" width="14" height="7" fill="rgba(0,212,255,0.06)" stroke="rgba(0,212,255,0.25)" stroke-width="0.15" />
            <!-- 中央 5 条产线 -->
            <rect x="20" y="30" width="12" height="22" fill="rgba(0,212,255,0.04)" stroke="rgba(0,212,255,0.4)"  stroke-width="0.15" />
            <rect x="33" y="30" width="12" height="22" fill="rgba(0,212,255,0.04)" stroke="rgba(0,212,255,0.4)"  stroke-width="0.15" />
            <rect x="46" y="30" width="12" height="22" fill="rgba(0,212,255,0.04)" stroke="rgba(0,212,255,0.4)"  stroke-width="0.15" />
            <rect x="59" y="30" width="12" height="22" fill="rgba(0,212,255,0.04)" stroke="rgba(0,212,255,0.4)"  stroke-width="0.15" />
            <rect x="72" y="30" width="12" height="22" fill="rgba(0,212,255,0.04)" stroke="rgba(0,212,255,0.4)"  stroke-width="0.15" />
            <!-- 左右仓储 -->
            <rect x="6"  y="14" width="11" height="34" fill="rgba(0,255,136,0.05)" stroke="rgba(0,255,136,0.35)" stroke-width="0.15" />
            <rect x="83" y="14" width="11" height="34" fill="rgba(0,255,136,0.05)" stroke="rgba(0,255,136,0.35)" stroke-width="0.15" />
            <!-- AGV 通道 -->
            <path d="M 17 52 L 50 55 L 88 52" fill="none" stroke="rgba(255,170,0,0.35)" stroke-width="0.4" stroke-dasharray="0.8 0.4" />
          </svg>

          <!-- 工位锚点（带图标 + 标签） -->
          <div
            v-for="a in sceneAnchors"
            :key="a.key"
            class="scene-anchor"
            :class="{ active: a.key === 'a10' }"
            :style="{ left: a.x + '%', top: a.y + '%' }"
          >
            <span class="anchor-icon">
              <i v-if="a.key === 'a10'" class="warning">⚠</i>
              <i v-else>▣</i>
            </span>
            <span class="anchor-label">{{ a.label }}</span>
          </div>
        </div>

        <!-- 底部工序履历（占位） -->
        <div class="ws-history">
          <div class="ws-history-head">
            <span class="panel-tag-blue">产品工序履历</span>
            <span class="panel-meta">SN-DEMO-001 → PQ282607-001 → W0260720-001 → ST-...</span>
            <span class="ws-history-tag">完工</span>
          </div>
          <div class="ws-history-track">
            <div
              v-for="(p, idx) in processHistory"
              :key="idx"
              class="hist-card"
              :class="{ current: p.stationKey === selectedWsKey }"
            >
              <div class="hist-no">{{ String(idx + 1).padStart(2, '0') }}</div>
              <div class="hist-body">
                <div class="hist-stn">{{ p.stationName }}</div>
                <div class="hist-sub">{{ p.processName }}</div>
                <div class="hist-time">{{ p.startTime }} → {{ p.endTime }}</div>
                <div class="hist-meta">
                  <span><i>人员</i>{{ p.operator }}</span>
                  <span><i>批次</i>{{ p.batch }}</span>
                </div>
                <div class="hist-meta">
                  <span><i>托盘</i>{{ p.carrier }}</span>
                  <span><i>工时</i>{{ p.durationMin }} 分钟</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 右列：实时快照 -->
      <div class="ws-right-col">
        <div class="panel ws-snapshot-panel">
          <div class="panel-header">
            <span class="panel-tag-blue">当前工位实时快照</span>
            <button class="snap-person">人员管理</button>
            <button class="snap-fault">故障</button>
          </div>
          <div class="snap-head">
            <div class="snap-line">
              <span class="snap-line-name">功能阀装配工作站1</span>
              <span class="snap-meta">当前 | 校准节拍</span>
            </div>
            <div class="snap-big">
              <span class="num">475</span>
              <span class="unit">/518秒</span>
            </div>
            <div class="snap-sub">功能阀装配工作站1工序</div>
          </div>
          <div class="snap-block">
            <div class="snap-block-title">关键工艺参数</div>
            <div class="snap-block-sub">数值偏位波动预警提示</div>
            <div class="snap-kpis">
              <div class="snap-kpi" v-for="(k, i) in snapshotKpis" :key="i" :class="`sk-${k.color}`">
                <div class="sk-label">{{ k.label }}</div>
                <div class="sk-row">
                  <span class="sk-num">{{ k.value }}</span>
                  <span class="sk-unit">{{ k.unit }}</span>
                </div>
                <div v-if="k.trend" class="sk-trend">{{ k.trend }}</div>
              </div>
            </div>
          </div>
          <div class="snap-block">
            <div class="snap-block-title">
              <span>工位当前在制品</span>
              <span class="snap-block-acts">
                <button class="snap-act">完工</button>
                <button class="snap-act">追溯此产品</button>
              </span>
            </div>
            <div class="snap-product">
              <div class="sp-sn">SN-DEMO-001</div>
              <div class="sp-name">产品名 <i>功能阀组件 · FV-A01</i></div>
              <div class="sp-grid">
                <div><span>订单 / 工单</span><b>{{ currentSnapshot.orderId }}</b></div>
                <div><span>批次号</span><b>{{ currentSnapshot.batch }}</b></div>
                <div><span>托盘号</span><b>{{ currentSnapshot.carrier }}</b></div>
                <div><span>当前位置</span><b>{{ currentSnapshot.stationName }} <i>· {{ currentSnapshot.stationId }}</i></b></div>
              </div>
            </div>
          </div>
          <div class="snap-block">
            <div class="snap-block-title">
              <span>人员与设备</span>
              <span class="snap-block-meta">1人 / 2台</span>
            </div>
            <div class="snap-persons">
              <div v-for="(p, i) in peopleList" :key="i" class="snap-person-item">
                <div class="spi-idx">1</div>
                <div class="spi-body">
                  <div class="spi-name">{{ p.name }}</div>
                  <div class="spi-meta">
                    <span><i>角色</i>{{ p.role }}</span>
                    <span><i>入站</i>{{ p.enterAt }}</span>
                    <span><i>托盘</i>{{ p.carrier }}</span>
                  </div>
                </div>
                <button class="spi-act">查看</button>
              </div>
            </div>
            <div class="snap-eq-row">
              <span><i class="dot"></i> 一次性托盘 WX-001</span>
              <span><i class="dot"></i> 扫码枪 001</span>
            </div>
          </div>
        </div>

        <div class="panel ws-video-panel">
          <div class="panel-header">
            <span class="panel-tag-blue">视频孪生</span>
            <span class="panel-meta">四路实时轮询 · 15s</span>
            <span class="snap-block-meta" style="margin-left:auto;">全部视频</span>
          </div>
          <div class="video-grid">
            <div v-for="(v, i) in videoTwins" :key="i" class="video-cell">
              <div class="video-thumb">
                <span class="video-tag">实时</span>
                <span class="video-no">{{ String(i + 1).padStart(2, '0') }}</span>
                <div class="video-empty">实时视频流</div>
              </div>
              <div class="video-meta">
                <span class="vm-id">{{ v.stationId }}</span>
                <span class="vm-name">{{ v.stationName }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ws-monitor {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 0 6px;
  min-height: 0;
  background: transparent;
}

/* ================== 顶部 4 卡 KPI ================== */
.ws-kpis {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  flex-shrink: 0;
  padding: 0;
}
.ws-kpi {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  background: linear-gradient(180deg, rgba(0, 30, 60, 0.85) 0%, rgba(0, 20, 45, 0.65) 100%);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 4px;
  min-height: 64px;
  box-shadow: inset 0 1px 0 rgba(0, 212, 255, 0.08);
}
.ws-kpi::before, .ws-kpi::after {
  content: ''; position: absolute; width: 8px; height: 8px;
  border: 1.5px solid var(--primary-blue); pointer-events: none;
}
.ws-kpi::before { top: -1.5px; left: -1.5px; border-right: none; border-bottom: none; }
.ws-kpi::after  { bottom: -1.5px; right: -1.5px; border-left: none; border-top: none; }

.ws-kpi-label { font-size: 11px; color: var(--text-secondary); white-space: nowrap; opacity: 0.85; }
.ws-kpi-value { display: inline-flex; align-items: baseline; gap: 4px; }
.ws-kpi-value .num { font-size: 28px; font-weight: 700; color: var(--text-primary); font-family: 'Consolas', monospace; line-height: 1; }
.ws-kpi-value .unit { font-size: 12px; color: var(--text-secondary); }
.ws-kpi-value .trend { font-size: 12px; margin-left: 4px; }
.ws-kpi-trend { font-size: 10px; color: var(--text-secondary); opacity: 0.7; margin-left: auto; }

.kpi-blue   .ws-kpi-value .num { color: var(--primary-blue);   text-shadow: 0 0 6px rgba(0, 212, 255, 0.4); }
.kpi-green  .ws-kpi-value .num { color: var(--accent-green);   text-shadow: 0 0 6px rgba(0, 255, 136, 0.4); }
.kpi-yellow .ws-kpi-value .num { color: var(--accent-yellow);  text-shadow: 0 0 6px rgba(255, 170, 0, 0.4); }
.kpi-red    .ws-kpi-value .num { color: var(--accent-red);     text-shadow: 0 0 6px rgba(255, 68, 68, 0.4); }
.kpi-green  .ws-kpi-value .trend { color: var(--accent-green); }
.kpi-yellow .ws-kpi-value .trend { color: var(--accent-yellow); }
.kpi-red    .ws-kpi-value .trend { color: var(--accent-red); }

/* ================== 主体三列 ================== */
.ws-body {
  flex: 1;
  display: grid;
  grid-template-columns: 280px 1fr 320px;
  gap: 8px;
  min-height: 0;
}

/* =============== 左列：工位列表 =============== */
.ws-list-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.ws-list-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  background: rgba(0, 30, 60, 0.3);
  border-bottom: 1px solid rgba(0, 212, 255, 0.08);
  flex-shrink: 0;
}
.ws-search {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  background: rgba(0, 30, 60, 0.5);
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-radius: 4px;
  padding: 0 6px;
  height: 24px;
}
.ws-search:focus-within { border-color: var(--primary-blue); }
.ws-search-icon { font-size: 11px; color: var(--text-secondary); margin-right: 4px; opacity: 0.7; }
.ws-search-input {
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  color: var(--text-primary);
  font-size: 11px;
  font-family: inherit;
}
.ws-search-input::placeholder { color: rgba(160, 196, 232, 0.5); }
.ws-search-clear {
  background: transparent; border: none; color: var(--text-secondary);
  font-size: 14px; line-height: 1; cursor: pointer; padding: 0 4px; opacity: 0.7;
}
.ws-search-clear:hover { color: var(--accent-red); }

.ws-line-filter select {
  background: rgba(0, 30, 60, 0.5);
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-radius: 4px;
  color: var(--text-primary);
  font-size: 11px;
  padding: 4px 6px;
  height: 24px;
  font-family: inherit;
  outline: none;
  cursor: pointer;
}
.ws-line-filter select:focus { border-color: var(--primary-blue); }

.ws-list {
  flex: 1;
  overflow-y: auto;
  padding: 6px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 0;
}
.ws-list::-webkit-scrollbar { width: 4px; }
.ws-list::-webkit-scrollbar-track { background: rgba(0, 212, 255, 0.05); }
.ws-list::-webkit-scrollbar-thumb { background: rgba(0, 212, 255, 0.4); border-radius: 2px; }

.ws-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px 6px 10px;
  background: rgba(0, 30, 60, 0.35);
  border: 1px solid rgba(0, 212, 255, 0.15);
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s;
  position: relative;
}
.ws-item::before { content: ''; position: absolute; left: 0; top: 6px; bottom: 6px; width: 3px; background: var(--text-secondary); border-radius: 0 2px 2px 0; opacity: 0.5; }
.ws-item:hover { background: rgba(0, 212, 255, 0.08); border-color: rgba(0, 212, 255, 0.4); transform: translateX(2px); }
.ws-item.active { background: linear-gradient(90deg, rgba(0, 80, 140, 0.45), rgba(0, 30, 60, 0.3)); border-color: var(--primary-blue); }
.ws-item.active::before { background: var(--primary-blue); opacity: 1; }

.ws-dot {
  width: 8px; height: 8px; border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 0 4px currentColor;
}
.ws-dot.ws-running  { background: var(--primary-blue);  color: var(--primary-blue); }
.ws-dot.ws-finished { background: var(--accent-green);  color: var(--accent-green); }
.ws-dot.ws-fault    { background: var(--accent-red);    color: var(--accent-red); animation: pulse 1.5s ease-in-out infinite; }
.ws-dot.ws-pending  { background: var(--accent-yellow); color: var(--accent-yellow); }
@keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }

.ws-info { flex: 1; min-width: 0; }
.ws-name { font-size: 11px; color: var(--text-primary); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ws-sn { font-size: 9px; color: var(--text-secondary); font-family: 'Consolas', monospace; opacity: 0.7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ws-sn i { font-style: normal; opacity: 0.6; margin-right: 2px; }

.ws-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; flex-shrink: 0; }
.ws-beat { font-size: 10px; color: var(--text-secondary); font-family: 'Consolas', monospace; }
.ws-beat i { font-style: normal; opacity: 0.6; margin-right: 3px; }
.ws-beat em { font-style: normal; opacity: 0.7; margin-left: 1px; font-size: 9px; }
.ws-state {
  font-size: 9px;
  padding: 1px 6px;
  border-radius: 8px;
  border: 1px solid;
  background: transparent;
  cursor: default;
  font-family: inherit;
}
.wsbtn-on    { color: var(--accent-green);  border-color: rgba(0, 255, 136, 0.4);  background: rgba(0, 255, 136, 0.1); }
.wsbtn-off   { color: var(--text-secondary); border-color: rgba(160, 196, 232, 0.3); background: rgba(160, 196, 232, 0.08); }
.wsbtn-hold  { color: var(--accent-yellow); border-color: rgba(255, 170, 0, 0.4);   background: rgba(255, 170, 0, 0.1); }
.wsbtn-fault { color: var(--accent-red);    border-color: rgba(255, 68, 68, 0.5);   background: rgba(255, 68, 68, 0.12); }

/* =============== 中列：厂房全景 =============== */
.ws-scene-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.ws-selected-tag {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-right: 8px;
}
.ws-selected-tag b { color: var(--primary-blue); font-weight: 600; }
.ws-selected-tag .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--primary-blue); box-shadow: 0 0 4px var(--primary-blue); animation: pulse 1.5s ease-in-out infinite; }
.ws-sel-proc { font-style: normal; color: var(--text-secondary); opacity: 0.85; font-size: 10px; margin-left: 2px; }

.ws-scene-toolbar {
  display: inline-flex;
  gap: 4px;
  margin-left: 6px;
}
.ws-scene-toolbar button {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  background: rgba(0, 30, 60, 0.4);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 3px;
  color: var(--text-secondary);
  font-size: 10px;
  font-family: inherit;
  cursor: pointer;
  transition: all 0.2s;
}
.ws-scene-toolbar button:hover { color: var(--primary-blue); border-color: var(--primary-blue); }
.ws-scene-toolbar button.on { background: rgba(0, 212, 255, 0.2); color: var(--primary-blue); border-color: var(--primary-blue); }
.ws-scene-toolbar .tb-ico { font-size: 11px; }
.ws-scene-toolbar .ws-home { padding: 2px 6px; }

.ws-scene {
  flex: 1;
  position: relative;
  min-height: 0;
  background:
    radial-gradient(ellipse at center, rgba(0, 30, 60, 0.35) 0%, transparent 70%),
    linear-gradient(180deg, rgba(0, 15, 30, 0.6) 0%, rgba(0, 25, 50, 0.4) 100%);
  overflow: hidden;
}
.scene-floor {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  opacity: 0.9;
}

.scene-anchor {
  position: absolute;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  background: rgba(0, 20, 45, 0.7);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 3px;
  font-size: 10px;
  color: var(--text-primary);
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.2s;
  pointer-events: auto;
}
.scene-anchor:hover { border-color: var(--primary-blue); background: rgba(0, 40, 80, 0.85); transform: translate(-50%, -50%) scale(1.05); }
.scene-anchor.active { background: rgba(255, 68, 68, 0.25); border-color: var(--accent-red); box-shadow: 0 0 8px rgba(255, 68, 68, 0.5); }
.scene-anchor .anchor-icon { display: inline-flex; align-items: center; }
.scene-anchor .anchor-icon i.warning { color: var(--accent-red); font-size: 12px; }
.scene-anchor .anchor-label { font-weight: 500; }

/* 底部：产品工序履历（嵌入中列底部） */
.ws-history {
  flex-shrink: 0;
  border-top: 1px solid rgba(0, 212, 255, 0.15);
  background: rgba(0, 15, 30, 0.5);
  max-height: 180px;
  display: flex;
  flex-direction: column;
}
.ws-history-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  font-size: 11px;
  flex-shrink: 0;
}
.ws-history-head .panel-meta { color: var(--text-secondary); opacity: 0.75; }
.ws-history-tag {
  margin-left: auto;
  font-size: 10px;
  padding: 1px 8px;
  border-radius: 8px;
  background: rgba(0, 255, 136, 0.15);
  color: var(--accent-green);
  border: 1px solid rgba(0, 255, 136, 0.4);
}
.ws-history-track {
  flex: 1;
  overflow-x: auto;
  overflow-y: hidden;
  display: flex;
  gap: 8px;
  padding: 4px 10px 10px;
}
.ws-history-track::-webkit-scrollbar { height: 4px; }
.ws-history-track::-webkit-scrollbar-track { background: rgba(0, 212, 255, 0.05); }
.ws-history-track::-webkit-scrollbar-thumb { background: rgba(0, 212, 255, 0.4); border-radius: 2px; }

.hist-card {
  flex-shrink: 0;
  width: 220px;
  display: flex;
  gap: 6px;
  padding: 6px 8px;
  background: rgba(0, 30, 60, 0.45);
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-radius: 4px;
  position: relative;
}
.hist-card.current { border-color: var(--primary-blue); background: linear-gradient(135deg, rgba(0, 80, 140, 0.4), rgba(0, 30, 60, 0.3)); }
.hist-no {
  flex-shrink: 0;
  width: 20px; height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--primary-blue);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  border-radius: 50%;
  font-family: 'Consolas', monospace;
}
.hist-body { flex: 1; min-width: 0; }
.hist-stn { font-size: 11px; font-weight: 600; color: var(--text-primary); margin-bottom: 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hist-sub { font-size: 10px; color: var(--text-secondary); opacity: 0.8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hist-time { font-size: 10px; color: var(--text-secondary); font-family: 'Consolas', monospace; margin: 2px 0; opacity: 0.85; }
.hist-meta { display: flex; gap: 6px; font-size: 9px; color: var(--text-secondary); }
.hist-meta i { font-style: normal; opacity: 0.6; margin-right: 2px; }
.hist-meta span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* =============== 右列：实时快照 + 视频孪生 =============== */
.ws-right-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}
.ws-snapshot-panel, .ws-video-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.ws-snapshot-panel { flex: 1.4 1 0; }
.ws-video-panel    { flex: 1 1 0; }

.snap-person, .snap-fault {
  font-size: 10px;
  padding: 2px 8px;
  border-radius: 3px;
  background: rgba(0, 30, 60, 0.5);
  border: 1px solid rgba(0, 212, 255, 0.3);
  color: var(--text-secondary);
  cursor: pointer;
  font-family: inherit;
  margin-left: 4px;
  transition: all 0.2s;
}
.snap-fault {
  background: rgba(255, 68, 68, 0.15);
  color: var(--accent-red);
  border-color: rgba(255, 68, 68, 0.4);
}
.snap-person:hover { color: var(--primary-blue); border-color: var(--primary-blue); }
.snap-fault:hover  { background: rgba(255, 68, 68, 0.25); }

.snap-head {
  padding: 8px 10px 6px;
  background: linear-gradient(135deg, rgba(0, 50, 100, 0.4), rgba(0, 30, 70, 0.2));
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
  flex-shrink: 0;
}
.snap-line { display: flex; align-items: baseline; gap: 6px; font-size: 10px; color: var(--text-secondary); }
.snap-line-name { color: var(--text-primary); font-weight: 600; font-size: 12px; }
.snap-meta { opacity: 0.7; }
.snap-big { display: flex; align-items: baseline; gap: 4px; margin: 2px 0; }
.snap-big .num { font-size: 24px; font-weight: 700; color: var(--primary-blue); font-family: 'Consolas', monospace; text-shadow: 0 0 8px rgba(0, 212, 255, 0.4); }
.snap-big .unit { font-size: 12px; color: var(--text-secondary); }
.snap-sub { font-size: 10px; color: var(--text-secondary); opacity: 0.75; }

.snap-block { padding: 6px 10px; border-bottom: 1px solid rgba(0, 212, 255, 0.08); }
.snap-block-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--text-primary);
  font-weight: 600;
  margin-bottom: 4px;
}
.snap-block-sub { font-size: 9px; color: var(--text-secondary); opacity: 0.65; margin-left: 6px; }
.snap-block-acts { margin-left: auto; display: inline-flex; gap: 4px; }
.snap-block-meta { font-size: 10px; color: var(--text-secondary); opacity: 0.7; }
.snap-act {
  font-size: 9px;
  padding: 1px 6px;
  background: rgba(0, 212, 255, 0.1);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 2px;
  color: var(--primary-blue);
  cursor: pointer;
  font-family: inherit;
}
.snap-act:hover { background: rgba(0, 212, 255, 0.25); }

.snap-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
.snap-kpi {
  padding: 4px 6px;
  background: rgba(0, 30, 60, 0.35);
  border: 1px solid rgba(0, 212, 255, 0.18);
  border-radius: 3px;
  text-align: center;
}
.sk-label { font-size: 9px; color: var(--text-secondary); opacity: 0.8; }
.sk-row { display: flex; align-items: baseline; justify-content: center; gap: 2px; }
.sk-num { font-size: 16px; font-weight: 700; font-family: 'Consolas', monospace; line-height: 1.2; }
.sk-unit { font-size: 9px; color: var(--text-secondary); }
.sk-trend { font-size: 9px; color: var(--text-secondary); opacity: 0.7; font-family: 'Consolas', monospace; }
.sk-blue   .sk-num { color: var(--primary-blue); }
.sk-red    .sk-num { color: var(--accent-red); }
.sk-yellow .sk-num { color: var(--accent-yellow); }
.sk-green  .sk-num { color: var(--accent-green); }

.snap-product { padding: 2px 0; }
.sp-sn { font-size: 13px; font-weight: 700; color: var(--primary-blue); font-family: 'Consolas', monospace; }
.sp-name { font-size: 11px; color: var(--text-primary); margin-bottom: 4px; }
.sp-name i { color: var(--text-secondary); font-style: normal; font-size: 10px; opacity: 0.85; }
.sp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 8px; }
.sp-grid > div { display: flex; flex-direction: column; gap: 1px; font-size: 10px; }
.sp-grid span { color: var(--text-secondary); opacity: 0.7; }
.sp-grid b { color: var(--text-primary); font-weight: 600; font-family: 'Consolas', monospace; font-size: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sp-grid b i { color: var(--text-secondary); font-style: normal; opacity: 0.8; }

.snap-persons { display: flex; flex-direction: column; gap: 4px; margin-bottom: 4px; }
.snap-person-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 6px;
  background: rgba(0, 30, 60, 0.35);
  border: 1px solid rgba(0, 212, 255, 0.15);
  border-radius: 3px;
}
.spi-idx {
  width: 18px; height: 18px;
  background: var(--primary-blue);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  display: inline-flex; align-items: center; justify-content: center;
  border-radius: 50%;
  font-family: 'Consolas', monospace;
  flex-shrink: 0;
}
.spi-body { flex: 1; min-width: 0; }
.spi-name { font-size: 11px; color: var(--text-primary); font-weight: 600; }
.spi-meta { display: flex; gap: 8px; font-size: 9px; color: var(--text-secondary); margin-top: 1px; }
.spi-meta i { font-style: normal; opacity: 0.6; margin-right: 2px; }
.spi-act {
  font-size: 9px;
  padding: 1px 6px;
  background: rgba(0, 212, 255, 0.1);
  border: 1px solid rgba(0, 212, 255, 0.3);
  color: var(--primary-blue);
  border-radius: 2px;
  cursor: pointer;
  font-family: inherit;
  flex-shrink: 0;
}
.spi-act:hover { background: rgba(0, 212, 255, 0.25); }

.snap-eq-row { display: flex; gap: 8px; font-size: 10px; color: var(--text-secondary); flex-wrap: wrap; }
.snap-eq-row span { display: inline-flex; align-items: center; gap: 4px; }
.snap-eq-row .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--accent-green); box-shadow: 0 0 4px var(--accent-green); }

/* 视频孪生 2x2 */
.video-grid {
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 6px;
  padding: 6px 10px 10px;
  min-height: 0;
}
.video-cell {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-height: 0;
}
.video-thumb {
  flex: 1;
  position: relative;
  background: linear-gradient(135deg, rgba(0, 30, 60, 0.6), rgba(0, 15, 30, 0.8));
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-radius: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  min-height: 0;
}
.video-tag {
  position: absolute;
  top: 3px; left: 3px;
  font-size: 9px;
  padding: 1px 5px;
  background: rgba(255, 68, 68, 0.85);
  color: #fff;
  border-radius: 2px;
}
.video-no {
  position: absolute;
  top: 3px; right: 3px;
  font-size: 9px;
  padding: 1px 5px;
  background: rgba(0, 0, 0, 0.5);
  color: var(--primary-blue);
  font-family: 'Consolas', monospace;
  border-radius: 2px;
}
.video-empty {
  font-size: 10px;
  color: var(--text-secondary);
  opacity: 0.6;
}
.video-meta {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 9px;
  padding: 0 2px;
}
.video-meta .vm-id { color: var(--text-secondary); font-family: 'Consolas', monospace; opacity: 0.7; }
.video-meta .vm-name { color: var(--text-primary); font-weight: 500; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
