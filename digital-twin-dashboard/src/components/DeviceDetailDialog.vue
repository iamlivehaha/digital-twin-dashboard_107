<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type {
  DeviceAlarm,
  DeviceEfficiency,
  DeviceGanttItem,
  DeviceInspection,
  DeviceLedger,
  DeviceParams,
  DeviceStatus,
  DeviceRunState
} from '../types/device'

// 接收设备详情所需的各类数据，并向父页面回传关闭动作。
const props = defineProps<{
  ledger: DeviceLedger
  status: DeviceStatus | null
  params: DeviceParams | null
  alarms: DeviceAlarm[]
  inspections: DeviceInspection[]
  gantt: DeviceGanttItem[]
  efficiency: DeviceEfficiency | null
}>()
const emit = defineEmits<{ (event: 'close'): void }>()

// 管理设备全生命周期详情中的六个页签。
type DetailTab = 'ledger' | 'monitor' | 'model' | 'efficiency' | 'alarm' | 'inspection'
const activeTab = ref<DetailTab>('ledger')
watch(() => props.ledger.equipCode, () => { activeTab.value = 'ledger' })

// 取设备最后一段运行记录作为当前状态。
const currentRunState = computed<DeviceRunState>(() => {
  const latest = [...props.gantt].sort((a, b) => b.startTime.localeCompare(a.startTime))[0]
  if (latest) return latest.state
  if (props.status?.equipStatus === 'fault') return 'fault'
  if (props.status?.equipStatus === 'offline') return 'offline'
  if (props.status?.equipStatus === 'maintain') return 'maintain'
  return 'running'
})

// 将设备状态转换为界面文案。
const stateText = (state: DeviceRunState) => ({
  running: '运行', idle: '待机', fault: '故障', offline: '离线', maintain: '维护'
}[state])

// 将点检保养状态转换为界面文案。
const inspectionStatusText = (status: DeviceInspection['status']) => ({
  pending: '计划中', completed: '已完成', overdue: '已逾期'
}[status])

// 将可空数值格式化为带单位的界面文字。
const formatValue = (value: number | null | undefined, unit: string) => value === null || value === undefined ? '—' : `${value} ${unit}`
const formatPercent = (value: number | null | undefined) => value === null || value === undefined ? '—' : `${value.toFixed(1)}%`

