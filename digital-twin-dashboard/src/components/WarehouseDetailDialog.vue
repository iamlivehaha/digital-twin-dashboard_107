<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type {
  MaterialCall,
  MaterialShortage,
  MaterialTraceNode,
  WarehouseDetailState,
  WarehouseInOutRecord
} from '../types/warehouse'

// 接收仓储二级界面的当前类型和 UE 快照中的明细数据。
const props = defineProps<{
  detail: WarehouseDetailState
  inOutRecords: WarehouseInOutRecord[]
  shortages: MaterialShortage[]
  materialCalls: MaterialCall[]
}>()
const emit = defineEmits<{ (event: 'close'): void }>()

// 管理出入库明细的日期、立库和物料筛选条件。
const inOutDirection = ref<'in' | 'out'>('in')
const inOutDate = ref('')
const warehouseFilter = ref('all')
const materialKeyword = ref('')

// 管理缺料记录筛选和物料呼叫详情的前后级切换。
const shortageFilter = ref<'all' | 'pending' | 'closed'>('all')
const shortageKeyword = ref('')
const selectedTaskCode = ref<string | null>(null)

// 在二级界面切换时恢复原型对应的默认状态。
watch(() => props.detail, detail => {
  if (detail.kind === 'inout') inOutDirection.value = detail.mode
  selectedTaskCode.value = detail.kind === 'shortages' ? detail.selectedTaskCode : null
}, { immediate: true })

// 汇总 UE 推送中可用于筛选的日期和立库范围。
const availableDates = computed(() => [...new Set(props.inOutRecords.map(item => item.occurTime.slice(0, 10)))].sort().reverse())
const availableWarehouses = computed(() => [...new Set(props.inOutRecords.map(item => item.warehouseCode))])

// 根据当前条件筛选出入库流水。
const filteredInOutRecords = computed(() => {
  const keyword = materialKeyword.value.trim().toLowerCase()
  return props.inOutRecords.filter(item => item.direction === inOutDirection.value
    && (!inOutDate.value || item.occurTime.startsWith(inOutDate.value))
    && (warehouseFilter.value === 'all' || item.warehouseCode === warehouseFilter.value)
    && (!keyword || `${item.materialCode} ${item.materialName}`.toLowerCase().includes(keyword)))
})

// 统计缺料预警各状态数量。
const shortageCounts = computed(() => ({
  total: props.shortages.length,
  pending: props.shortages.filter(item => item.shortageStatus === 'pending').length,
  delivering: props.shortages.filter(item => item.deliverStatus.includes('配送中')).length,
  closed: props.shortages.filter(item => item.shortageStatus === 'closed' || item.shortageStatus === 'responded').length
}))

// 根据状态和关键字筛选缺料记录。
const filteredShortages = computed(() => {
  const keyword = shortageKeyword.value.trim().toLowerCase()
  return props.shortages.filter(item => {
    const statusMatched = shortageFilter.value === 'all'
      || (shortageFilter.value === 'pending' && item.shortageStatus === 'pending')
      || (shortageFilter.value === 'closed' && item.shortageStatus !== 'pending')
    return statusMatched && (!keyword || `${item.targetStation} ${item.materialCode} ${item.materialName} ${item.deliverTaskCode}`.toLowerCase().includes(keyword))
  })
})

// 将所选配送任务关联到 UE 推送的物料呼叫详情。
const selectedCall = computed(() => props.materialCalls.find(item => item.deliverTaskCode === selectedTaskCode.value) || null)
const selectedShortage = computed(() => props.shortages.find(item => item.deliverTaskCode === selectedTaskCode.value) || null)

// 将仓储状态枚举转换为界面文案。
const agvStatusText = (status: 'executing' | 'idle' | 'charging' | 'fault') => ({ executing: '执行中', idle: '空闲', charging: '充电中', fault: '故障' }[status])
const shortageStatusText = (status: MaterialShortage['shortageStatus']) => ({ pending: '未解除', responded: '配送中', closed: '已解除' }[status])
const callStatusText = (status: MaterialCall['finishStatus']) => ({ onTime: '按时完成', overtime: '超时完成', processing: '处理中' }[status])
const binStatusText = (status: 'occupied' | 'empty') => status === 'occupied' ? '占用' : '空闲'

// 格式化 ISO 8601 时间并保留无记录状态。
const formatTime = (value: string | null) => value ? value.replace('T', ' ').replace(/([+-]\d{2}:\d{2}|Z)$/, '') : '—'

