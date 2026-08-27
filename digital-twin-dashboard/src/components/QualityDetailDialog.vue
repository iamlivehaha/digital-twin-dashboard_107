<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type { QualityDetailState, WarningStatus } from '../types/quality'

// 接收当前详情数据并向父页面回传交互动作。
const props = defineProps<{ detail: QualityDetailState }>()
const emit = defineEmits<{
  (event: 'close'): void
  (event: 'focus-zone', payload: { zoneId: string; zoneName: string }): void
  (event: 'view-profile', productSn: string): void
}>()

// 管理检测设备详情中的页签状态。
const deviceTab = ref<'overview' | 'records'>('overview')
watch(() => props.detail.kind, () => { deviceTab.value = 'overview' })

// 根据详情类型生成弹窗标题与图标。
const headerMeta = computed(() => {
  const map = {
    spc:     { eyebrow: 'SPC BATCH DETAIL', title: '批次 SPC 详情', icon: '⌁', tone: 'blue' },
    device:  { eyebrow: 'INSPECTION DEVICE DETAIL', title: props.detail.kind === 'device' ? props.detail.data.inspectCode : '', icon: '♨', tone: 'blue' },
    warning: { eyebrow: 'QUALITY WARNING DETAIL', title: props.detail.kind === 'warning' ? props.detail.data.alarmName : '', icon: '▲', tone: 'red' },
    defect:  { eyebrow: '质量监控 / 质量闭环 / 不良详情', title: '不良记录详情', icon: '⚒', tone: 'blue' },
    rework:  { eyebrow: '质量监控 / 质量闭环 / 返修详情', title: '返修记录详情', icon: '⟳', tone: 'blue' },
    profile: { eyebrow: 'QUALITY PROFILE', title: '产品质量全景', icon: '▦', tone: 'blue' }
  } as const
  return map[props.detail.kind]
})

// 计算 SPC 过程能力所属区间。
const cpkZone = computed(() => {
  if (props.detail.kind !== 'spc') return { label: '', className: '' }
  if (props.detail.data.cpk < 1) return { label: '风险区', className: 'danger' }
  if (props.detail.data.cpk < 1.33) return { label: '过程能力临界', className: 'warning' }
  return { label: '稳定区', className: 'success' }
})

// 将预警处理状态转换为界面文字。
const warningStatusText = (status: WarningStatus) => ({
  unhandled: '未处理',
  processing: '处理中',
  closed: '已关闭'
}[status])

// 将检测设备状态转换为界面文字。
const deviceStatusText = (status: string) => ({
  running: '运行',
  standby: '待机',
  fault: '故障',
  offline: '离线'
}[status] || status)