// 关闭弹窗并支持 Escape 快捷键。
const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', handleKeydown))
onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <!-- 在当前驾驶舱内承载设备全生命周期详情。 -->
  <div class="device-dialog-mask" data-testid="device-detail-dialog" @click.self="emit('close')">
    <section class="device-detail-dialog" role="dialog" aria-modal="true" aria-label="设备全生命周期详情">
      <!-- 展示设备名称、编码、状态和关闭入口。 -->
      <header class="dialog-header">
        <div class="title-icon">⚙</div>
        <div><small>设备监测二级详情</small><h2>{{ ledger.equipMachineName }}</h2><p>{{ ledger.equipCode }} · {{ ledger.model }}</p></div>
        <span class="status-tag" :class="currentRunState">{{ stateText(currentRunState) }}</span>
        <button data-testid="device-detail-close" title="关闭" @click="emit('close')">×</button>
      </header>

      <!-- 提供设备详情的六个页签入口。 -->
      <nav class="detail-tabs" aria-label="设备详情页签">
        <button :class="{ active: activeTab === 'ledger' }" @click="activeTab = 'ledger'">▣ 设备基础台账</button>
        <button :class="{ active: activeTab === 'monitor' }" @click="activeTab = 'monitor'">▶ 运行监测</button>
        <button :class="{ active: activeTab === 'model' }" @click="activeTab = 'model'">◇ 设备模型</button>
        <button :class="{ active: activeTab === 'efficiency' }" @click="activeTab = 'efficiency'">◉ 效率分析</button>
        <button :class="{ active: activeTab === 'alarm' }" @click="activeTab = 'alarm'">▲ 报警记录 <b>{{ alarms.length }}</b></button>
        <button :class="{ active: activeTab === 'inspection' }" @click="activeTab = 'inspection'">⌁ 点检保养</button>
      </nav>

      <!-- 展示设备基础台账字段。 -->
      <main v-if="activeTab === 'ledger'" class="dialog-body">
        <div class="section-title"><span>▣</span><div><strong>设备基础台账</strong><small>字段来自 DeviceLedger</small></div></div>
        <div class="field-grid">
          <article><span>设备编码</span><strong>{{ ledger.equipCode }}</strong></article>
          <article><span>设备名称</span><strong>{{ ledger.equipMachineName }}</strong></article>
          <article><span>型号</span><strong>{{ ledger.model || '—' }}</strong></article>
          <article><span>厂家</span><strong>{{ ledger.vendor || '—' }}</strong></article>
          <article><span>所属工位</span><strong>{{ ledger.workStationName || '—' }}</strong></article>
          <article><span>IP 地址</span><strong>{{ ledger.ip || '—' }}</strong></article>
        </div>
        <div class="detail-note">设备图片、采购日期、质保期等字段未在数据接口文档定义，本页不展示推测内容。</div>
      </main>

      <!-- 展示设备当前状态、信号接入状态和运行参数。 -->
      <main v-else-if="activeTab === 'monitor'" class="dialog-body monitor-body">
        <div class="overview-strip">
          <article><span>当前状态</span><strong :class="currentRunState">{{ stateText(currentRunState) }}</strong></article>
          <article><span>数据时间</span><strong>{{ params?.updateTime || '—' }}</strong></article>
          <article><span>运行记录</span><strong>{{ gantt.length }} 段</strong></article>
          <article><span>参数告警</span><strong :class="params?.alarmStatus || ''">{{ params?.alarmStatus === 'normal' ? '正常' : params?.alarmStatus === 'warning' ? '关注' : params?.alarmStatus === 'fault' ? '故障' : '—' }}</strong></article>
        </div>
        <div class="signal-grid">
          <article v-for="signal in ['设备启停', '安全门状态', '夹具到位', '传感器到位']" :key="signal"><span>{{ signal }}</span><strong>待接入</strong></article>
        </div>
        <div class="section-title compact"><span>⌁</span><div><strong>实时参数</strong><small>null 值显示“—”</small></div></div>
        <div class="param-grid">
          <article><span>温度</span><strong>{{ formatValue(params?.temperature, '°C') }}</strong></article>
          <article><span>压力</span><strong>{{ formatValue(params?.pressure, 'MPa') }}</strong></article>
          <article><span>电压</span><strong>{{ formatValue(params?.voltage, 'V') }}</strong></article>
          <article><span>电流</span><strong>{{ formatValue(params?.current, 'A') }}</strong></article>
          <article><span>扭矩</span><strong>{{ formatValue(params?.torque, 'N·m') }}</strong></article>
          <article><span>转速</span><strong>{{ formatValue(params?.speed, 'rpm') }}</strong></article>
          <article><span>位移</span><strong>{{ formatValue(params?.displacement, 'mm') }}</strong></article>
          <article><span>气压</span><strong>{{ formatValue(params?.airPressure, 'MPa') }}</strong></article>
        </div>
      </main>

      <!-- 设备模型只由 UE 渲染，Vue 不绘制替代模型。 -->
      <main v-else-if="activeTab === 'model'" class="dialog-body model-body">
        <div class="ue-model-placeholder">
          <span>UE</span><strong>设备模型由 UE 场景提供</strong><p>Vue 仅保留透明屏幕 UI，不绘制假 3D 设备。设备聚焦已复用现有 onDeviceClick / onDeviceHighlight 事件。</p>
        </div>
        <div class="model-meta"><span>{{ ledger.equipMachineName }}</span><strong>{{ ledger.equipCode }}</strong><small>{{ ledger.model }} · {{ ledger.vendor }}</small></div>
      </main>

      <!-- 展示与驾驶舱口径一致的 OEE 分解。 -->
      <main v-else-if="activeTab === 'efficiency'" class="dialog-body efficiency-body">
        <div class="efficiency-cards">
          <article><span>稼动率 A</span><strong>{{ formatPercent(efficiency?.availability) }}</strong></article>
          <article><span>性能效率 P</span><strong>{{ formatPercent(efficiency?.performance) }}</strong></article>
          <article><span>良品率 Q</span><strong>{{ formatPercent(efficiency?.quality) }}</strong></article>
          <article class="oee"><span>OEE</span><strong>{{ formatPercent(efficiency?.oee) }}</strong></article>
          <article><span>平均节拍偏差</span><strong>{{ formatValue(efficiency?.taktDeviation.avg, efficiency?.taktDeviation.unit || '秒') }}</strong></article>
        </div>
        <div class="oee-formula"><span>综合计算</span><strong>{{ formatPercent(efficiency?.availability) }} × {{ formatPercent(efficiency?.performance) }} × {{ formatPercent(efficiency?.quality) }} = {{ formatPercent(efficiency?.oee) }}</strong></div>
        <div class="detail-note">OEE = A × P × Q；真实生产日历、计划停机时段和标准节拍口径仍需按接口文档接入。</div>
      </main>

      <!-- 展示当前设备的报警记录。 -->
      <main v-else-if="activeTab === 'alarm'" class="dialog-body list-body">
        <div v-if="alarms.length === 0" class="empty-state">UE 本次推送无设备报警</div>
        <article v-for="alarm in alarms" v-else :key="alarm.alarmCode + alarm.occurTime" class="history-row alarm-row">
          <b :class="alarm.alarmLevel">{{ alarm.alarmLevel }}</b><div><strong>{{ alarm.alarmName }}</strong><span>{{ alarm.alarmCode }} · {{ alarm.equipCode }}</span></div><time>{{ alarm.occurTime }}</time><em :class="{ recovered: alarm.recoverTime }">{{ alarm.recoverTime ? `已恢复 ${alarm.recoverTime}` : '未恢复' }}</em>
        </article>
      </main>

      <!-- 展示当前设备的点检和保养计划。 -->
      <main v-else class="dialog-body list-body">
        <div v-if="inspections.length === 0" class="empty-state">UE 本次推送无点检保养数据</div>
        <article v-for="item in inspections" v-else :key="item.planCode" class="history-row inspection-row">
          <b>{{ item.type === 'inspection' ? '点检' : '保养' }}</b><div><strong>{{ item.planName }}</strong><span>{{ item.planCode }} · 计划 {{ item.planDate }}</span></div><time>{{ item.finishDate ? `完成 ${item.finishDate}` : '尚未完成' }}</time><em :class="item.status">{{ inspectionStatusText(item.status) }}</em>
        </article>
      </main>
    </section>
  </div>