// 计算追溯节点是否存在完整业务记录。
const recordedNodeCount = (nodes: MaterialTraceNode[]) => nodes.filter(node => node.recordStatus === 'recorded').length

// 支持点击遮罩、关闭按钮和 Escape 关闭二级界面。
const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', handleKeydown))
onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <!-- 在当前仓储驾驶舱内承载所有二级界面。 -->
  <div class="warehouse-dialog-mask" data-testid="warehouse-detail-dialog" @click.self="emit('close')">
    <section class="warehouse-detail-dialog" role="dialog" aria-modal="true" aria-label="仓储物流二级详情">
      <!-- 展示二级界面标题、数据来源和关闭入口。 -->
      <header class="dialog-header">
        <div class="dialog-icon">▣</div>
        <div class="dialog-title">
          <small>WAREHOUSE LOGISTICS</small>
          <h2 v-if="detail.kind === 'agv'">AGV 任务详情</h2>
          <h2 v-else-if="detail.kind === 'inout'">日出入库明细</h2>
          <h2 v-else-if="detail.kind === 'shortages'">{{ selectedTaskCode ? '工位物料呼叫详情' : '缺料预警全部记录' }}</h2>
          <h2 v-else-if="detail.kind === 'trace'">物料追溯详情</h2>
          <h2 v-else>料盒详情</h2>
        </div>
        <span class="data-tag">数据来自 updateWarehouseMonitor</span>
        <button class="dialog-close" data-testid="warehouse-detail-close" title="关闭" @click="emit('close')">×</button>
      </header>

      <!-- 展示 AGV 当前任务、设备状态和位置。 -->
      <main v-if="detail.kind === 'agv'" class="dialog-body">
        <div class="agv-hero">
          <div><span>AGV 编号</span><strong>{{ detail.data.agvCode }}</strong></div>
          <div><span>任务编号</span><strong>{{ detail.data.task.taskCode }}</strong></div>
          <b :class="detail.data.taskStatus">● {{ agvStatusText(detail.data.taskStatus) }}</b>
        </div>
        <div class="field-grid four-col">
          <article><span>班次利用率</span><strong>{{ detail.data.utilization === null ? '—' : `${detail.data.utilization.toFixed(1)}%` }}</strong></article>
          <article><span>任务类型</span><strong>{{ detail.data.task.taskType }}</strong></article>
          <article><span>载具编号</span><strong>{{ detail.data.task.carrierCode }}</strong></article>
          <article><span>故障状态</span><strong :class="detail.data.faultStatus">{{ detail.data.faultStatus === 'none' ? '正常' : detail.data.faultStatus === 'warning' ? '提示' : '故障' }}</strong></article>
          <article><span>起点</span><strong>{{ detail.data.task.startPoint }}</strong></article>
          <article><span>终点</span><strong>{{ detail.data.task.endPoint }}</strong></article>
          <article><span>开始时间</span><strong>{{ formatTime(detail.data.task.startTime) }}</strong></article>
          <article><span>完成时间</span><strong>{{ formatTime(detail.data.task.endTime) }}</strong></article>
        </div>
        <div class="metric-grid">
          <article><span>剩余电量</span><strong>{{ detail.data.battery }}%</strong></article>
          <article><span>运行速度</span><strong>{{ detail.data.speed.toFixed(1) }}<small> m/s</small></strong></article>
          <article><span>当前位置 X / Y / Z</span><strong>{{ detail.data.position.x }} / {{ detail.data.position.y }} / {{ detail.data.position.z }}</strong></article>
          <article><span>朝向角度</span><strong>{{ detail.data.position.angle }}°</strong></article>
        </div>
      </main>

      <!-- 提供日出入库流水的筛选、页签和表格。 -->
      <main v-else-if="detail.kind === 'inout'" class="dialog-body inout-body">
        <div class="filter-bar">
          <label>数据日期<select v-model="inOutDate"><option value="">全部日期</option><option v-for="date in availableDates" :key="date" :value="date">{{ date }}</option></select></label>
          <label>立库范围<select v-model="warehouseFilter"><option value="all">全部立库</option><option v-for="code in availableWarehouses" :key="code" :value="code">{{ code }}</option></select></label>
          <label class="search-label">物料查询<input v-model="materialKeyword" placeholder="物料编码 / 名称" /></label>
        </div>
        <nav class="direction-tabs" aria-label="出入库方向">
          <button :class="{ active: inOutDirection === 'in' }" @click="inOutDirection = 'in'">↪ 入库记录</button>
          <button :class="{ active: inOutDirection === 'out' }" @click="inOutDirection = 'out'">↩ 出库记录</button>
        </nav>
        <div class="data-table inout-table">
          <div class="table-head"><span>流水单号</span><span>物料编码 / 名称</span><span>数量</span><span>库位</span><span>时间</span><span>生产批次</span></div>
          <div v-for="item in filteredInOutRecords" :key="item.recordCode" class="table-row">
            <strong>{{ item.recordCode }}</strong><span>{{ item.materialCode }}<small>{{ item.materialName }}</small></span><b>{{ item.quantity }} {{ item.unit }}</b><span>{{ item.binCode }}</span><time>{{ formatTime(item.occurTime) }}</time><span>{{ item.batchNo }}</span>
          </div>
          <div v-if="filteredInOutRecords.length === 0" class="empty-state">当前筛选条件下暂无记录</div>
        </div>
      </main>

      <!-- 展示缺料记录总览、筛选和单条物料呼叫闭环。 -->
      <main v-else-if="detail.kind === 'shortages'" class="dialog-body shortage-body">
        <template v-if="!selectedTaskCode">
          <div class="count-strip">
            <article><span>总记录</span><strong>{{ shortageCounts.total }}</strong></article>
            <article class="danger"><span>未解除</span><strong>{{ shortageCounts.pending }}</strong></article>
            <article class="warning"><span>配送中</span><strong>{{ shortageCounts.delivering }}</strong></article>
            <article class="success"><span>已解除</span><strong>{{ shortageCounts.closed }}</strong></article>
          </div>
          <div class="shortage-toolbar">
            <input v-model="shortageKeyword" placeholder="搜索工位、物料或配送任务" />
            <button :class="{ active: shortageFilter === 'all' }" @click="shortageFilter = 'all'">全部</button>
            <button :class="{ active: shortageFilter === 'pending' }" @click="shortageFilter = 'pending'">未解除</button>
            <button :class="{ active: shortageFilter === 'closed' }" @click="shortageFilter = 'closed'">已解除</button>
          </div>
          <div class="data-table shortage-table">
            <div class="table-head"><span>目标工位</span><span>物料</span><span>数量</span><span>预警状态</span><span>配送任务</span><span>配送状态</span><span>操作</span></div>
            <button v-for="item in filteredShortages" :key="`${item.targetStation}-${item.deliverTaskCode}`" class="table-row" @click="selectedTaskCode = item.deliverTaskCode">
              <strong>{{ item.targetStation }}</strong><span>{{ item.materialCode }}<small>{{ item.materialName }}</small></span><b>{{ item.deliverQty }} {{ item.deliverUnit }}</b><em :class="item.shortageStatus">{{ shortageStatusText(item.shortageStatus) }}</em><span>{{ item.deliverTaskCode }}</span><span>{{ item.deliverStatus }}</span><i>查看详情 ›</i>
            </button>
            <div v-if="filteredShortages.length === 0" class="empty-state">当前筛选条件下暂无记录</div>
          </div>
        </template>

        <template v-else>
          <button class="back-button" @click="selectedTaskCode = null">‹ 返回全部记录</button>
          <div v-if="selectedCall" class="call-banner">
            <div><span>呼叫编号</span><strong>{{ selectedCall.callCode }}</strong></div>
            <div><span>配送任务</span><strong>{{ selectedCall.deliverTaskCode }}</strong></div>
            <b :class="selectedCall.finishStatus">{{ callStatusText(selectedCall.finishStatus) }}</b>
          </div>
          <div v-if="selectedCall" class="field-grid three-col">
            <article><span>请求发起时间</span><strong>{{ formatTime(selectedCall.callTime) }}</strong></article>
            <article><span>发起工位</span><strong>{{ selectedCall.callStation }}</strong></article>
            <article><span>发起人员</span><strong>{{ selectedCall.callPerson }}</strong></article>
            <article><span>呼叫类型</span><strong>{{ selectedCall.callType }}</strong></article>
            <article><span>响应时间</span><strong>{{ formatTime(selectedCall.responseTime) }}</strong></article>
            <article><span>响应人员 / AGV</span><strong>{{ selectedCall.responder || '—' }} / {{ selectedCall.agvCode || '—' }}</strong></article>
            <article><span>送达时间</span><strong>{{ formatTime(selectedCall.arriveTime) }}</strong></article>
            <article><span>完成状态</span><strong>{{ callStatusText(selectedCall.finishStatus) }}</strong></article>
            <article><span>超时原因</span><strong>{{ selectedCall.overtimeReason || '—' }}</strong></article>
          </div>
          <div v-if="selectedShortage" class="linked-info">关联缺料：{{ selectedShortage.targetStation }} · {{ selectedShortage.materialCode }} {{ selectedShortage.materialName }} · {{ selectedShortage.deliverQty }} {{ selectedShortage.deliverUnit }}</div>
          <div v-if="!selectedCall" class="empty-state tall">UE 快照中暂无该配送任务对应的物料呼叫详情</div>
        </template>
      </main>

      <!-- 展示物料入库过程或工位流转的逐节点证据。 -->
      <main v-else-if="detail.kind === 'trace'" class="dialog-body trace-body">
        <div class="trace-summary">
          <div><span>物料编码</span><strong>{{ detail.data.materialCode }}</strong></div>
          <div><span>追溯批次</span><strong>{{ detail.data.batchNo }}</strong></div>
          <div><span>记录完整度</span><strong>{{ recordedNodeCount(detail.mode === 'inbound' ? detail.data.inboundNodes : detail.data.workstationNodes) }} / {{ (detail.mode === 'inbound' ? detail.data.inboundNodes : detail.data.workstationNodes).length }}</strong></div>
        </div>
        <nav class="direction-tabs trace-tabs">
          <button :class="{ active: detail.mode === 'inbound' }" disabled>01 · {{ detail.mode === 'inbound' ? '物料入库过程' : '物料工位流转动线' }}</button>
        </nav>
        <div class="trace-timeline">
          <article v-for="node in (detail.mode === 'inbound' ? detail.data.inboundNodes : detail.data.workstationNodes)" :key="node.stepNo" :class="node.recordStatus">
            <span class="step-no">{{ String(node.stepNo).padStart(2, '0') }}</span>
            <div><small>节点名称</small><strong>{{ node.nodeName }}</strong></div>
            <div><small>位置</small><strong>{{ node.locationName || '暂无记录' }}</strong></div>
            <div><small>发生时间</small><strong>{{ formatTime(node.eventTime) }}</strong></div>
            <b>{{ node.recordStatus === 'recorded' ? '有记录' : '暂无记录' }}</b>
          </article>
        </div>
      </main>

      <!-- 展示 UE 场景所选料盒的库位和物料信息。 -->
      <main v-else class="dialog-body bin-body">
        <div class="bin-hero">
          <div class="bin-icon">▤</div>
          <div><span>当前库位</span><strong>{{ detail.data.binCode }}</strong><small>{{ detail.data.rackCode }}</small></div>
          <b :class="detail.data.occupyStatus">● {{ binStatusText(detail.data.occupyStatus) }}</b>
        </div>
        <div class="field-grid three-col">
          <article><span>物料编码</span><strong>{{ detail.data.materialCode || '—' }}</strong></article>
          <article><span>物料名称</span><strong>{{ detail.data.materialName || '—' }}</strong></article>
          <article><span>数量</span><strong>{{ detail.data.quantity }} {{ detail.data.unit }}</strong></article>
          <article><span>生产批次</span><strong>{{ detail.data.batchNo || '—' }}</strong></article>
          <article><span>入库时间</span><strong>{{ formatTime(detail.data.inTime) }}</strong></article>
          <article><span>有效期</span><strong>{{ detail.data.expireDate || '—' }}</strong></article>
        </div>
        <div class="linked-info">该弹窗由 UE 点击料盒后调用 openWarehouseBinDetail 打开；Vue 不绘制仓库或料盒的假 3D 模型。</div>
      </main>
    </section>
  </div>