// 关闭弹窗并支持 Escape 快捷键。
const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', handleKeydown))
onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <!-- 承载所有质量详情的驾驶舱内弹窗。 -->
  <div class="dialog-mask" data-testid="quality-dialog" @click.self="emit('close')">
    <section class="quality-dialog" :class="`tone-${headerMeta.tone}`">
      <!-- 展示当前详情标题、状态和关闭入口。 -->
      <header class="dialog-header">
        <div class="dialog-icon">{{ headerMeta.icon }}</div>
        <div class="dialog-title-group">
          <div class="dialog-eyebrow">{{ headerMeta.eyebrow }}</div>
          <h2>{{ headerMeta.title }}</h2>
        </div>
        <span
          v-if="detail.kind === 'warning'"
          class="dialog-status danger"
        >{{ warningStatusText(detail.data.status) }}</span>
        <span
          v-else-if="detail.kind === 'device'"
          class="dialog-status success"
        >{{ deviceStatusText(detail.data.inspectStatus) }}</span>
        <span
          v-else-if="detail.kind === 'rework'"
          class="dialog-status warning"
        >{{ detail.data.reworkResult === 'processing' ? '返修中' : detail.data.reworkResult === 'qualified' ? '返修合格' : '返修失败' }}</span>
        <button class="dialog-close" data-testid="quality-dialog-close" title="关闭" @click="emit('close')">×</button>
      </header>

      <!-- 展示 SPC 批次过程能力详情。 -->
      <div v-if="detail.kind === 'spc'" class="dialog-body spc-detail">
        <div class="field-grid four-col">
          <div class="field-card"><span>批次号</span><strong>{{ detail.data.batchNo }}</strong></div>
          <div class="field-card"><span>工单号</span><strong>{{ detail.data.workOrder }}</strong></div>
          <div class="field-card"><span>生产线路</span><strong>{{ detail.data.lineName }}</strong></div>
          <div class="field-card"><span>检测项目</span><strong>{{ detail.data.inspectItem }}</strong></div>
          <div class="field-card"><span>采样工位</span><strong>{{ detail.data.workStationName }}</strong></div>
          <div class="field-card"><span>采样时间</span><strong>{{ detail.data.sampleTime }}</strong></div>
          <div class="field-card"><span>产品型号</span><strong>{{ detail.data.partNo }}</strong></div>
          <div class="field-card"><span>关联产品</span><strong>{{ detail.data.productSn.length }} 件</strong></div>
        </div>

        <div class="products-block">
          <div class="block-title">关联产品编号 <small>按批次工单关联</small></div>
          <div class="product-grid">
            <button
              v-for="item in detail.data.productSn"
              :key="item.code"
              class="product-chip"
              @click="emit('view-profile', item.code)"
            >
              <span>▥ {{ item.code }}</span>
              <b :class="item.result">{{ item.result === 'ok' ? '合格' : '不合格' }}</b>
            </button>
          </div>
        </div>

        <div class="capability-band" :class="cpkZone.className">
          <div><span>过程能力结论</span><strong>{{ cpkZone.label }}</strong><p>以 Cpk 1.33 为过程能力合格阈值，本批次处于{{ cpkZone.label }}。</p></div>
          <div class="cpk-value"><small>Cpk</small>{{ detail.data.cpk.toFixed(2) }}</div>
        </div>

        <div class="metric-grid seven-col">
          <div class="metric-box"><span>均值 X̄</span><strong>{{ detail.data.mean.toFixed(3) }}</strong></div>
          <div class="metric-box"><span>极差 R</span><strong>{{ detail.data.range.toFixed(3) }}</strong></div>
          <div class="metric-box"><span>样本标准差 s</span><strong>{{ detail.data.std.toFixed(3) }}</strong></div>
          <div class="metric-box"><span>Cp</span><strong>{{ detail.data.cp.toFixed(2) }}</strong></div>
          <div class="metric-box"><span>Cpu</span><strong>{{ detail.data.cpu.toFixed(2) }}</strong></div>
          <div class="metric-box"><span>Cpl</span><strong>{{ detail.data.cpl.toFixed(2) }}</strong></div>
          <div class="metric-box active"><span>Cpk</span><strong>{{ detail.data.cpk.toFixed(2) }}</strong></div>
        </div>

        <div class="formula-note">ⓘ <b>指标口径：</b> Cp=(USL-LSL)/(6s)，Cpu=(USL-X̄)/(3s)，Cpl=(X̄-LSL)/(3s)，Cpk=min(Cpu,Cpl)。</div>
      </div>

      <!-- 展示检测设备概览与检测记录。 -->
      <div v-else-if="detail.kind === 'device'" class="dialog-body device-detail">
        <div class="dialog-tabs">
          <button :class="{ active: deviceTab === 'overview' }" @click="deviceTab = 'overview'">◉　设备概览</button>
          <button :class="{ active: deviceTab === 'records' }" @click="deviceTab = 'records'">☷　检测记录 <small>1 条记录</small></button>
        </div>

        <template v-if="deviceTab === 'overview'">
          <div class="latest-result">
            <div><span>最新检测结果</span><strong :class="detail.data.inspectResult">{{ detail.data.inspectResult === 'ok' ? '合格' : detail.data.inspectResult === 'ng' ? '不合格' : '待检测' }}</strong></div>
            <div><span>当前产品 SN</span><strong>{{ detail.data.productSn }}</strong></div>
            <div><span>最新检测时间</span><strong>{{ detail.data.inspectTime }}</strong></div>
          </div>
          <div class="field-grid four-col compact">
            <div class="field-card"><span>检测设备编号</span><strong>{{ detail.data.inspectCode }}</strong></div>
            <div class="field-card"><span>检测状态</span><strong class="text-green">{{ deviceStatusText(detail.data.inspectStatus) }}</strong></div>
            <div class="field-card"><span>所在生产线</span><strong>{{ detail.data.lineName }}</strong></div>
            <div class="field-card"><span>所在检测工位</span><strong>{{ detail.data.workStationName }}</strong></div>
          </div>
          <div class="field-card full"><span>检测项目</span><strong>{{ detail.data.inspectItem }}</strong></div>
          <div class="linked-action">
            <span>🔗 检测设备需与产品 SN 绑定，点击可继续查看该产品质量全景。</span>
            <button @click="emit('view-profile', detail.data.productSn)">▥ 查看产品质量全景　›</button>
          </div>
        </template>

        <template v-else>
          <div class="record-table">
            <div class="record-head"><span>产品 SN</span><span>检测项</span><span>测量值</span><span>规格范围</span><span>结果</span><span>检测时间</span></div>
            <button class="record-row" @click="emit('view-profile', detail.data.productSn)">
              <strong>{{ detail.data.productSn }}</strong><span>{{ detail.data.inspectItem }}</span><span>{{ detail.data.measureValue }}</span><span>{{ detail.data.specRange }}</span><b :class="detail.data.inspectResult">{{ detail.data.inspectResult === 'ok' ? '合格' : '不合格' }}</b><span>{{ detail.data.inspectTime }}</span>
            </button>
          </div>
        </template>
        <div class="dialog-footnote">ⓘ 设备型号、校准记录、检验精度的数据源尚未确认，本详情不展示推测字段。</div>
      </div>

      <!-- 展示质量预警的关联信息。 -->
      <div v-else-if="detail.kind === 'warning'" class="dialog-body warning-detail">
        <div class="warning-banner">
          <div><span>预警编号</span><strong>{{ detail.data.alarmCode }}</strong></div>
          <h3>{{ detail.data.defectDesc }}</h3>
          <time>◷ {{ detail.data.occurTime }}</time>
        </div>
        <div class="field-grid three-col">
          <div class="field-card"><span>生产线</span><strong>{{ detail.data.lineName }}</strong></div>
          <div class="field-card"><span>异常工位</span><strong>{{ detail.data.workStationName }}</strong></div>
          <div class="field-card"><span>关联产品</span><strong>{{ detail.data.productSn }}</strong></div>
          <div class="field-card"><span>不良代码</span><strong>{{ detail.data.defectCode }}</strong></div>
          <div class="field-card"><span>当前工序</span><strong>{{ detail.data.responsibleProc }}</strong></div>
          <div class="field-card"><span>处置方式</span><strong>{{ detail.data.disposal }}</strong></div>
        </div>
        <div class="linked-action warning-action">
          <span>ⓘ 详情仅展示当前数据已有字段，未确认字段保持不展示。</span>
          <button @click="emit('focus-zone', { zoneId: detail.data.workStationName, zoneName: detail.data.lineName })">⌖ 定位到厂房</button>
        </div>
      </div>

      <!-- 展示不良记录的处置信息。 -->
      <div v-else-if="detail.kind === 'defect'" class="dialog-body defect-detail">
        <div class="field-grid three-col">
          <div class="field-card accent"><span>产品 SN</span><strong>{{ detail.data.productSn }}</strong></div>
          <div class="field-card"><span>所属生产线</span><strong>{{ detail.data.lineName }}</strong></div>
          <div class="field-card"><span>关联工位</span><strong>{{ detail.data.workStationName }}</strong></div>
        </div>
        <div class="field-grid two-col">
          <div class="field-card"><span>不良代码</span><strong>{{ detail.data.defectCode }}</strong></div>
          <div class="field-card"><span>严重程度</span><strong>{{ detail.data.severity }}</strong></div>
        </div>
        <div class="field-card full"><span>不良描述</span><strong>{{ detail.data.defectDesc }}</strong></div>
        <div class="field-grid two-col">
          <div class="field-card"><span>责任工序</span><strong>{{ detail.data.responsibleProc }}</strong></div>
          <div class="field-card"><span>处置方式</span><strong class="text-red">{{ detail.data.disposal }}</strong></div>
          <div class="field-card"><span>发现时间</span><strong>{{ detail.data.discoverTime }}</strong></div>
          <div class="field-card"><span>当前状态</span><strong>{{ warningStatusText(detail.data.status) }}</strong></div>
        </div>
        <div class="linked-action"><span>🔗 产线关系由产品、工位和责任工序关联，不新增推测字段。</span><button @click="emit('view-profile', detail.data.productSn)">▥ 查看产品质量全景　›</button></div>
      </div>

      <!-- 展示返修路径和当前结果。 -->
      <div v-else-if="detail.kind === 'rework'" class="dialog-body rework-detail">
        <div class="field-grid three-col">
          <div class="field-card accent"><span>产品 SN</span><strong>{{ detail.data.productSn }}</strong></div>
          <div class="field-card"><span>所属生产线</span><strong>{{ detail.data.lineName }}</strong></div>
          <div class="field-card"><span>关联工位</span><strong>{{ detail.data.workStationName }}</strong></div>
        </div>
        <div class="field-grid two-col">
          <div class="field-card"><span>关联不良代码</span><strong>{{ detail.data.defectCode }}</strong></div>
          <div class="field-card"><span>返修次数</span><strong>{{ detail.data.reworkCount }} 次</strong></div>
        </div>
        <div class="field-card full"><span>返修原因</span><strong>{{ detail.data.reworkReason }}</strong></div>
        <div class="field-grid two-col">
          <div class="field-card"><span>返修人员</span><strong>{{ detail.data.reworkPerson }}</strong></div>
          <div class="field-card"><span>返修工位</span><strong>{{ detail.data.reworkStation }}</strong></div>
          <div class="field-card"><span>开始时间</span><strong>{{ detail.data.startTime }}</strong></div>
          <div class="field-card"><span>完成时间</span><strong>{{ detail.data.endTime || '—' }}</strong></div>
        </div>
        <div class="path-block">
          <div class="block-title">返修路径 <small>按返修工序从左到右排列</small></div>
          <div class="path-list"><template v-for="(node, index) in detail.data.reworkPath" :key="node"><span class="path-node">{{ index + 1 }}</span><b>{{ node }}</b><i v-if="index < detail.data.reworkPath.length - 1">›</i></template></div>
        </div>
        <div class="linked-action"><span>🔗 返修记录只展示数据契约已有字段。</span><button @click="emit('view-profile', detail.data.productSn)">▥ 查看产品质量全景　›</button></div>
      </div>

      <!-- 展示产品质量全景与工序检验记录。 -->
      <div v-else class="dialog-body profile-detail">
        <div class="field-grid four-col compact">
          <div class="field-card accent"><span>产品 SN</span><strong>{{ detail.data.productSn }}</strong></div>
          <div class="field-card"><span>产品型号</span><strong>{{ detail.data.partNo }}</strong></div>
          <div class="field-card"><span>质量编号</span><strong>{{ detail.data.qualityNo }}</strong></div>
          <div class="field-card"><span>生产批次</span><strong>{{ detail.data.batchNo }}</strong></div>
          <div class="field-card"><span>生产日期</span><strong>{{ detail.data.produceDate }}</strong></div>
          <div class="field-card"><span>生产产线</span><strong>{{ detail.data.lineName }}</strong></div>
          <div class="field-card"><span>最终外观</span><strong>{{ detail.data.finalInspect.appearance }}</strong></div>
          <div class="field-card"><span>检测报告</span><strong class="text-yellow">待接入</strong></div>
        </div>
        <div class="metric-grid four-metrics">
          <div class="metric-box"><span>工序合格率</span><strong>{{ detail.data.statistics.passRate }}%</strong></div>
          <div class="metric-box"><span>返修率</span><strong>{{ detail.data.statistics.reworkRate }}%</strong></div>
          <div class="metric-box"><span>批次合格率</span><strong>{{ detail.data.statistics.batchPassRate }}%</strong></div>
          <div class="metric-box active"><span>Cpk</span><strong>{{ detail.data.statistics.cpk }}</strong></div>
        </div>
        <div class="record-table profile-table">
          <div class="record-head"><span>工序</span><span>设备</span><span>操作人员</span><span>检验人员</span><span>测量值</span><span>检验时间</span></div>
          <div v-for="item in detail.data.processInspects" :key="`${item.procNo}-${item.inspectTime}`" class="record-row static"><strong>{{ item.procNo }}</strong><span>{{ item.equipCode }}</span><span>{{ item.operatorNo }}</span><span>{{ item.inspectorNo }}</span><b class="ok">{{ item.inspectValue }}</b><span>{{ item.inspectTime }}</span></div>
        </div>
        <div class="dialog-footnote">ⓘ 尺寸、理化、无损、功能测试报告的数据源尚未确认，统一显示为“待接入”。</div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.dialog-mask {
  position: fixed;
  inset: 0;
  z-index: 300;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4vh 4vw;
  background: rgba(0, 4, 14, 0.76);
  backdrop-filter: blur(7px);
}