</template>

<style scoped>
.device-dialog-mask { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 48px; background: rgba(0, 8, 20, .74); backdrop-filter: blur(6px); }
.device-detail-dialog { width: min(1180px, 86vw); height: min(720px, 78vh); display: flex; flex-direction: column; overflow: hidden; border: 1px solid rgba(0, 212, 255, .42); border-radius: 8px; background: linear-gradient(145deg, rgba(4, 35, 64, .98), rgba(1, 16, 34, .98)); box-shadow: 0 22px 80px rgba(0, 0, 0, .65), 0 0 28px rgba(0, 174, 255, .16); }
.dialog-header { min-height: 88px; display: flex; align-items: center; gap: 14px; padding: 13px 20px; border-bottom: 1px solid rgba(0, 212, 255, .22); background: linear-gradient(90deg, rgba(0, 113, 178, .26), transparent); }
.title-icon { width: 48px; height: 48px; display: grid; place-items: center; border: 1px solid rgba(0, 212, 255, .35); border-radius: 6px; color: var(--primary-blue); font-size: 26px; background: rgba(0, 212, 255, .08); }
.dialog-header > div:nth-child(2) { min-width: 0; flex: 1; }.dialog-header small { color: #6392a9; font-size: 10px; }.dialog-header h2 { margin: 4px 0 2px; color: #e5f8ff; font-size: 20px; }.dialog-header p { color: #6e9bb0; font: 10px Consolas, monospace; }
.dialog-header > button { width: 38px; height: 38px; border: 1px solid rgba(0, 212, 255, .24); border-radius: 5px; background: rgba(0, 25, 50, .6); color: #7db5c9; font-size: 25px; cursor: pointer; }.dialog-header > button:hover { color: #fff; border-color: var(--primary-blue); }
.status-tag { padding: 5px 12px; border: 1px solid currentColor; border-radius: 12px; font-size: 10px; }.running { color: var(--accent-green); }.idle, .maintain { color: var(--accent-yellow); }.fault { color: var(--accent-red); }.offline { color: #738a99; }
.detail-tabs { display: grid; grid-template-columns: repeat(6, 1fr); border-bottom: 1px solid rgba(0, 212, 255, .16); background: rgba(0, 23, 46, .72); }.detail-tabs button { min-height: 48px; border: 0; border-right: 1px solid rgba(0, 212, 255, .1); border-bottom: 2px solid transparent; background: transparent; color: #7399aa; font-size: 11px; cursor: pointer; }.detail-tabs button.active { color: var(--primary-blue); border-bottom-color: var(--primary-blue); background: rgba(0, 212, 255, .08); }.detail-tabs b { margin-left: 4px; color: var(--accent-red); }
.dialog-body { min-height: 0; flex: 1; overflow-y: auto; padding: 22px; }.section-title { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; color: var(--primary-blue); }.section-title > span { width: 34px; height: 34px; display: grid; place-items: center; border: 1px solid rgba(0, 212, 255, .25); background: rgba(0, 212, 255, .06); }.section-title strong, .section-title small { display: block; }.section-title strong { color: #d9f5fc; font-size: 14px; }.section-title small { margin-top: 2px; color: #5f879b; font-size: 9px; }.section-title.compact { margin: 16px 0 10px; }
.field-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }.field-grid article, .param-grid article, .overview-strip article, .signal-grid article, .efficiency-cards article { min-width: 0; padding: 15px; border: 1px solid rgba(0, 212, 255, .12); border-left: 3px solid rgba(0, 212, 255, .45); background: rgba(0, 58, 100, .13); }.field-grid span, .param-grid span, .overview-strip span, .signal-grid span, .efficiency-cards span { display: block; color: #638ca0; font-size: 9px; }.field-grid strong, .param-grid strong, .overview-strip strong, .signal-grid strong, .efficiency-cards strong { display: block; margin-top: 7px; overflow: hidden; color: #d7f2f9; font: 700 14px Consolas, monospace; text-overflow: ellipsis; white-space: nowrap; }
.detail-note { margin-top: 18px; padding: 10px 12px; border-left: 3px solid #ffbd42; background: rgba(255, 189, 66, .07); color: #8da8b5; font-size: 9px; line-height: 1.6; }.overview-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }.signal-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 10px; }.signal-grid strong { color: #ffbd42; }.param-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.model-body { display: grid; grid-template-columns: 1fr 280px; gap: 16px; }.ue-model-placeholder { min-height: 360px; display: grid; place-content: center; justify-items: center; text-align: center; border: 1px dashed rgba(0, 212, 255, .28); background: transparent; }.ue-model-placeholder > span { width: 72px; height: 72px; display: grid; place-items: center; border: 2px solid rgba(0, 212, 255, .4); border-radius: 50%; color: var(--primary-blue); font: 700 21px Consolas, monospace; }.ue-model-placeholder strong { margin-top: 18px; color: #d8f5fb; font-size: 17px; }.ue-model-placeholder p { max-width: 480px; margin-top: 10px; color: #6e94a6; font-size: 10px; line-height: 1.7; }.model-meta { align-self: start; padding: 18px; border: 1px solid rgba(0, 212, 255, .17); background: rgba(0, 58, 100, .13); }.model-meta span, .model-meta strong, .model-meta small { display: block; }.model-meta span { color: #769aad; font-size: 10px; }.model-meta strong { margin: 10px 0; color: var(--primary-blue); font: 700 16px Consolas, monospace; }.model-meta small { color: #688ca0; }
.efficiency-cards { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }.efficiency-cards article.oee { border-left-color: #4e8cff; }.efficiency-cards strong { color: #51def8; font-size: 23px; }.oee-formula { margin-top: 18px; padding: 20px; border: 1px solid rgba(0, 212, 255, .18); background: rgba(0, 56, 95, .18); }.oee-formula span { display: block; color: #618ba0; font-size: 9px; }.oee-formula strong { display: block; margin-top: 8px; color: #d7f5fc; font: 700 18px Consolas, monospace; }
.list-body { display: flex; flex-direction: column; gap: 8px; }.history-row { display: grid; grid-template-columns: 54px 1fr 190px 130px; align-items: center; gap: 12px; min-height: 64px; padding: 10px 14px; border: 1px solid rgba(0, 212, 255, .12); border-left: 3px solid rgba(0, 212, 255, .5); background: rgba(0, 52, 88, .15); }.history-row > b { justify-self: start; padding: 4px 8px; border: 1px solid currentColor; color: #ffbd42; font-size: 9px; }.history-row b.P1 { color: #ff4d71; }.history-row b.P3 { color: #53dfff; }.history-row div { min-width: 0; }.history-row div strong, .history-row div span { display: block; }.history-row div strong { color: #d6f3fa; font-size: 11px; }.history-row div span, .history-row time { margin-top: 4px; color: #668da0; font: 9px Consolas, monospace; }.history-row em { justify-self: start; color: #ffbd42; font-size: 9px; font-style: normal; }.history-row em.recovered, .history-row em.completed { color: var(--accent-green); }.history-row em.overdue { color: var(--accent-red); }.empty-state { flex: 1; display: grid; place-items: center; color: #61879a; font-size: 11px; }
@media (max-width: 1450px) { .device-detail-dialog { width: 92vw; }.dialog-body { padding: 16px; }.field-grid { grid-template-columns: repeat(2, 1fr); }.efficiency-cards { grid-template-columns: repeat(3, 1fr); } }
</style>