</template>

<style scoped>
.warehouse-dialog-mask { position: fixed; inset: 0; z-index: 320; display: flex; align-items: center; justify-content: center; padding: 4vh 4vw; background: rgba(0, 4, 14, .76); backdrop-filter: blur(7px); }
.warehouse-detail-dialog { width: min(1120px, 92vw); max-height: 88vh; overflow: hidden; display: flex; flex-direction: column; border: 1px solid rgba(0, 212, 255, .62); border-radius: 8px; background: linear-gradient(180deg, rgba(4, 31, 57, .99), rgba(1, 18, 37, .99)); box-shadow: 0 24px 80px rgba(0, 0, 0, .55), 0 0 28px rgba(0, 212, 255, .14); }
.dialog-header { min-height: 82px; display: flex; align-items: center; gap: 16px; padding: 14px 22px; border-bottom: 1px solid rgba(0, 212, 255, .24); background: linear-gradient(90deg, rgba(0, 176, 224, .22), transparent 72%); }
.dialog-icon { width: 54px; height: 54px; display: grid; place-items: center; border: 1px solid rgba(0, 212, 255, .55); border-radius: 50%; color: #61e7ff; background: rgba(0, 212, 255, .08); font-size: 25px; }
.dialog-title { flex: 1; min-width: 0; }.dialog-title small { display: block; margin-bottom: 4px; color: #75bdd7; font: 11px Consolas, monospace; letter-spacing: 2px; }.dialog-title h2 { color: #f4fbff; font-size: 26px; letter-spacing: 1px; }
.data-tag { padding: 5px 13px; border: 1px solid rgba(0, 212, 255, .3); border-radius: 15px; color: #7eb6ca; font-size: 11px; }.dialog-close { width: 42px; height: 42px; border: 1px solid rgba(110, 185, 216, .34); border-radius: 4px; background: rgba(2, 18, 36, .65); color: #91bdd0; font-size: 30px; cursor: pointer; }.dialog-close:hover { color: #fff; border-color: var(--primary-blue); background: rgba(0, 212, 255, .14); }
.dialog-body { min-height: 420px; overflow-y: auto; padding: 20px 22px; color: #cfe9f5; }
.field-grid { display: grid; gap: 10px; }.four-col { grid-template-columns: repeat(4, minmax(0, 1fr)); }.three-col { grid-template-columns: repeat(3, minmax(0, 1fr)); }.field-grid article { min-width: 0; padding: 13px 14px; border: 1px solid rgba(31, 122, 163, .28); background: rgba(4, 40, 68, .44); }.field-grid span, .metric-grid span { display: block; margin-bottom: 7px; color: #749bb4; font-size: 11px; }.field-grid strong { display: block; overflow: hidden; color: #e7f7ff; font-size: 15px; text-overflow: ellipsis; white-space: nowrap; }.field-grid strong.warning { color: var(--accent-yellow); }.field-grid strong.fault { color: var(--accent-red); }
.agv-hero, .call-banner, .trace-summary, .bin-hero { display: grid; grid-template-columns: 1fr 1fr auto; align-items: center; gap: 18px; margin-bottom: 14px; padding: 16px 20px; border-left: 4px solid #45e3ff; background: rgba(0, 105, 140, .18); }.agv-hero span, .call-banner span, .trace-summary span, .bin-hero span { display: block; margin-bottom: 5px; color: #719db2; font-size: 11px; }.agv-hero strong, .call-banner strong, .trace-summary strong, .bin-hero strong { color: #effbff; font: 700 19px Consolas, monospace; }.agv-hero > b, .call-banner > b, .bin-hero > b { padding: 6px 14px; border: 1px solid currentColor; border-radius: 16px; color: #42e6b1; font-size: 12px; }.agv-hero > b.charging { color: #c989ff; }.agv-hero > b.fault, .call-banner > b.overtime { color: #ff5477; }.call-banner > b.processing { color: var(--accent-yellow); }
.metric-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 14px; }.metric-grid article { padding: 15px; border-top: 2px solid #40e1fa; background: rgba(4, 40, 68, .45); text-align: center; }.metric-grid strong { color: #effbff; font: 700 20px Consolas, monospace; }.metric-grid small { font-size: 11px; }
.filter-bar { display: grid; grid-template-columns: 1fr 1fr 1.6fr; gap: 10px; margin-bottom: 12px; }.filter-bar label { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid rgba(0, 212, 255, .2); color: #75a0b7; font-size: 11px; }.filter-bar select, .filter-bar input, .shortage-toolbar input { min-width: 0; flex: 1; border: 0; outline: 0; background: rgba(0, 22, 42, .9); color: #dff7ff; padding: 8px 10px; }.filter-bar option { background: #061c31; }
.direction-tabs { display: flex; margin-bottom: 12px; border-bottom: 1px solid rgba(0, 212, 255, .18); }.direction-tabs button { min-width: 180px; padding: 11px 18px; border: 0; border-bottom: 2px solid transparent; background: rgba(2, 28, 51, .5); color: #7d9fb1; cursor: pointer; }.direction-tabs button.active { color: #e8f8ff; border-bottom-color: #4ee5ff; background: rgba(20, 91, 121, .46); }.trace-tabs button { text-align: left; }.trace-tabs button:disabled { opacity: 1; cursor: default; }
.data-table { border: 1px solid rgba(0, 212, 255, .16); }.table-head, .table-row { display: grid; align-items: center; gap: 10px; min-height: 54px; padding: 0 14px; }.inout-table .table-head, .inout-table .table-row { grid-template-columns: 1fr 1.45fr .7fr 1fr 1.35fr 1.1fr; }.shortage-table .table-head, .shortage-table .table-row { grid-template-columns: 1.35fr 1.15fr .55fr .7fr .85fr 1fr .7fr; }.table-head { background: rgba(0, 94, 130, .2); color: #71a0ba; font-size: 11px; }.table-row { width: 100%; border: 0; border-top: 1px solid rgba(0, 212, 255, .1); background: rgba(1, 26, 47, .55); color: #bddce9; font-size: 12px; text-align: left; }.shortage-table button.table-row { cursor: pointer; }.shortage-table button.table-row:hover { background: rgba(0, 212, 255, .08); }.table-row strong { color: #e8f8ff; }.table-row span, .table-row time { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.table-row small { display: block; margin-top: 3px; color: #688da2; }.table-row b { color: #45e4ff; }.table-row em { justify-self: start; padding: 3px 8px; border: 1px solid currentColor; border-radius: 10px; color: #42e6b1; font-style: normal; }.table-row em.pending { color: #ff5477; }.table-row em.responded { color: var(--accent-yellow); }.table-row i { color: #42ddf7; font-style: normal; }
.count-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 12px; }.count-strip article { padding: 13px 16px; border-top: 2px solid #48e2ff; background: rgba(4, 40, 68, .45); }.count-strip article.danger { border-top-color: #ff5477; }.count-strip article.warning { border-top-color: var(--accent-yellow); }.count-strip article.success { border-top-color: var(--accent-green); }.count-strip span { color: #759db3; font-size: 11px; }.count-strip strong { float: right; color: #edfaff; font: 700 20px Consolas, monospace; }
.shortage-toolbar { display: flex; gap: 8px; margin-bottom: 12px; }.shortage-toolbar input { flex: 1; border: 1px solid rgba(0, 212, 255, .2); }.shortage-toolbar button, .back-button { padding: 8px 15px; border: 1px solid rgba(0, 212, 255, .22); background: rgba(0, 48, 78, .5); color: #7fa8ba; cursor: pointer; }.shortage-toolbar button.active, .back-button:hover { color: #effbff; border-color: #3bdef7; background: rgba(0, 148, 190, .24); }.back-button { margin-bottom: 12px; }
.linked-info { margin-top: 14px; padding: 12px 16px; border: 1px solid rgba(0, 212, 255, .18); background: rgba(2, 42, 67, .4); color: #789eb4; font-size: 11px; }.empty-state { min-height: 72px; display: grid; place-items: center; color: #638b9f; font-size: 12px; }.empty-state.tall { min-height: 260px; }
.trace-summary { grid-template-columns: repeat(3, 1fr); }.trace-timeline { display: flex; flex-direction: column; gap: 8px; }.trace-timeline article { display: grid; grid-template-columns: 42px 1fr 1.2fr 1.2fr 80px; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid rgba(0, 212, 255, .16); background: rgba(2, 36, 61, .55); }.trace-timeline article.missing { opacity: .62; border-style: dashed; }.step-no { width: 34px; height: 34px; display: grid; place-items: center; border: 1px solid #43e1fa; border-radius: 50%; color: #4be6ff; font: 700 12px Consolas, monospace; }.trace-timeline small { display: block; margin-bottom: 4px; color: #6f98ad; }.trace-timeline strong { color: #e1f4fb; font-size: 13px; }.trace-timeline b { justify-self: start; padding: 3px 9px; border: 1px solid currentColor; border-radius: 11px; color: var(--accent-green); font-size: 10px; }.trace-timeline .missing b { color: #7894a2; }
.bin-hero { grid-template-columns: auto 1fr auto; }.bin-icon { width: 66px; height: 66px; display: grid; place-items: center; border: 1px solid rgba(0, 212, 255, .4); color: #58e3ff; background: rgba(0, 212, 255, .08); font-size: 30px; }.bin-hero small { display: block; margin-top: 5px; color: #779db1; }.bin-hero > b.empty { color: #7896a5; }
@media (max-width: 1100px) { .four-col, .three-col { grid-template-columns: repeat(2, minmax(0, 1fr)); }.data-tag { display: none; } }
</style>