.quality-dialog {
  width: min(1120px, 92vw);
  max-height: 88vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, rgba(4, 31, 57, 0.99), rgba(1, 18, 37, 0.99));
  border: 1px solid rgba(0, 212, 255, 0.62);
  border-radius: 8px;
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.55), 0 0 28px rgba(0, 212, 255, 0.14);
}

.quality-dialog.tone-red { border-color: rgba(255, 67, 105, 0.72); }
.dialog-header { min-height: 82px; display: flex; align-items: center; gap: 16px; padding: 14px 22px; border-bottom: 1px solid rgba(0, 212, 255, 0.24); background: linear-gradient(90deg, rgba(0, 176, 224, 0.22), transparent 72%); }
.tone-red .dialog-header { background: linear-gradient(90deg, rgba(184, 31, 76, 0.42), rgba(46, 13, 40, 0.62)); border-bottom-color: rgba(255, 67, 105, 0.3); }
.dialog-icon { width: 54px; height: 54px; display: grid; place-items: center; flex: 0 0 auto; border: 1px solid rgba(0, 212, 255, 0.55); border-radius: 50%; color: #61e7ff; font-size: 25px; background: rgba(0, 212, 255, 0.08); }
.tone-red .dialog-icon { color: #ff5477; border-color: rgba(255, 84, 119, 0.5); background: rgba(255, 84, 119, 0.08); }
.dialog-title-group { flex: 1; min-width: 0; }
.dialog-eyebrow { margin-bottom: 4px; color: #75bdd7; font-family: Consolas, monospace; font-size: 11px; letter-spacing: 2px; }
.tone-red .dialog-eyebrow { color: #d58aa7; }
.dialog-title-group h2 { font-size: 26px; color: #f4fbff; letter-spacing: 1px; }
.dialog-close { width: 42px; height: 42px; border: 1px solid rgba(110, 185, 216, 0.34); border-radius: 4px; background: rgba(2, 18, 36, 0.65); color: #91bdd0; font-size: 30px; line-height: 1; cursor: pointer; }
.dialog-close:hover { color: #fff; border-color: var(--primary-blue); background: rgba(0, 212, 255, 0.14); }
.dialog-status { margin-right: 4px; padding: 5px 16px; border: 1px solid currentColor; border-radius: 16px; font-size: 12px; }
.dialog-status.success { color: var(--accent-green); }
.dialog-status.warning { color: var(--accent-yellow); }
.dialog-status.danger { color: #ff5878; }

.dialog-body { min-height: 0; overflow-y: auto; padding: 20px 22px; color: #cfe9f5; }
.field-grid { display: grid; gap: 10px; margin-bottom: 12px; }
.four-col { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.three-col { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.two-col { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.field-card { min-width: 0; padding: 13px 14px; background: rgba(4, 40, 68, 0.44); border: 1px solid rgba(31, 122, 163, 0.28); }
.field-card.accent { border-left: 3px solid #5be3ff; }
.field-card.full { margin-bottom: 12px; }
.field-card span { display: block; margin-bottom: 7px; color: #749bb4; font-size: 11px; }
.field-card strong { display: block; overflow: hidden; color: #e7f7ff; font-size: 15px; text-overflow: ellipsis; white-space: nowrap; }
.field-card strong.text-green, .text-green { color: var(--accent-green); }
.field-card strong.text-red, .text-red { color: #ff5477; }
.field-card strong.text-yellow, .text-yellow { color: var(--accent-yellow); }
.compact .field-card { padding: 11px 13px; }

.products-block, .path-block { margin: 12px 0; padding: 13px 16px; border: 1px solid rgba(31, 122, 163, 0.25); background: rgba(2, 29, 51, 0.44); }
.block-title { margin-bottom: 10px; color: #e8f8ff; font-weight: 700; }
.block-title small { margin-left: 10px; color: #6f9bb4; font-weight: 400; }
.product-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.product-chip { display: flex; justify-content: space-between; gap: 8px; padding: 10px; border: 1px solid rgba(0, 212, 255, 0.22); background: rgba(0, 72, 106, 0.22); color: #beeaf8; cursor: pointer; }
.product-chip b.ok, .record-row b.ok { color: var(--accent-green); }
.product-chip b.ng, .record-row b.ng { color: #ff5477; }

.capability-band { display: flex; align-items: center; justify-content: space-between; margin: 14px 0; padding: 16px 20px; border-left: 4px solid currentColor; background: rgba(5, 48, 75, 0.52); }
.capability-band.warning { color: #ffbd3f; }
.capability-band.danger { color: #ff5477; }
.capability-band.success { color: var(--accent-green); }
.capability-band span { display: block; color: #739bb4; font-size: 11px; }
.capability-band strong { display: block; margin: 3px 0; font-size: 21px; }
.capability-band p { color: #83a7bc; font-size: 12px; }
.cpk-value { display: flex; align-items: baseline; gap: 9px; font: 700 42px/1 Consolas, monospace; text-shadow: 0 0 14px currentColor; }
.cpk-value small { color: #739bb4; font-size: 11px; text-shadow: none; }

.metric-grid { display: grid; gap: 9px; margin: 14px 0; }
.seven-col { grid-template-columns: repeat(7, minmax(0, 1fr)); }
.four-metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.metric-box { padding: 13px 8px; text-align: center; border-top: 2px solid rgba(0, 212, 255, 0.62); background: rgba(4, 40, 68, 0.45); }
.metric-box.active { outline: 1px solid #d7f4ff; background: rgba(61, 132, 162, 0.3); }
.metric-box span { display: block; margin-bottom: 8px; color: #769eb5; font-size: 11px; }
.metric-box strong { font: 700 19px Consolas, monospace; color: #e8f9ff; }
.formula-note, .dialog-footnote { padding: 12px 16px; background: rgba(2, 42, 67, 0.4); border: 1px solid rgba(0, 212, 255, 0.18); color: #789eb4; font-size: 11px; }

.dialog-tabs { display: flex; margin: -20px -22px 18px; padding: 18px 22px 0; border-bottom: 1px solid rgba(0, 212, 255, 0.16); }
.dialog-tabs button { min-width: 250px; padding: 13px 22px; border: 1px solid rgba(0, 212, 255, 0.16); border-bottom: 2px solid transparent; background: rgba(2, 28, 51, 0.5); color: #7d9fb1; text-align: left; cursor: pointer; }
.dialog-tabs button.active { color: #e8f8ff; border-color: rgba(0, 212, 255, 0.45); border-bottom-color: #4ee5ff; background: rgba(20, 91, 121, 0.46); }
.dialog-tabs small { display: block; margin-left: 31px; color: #5d7f92; }
.latest-result { display: grid; grid-template-columns: 1.2fr 2fr 1.3fr; margin-bottom: 14px; padding: 16px 20px; border-left: 4px solid var(--accent-green); background: linear-gradient(90deg, rgba(0, 201, 142, 0.15), rgba(3, 36, 59, 0.38)); }
.latest-result > div { padding-right: 20px; border-right: 1px solid rgba(0, 212, 255, 0.12); }
.latest-result > div:last-child { border: 0; padding-left: 20px; }
.latest-result span { display: block; margin-bottom: 8px; color: #6f96aa; font-size: 11px; }
.latest-result strong { color: #e7f8ff; font-size: 16px; }
.latest-result strong.ok { color: var(--accent-green); font-size: 28px; }
.latest-result strong.ng { color: #ff5477; font-size: 28px; }

.linked-action { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin: 14px 0; padding: 12px 16px; border: 1px solid rgba(0, 212, 255, 0.2); background: rgba(2, 34, 58, 0.55); color: #759bae; font-size: 11px; }
.linked-action button { flex: 0 0 auto; padding: 8px 16px; border: 1px solid rgba(0, 212, 255, 0.55); border-radius: 4px; background: rgba(0, 139, 181, 0.28); color: #e6f9ff; font-size: 15px; cursor: pointer; }
.linked-action button:hover { background: rgba(0, 212, 255, 0.22); }
.warning-action button { border-color: rgba(255, 77, 113, 0.6); background: rgba(165, 23, 61, 0.45); }

.record-table { border: 1px solid rgba(0, 212, 255, 0.16); }
.record-head, .record-row { display: grid; grid-template-columns: 1.35fr 1.35fr .8fr 1fr .6fr 1.2fr; align-items: center; gap: 10px; min-height: 54px; padding: 0 14px; }
.record-head { background: rgba(0, 94, 130, 0.2); color: #71a0ba; font-size: 11px; }
.record-row { width: 100%; border: 0; border-top: 1px solid rgba(0, 212, 255, 0.1); background: rgba(1, 26, 47, 0.55); color: #bddce9; text-align: left; cursor: pointer; }
.record-row.static { cursor: default; }
.record-row:hover:not(.static) { background: rgba(0, 212, 255, 0.08); }
.record-row strong { color: #e8f8ff; }
.record-row b { justify-self: start; padding: 3px 10px; border: 1px solid currentColor; border-radius: 12px; }

.warning-banner { display: grid; grid-template-columns: 170px 1fr 170px; align-items: center; gap: 20px; margin-bottom: 14px; padding: 16px 20px; border-left: 4px solid #ff5878; background: rgba(116, 21, 59, 0.33); }
.warning-banner span { display: block; margin-bottom: 6px; color: #9c7990; font-size: 11px; }
.warning-banner strong { color: #ff8ea8; font: 700 18px Consolas, monospace; }
.warning-banner h3 { color: #f7e6ef; font-size: 17px; }
.warning-banner time { color: #9c91a3; font: 12px Consolas, monospace; }

.path-list { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; color: #c8e9f4; }
.path-node { width: 24px; height: 24px; display: grid; place-items: center; border-radius: 50%; background: #d89a1d; color: #102033; }
.path-list i { color: #738fa0; font-style: normal; }
.profile-table { margin-top: 14px; }

@media (max-width: 1100px) {
  .four-col, .product-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .seven-col { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
</style>
