<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { callUE } from '../utils/ue-bridge'

/* ========== Props / Emits ========== */
const props = defineProps<{
  visible: boolean
  /** UE 端推送的全产线明细数据（可为空，使用默认 mock） */
  details?: any[]
  /** 顶部异常总览（来自父组件的 anomalySummary） */
  summary?: { total: number; critical: number; warning: number; longestStay: number }
}>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'locate', line: any): void
}>()

/* ========== Tab 切换：全部 / 待关注 / 正常 ========== */
type TabKey = 'all' | 'watch' | 'normal'
const tab = ref<TabKey>('all')
const tabs: { key: TabKey; label: string; getCount: () => number }[] = [
  { key: 'all',    label: '全部',   getCount: () => props.details?.length ?? 0 },
  { key: 'watch',  label: '待关注', getCount: () => (props.details || []).filter((d: any) => (d.watchCount || 0) > 0 || d.status === 'critical' || d.status === 'warning').length },
  { key: 'normal', label: '正常',   getCount: () => (props.details || []).filter((d: any) => d.status === 'normal').length }
]
const setTab = (k: TabKey) => {
  tab.value = k
  callUE('onAnomalyDetailTab', { tab: k })
}

/* ========== 搜索 ========== */
const searchText = ref('')
watch(searchText, () => {})

/* ========== 默认 mock 数据（无 UE 推送时使用） ========== */
const MOCK_DETAILS: any[] = [
  { id:'L01', name:'功能阀组件产线',       lineKey:'valve',    status:'critical', inProcess:13, outputRate:0.9, actualTakt:541, standardTakt:540, watchCount:1, stations:[] },
  { id:'L02', name:'壳体组件装调产线',     lineKey:'final',    status:'normal',   inProcess:13, outputRate:0.9, actualTakt:543, standardTakt:540, watchCount:1, stations:[] },
  { id:'L03', name:'门筒分离组件装调产线', lineKey:'module',   status:'critical', inProcess:13, outputRate:0.9, actualTakt:544, standardTakt:540, watchCount:1, stations:[] },
  { id:'L04', name:'作动筒装调产线',       lineKey:'actuator', status:'critical', inProcess:13, outputRate:0.9, actualTakt:546, standardTakt:540, watchCount:1, stations:[] },
  { id:'L05', name:'作动器装调产线',       lineKey:'actuator', status:'paused',   inProcess:15, outputRate:0.6, actualTakt:547, standardTakt:540, watchCount:2,
    stations:[
      { id:'S01', name:'作动器整理工作站3', stationNo:'工位卡塞',  desc:'未响应',    sn:'SN-20260729-0009', stayMinutes:72, type:'anomaly' },
      { id:'S02', name:'作动器调试工作站', stationNo:'节拍滞留',  desc:'未关联 SN · 节拍滞留', sn:'',          stayMinutes:10, type:'block' }
    ]
  }
]

/* ========== 数据源 ========== */
const dataSource = computed<any[]>(() => {
  if (Array.isArray(props.details) && props.details.length) return props.details
  return MOCK_DETAILS
})

/* ========== 列表过滤 + 搜索 ========== */
const filteredList = computed<any[]>(() => {
  let list = [...dataSource.value]
  if (tab.value === 'watch') {
    list = list.filter(d => (d.watchCount || 0) > 0 || d.status === 'critical' || d.status === 'warning')
  } else if (tab.value === 'normal') {
    list = list.filter(d => d.status === 'normal')
  }
  const kw = searchText.value.trim().toLowerCase()
  if (kw) {
    list = list.filter(d =>
      String(d.name).toLowerCase().includes(kw) ||
      String(d.lineKey || '').toLowerCase().includes(kw) ||
      String(d.status || '').toLowerCase().includes(kw)
    )
  }
  return list
})

/* ========== 顶部统计卡 ========== */
const stats = computed(() => {
  const list = dataSource.value
  const totalLines = list.length
  const inProcess   = list.reduce((s, d) => s + (d.inProcess || 0), 0)
  // 整体产出速率 = 可用时间 / 实际产出 → 这里直接用平均
  const avgRate = list.length
    ? +(list.reduce((s, d) => s + (d.outputRate || 0), 0) / list.length).toFixed(1)
    : 0
  const abnormalLines = list.filter(d => d.status !== 'normal').length
  return { totalLines, inProcess, avgRate, abnormalLines }
})

/* ========== 当前下钻产线 ========== */
const selected = ref<any | null>(null)
watch(filteredList, (list) => {
  if (!list.length) { selected.value = null; return }
  if (!selected.value || !list.find(d => d.id === selected.value.id)) {
    selected.value = list[0]
  }
}, { immediate: true })

const selectRow = (line: any) => {
  selected.value = line
  callUE('onAnomalyLineRowFocus', {
    lineId:    line.id,
    lineKey:   line.lineKey,
    lineName:  line.name,
    status:    line.status
  })
}

/* ========== 关闭 / 定位 ========== */
const close = () => {
  emit('close')
  callUE('onAnomalyDetailClose', { tab: tab.value })
}
const locate = () => {
  if (!selected.value) return
  emit('locate', selected.value)
  callUE('onLineFocus', {
    lineKey:   selected.value.lineKey,
    lineName:  selected.value.name,
    source:    'anomaly-details-popup',
    status:    selected.value.status
  })
}

/* ========== 工具函数 ========== */
const statusText = (s: string) => {
  const map: Record<string, string> = {
    normal:   '正常',
    warning:  '预警',
    critical: '异常',
    pending:  '待变',
    paused:   '异常停滞'
  }
  return map[s] || s
}
const statusClass = (s: string) => `st-${s || 'normal'}`
</script>

<template>
  <Teleport to="body">
    <Transition name="popup-fade">
      <div v-if="visible" class="popup-mask" @click.self="close">
        <div class="popup-panel" role="dialog" aria-label="全产线运行与异常明细">
          <!-- 头部 -->
          <header class="popup-header">
            <div class="title-block">
              <div class="en-caption">ALL PRODUCTION LINES</div>
              <h2 class="cn-title">全产线运行与异常明细</h2>
              <div class="subtitle">先比较五条产线，再下钻当前产线的工位、产品和责任信息</div>
            </div>
            <button class="close-btn" @click="close" aria-label="关闭">×</button>
          </header>

          <!-- 工具栏：搜索 + Tab -->
          <div class="toolbar">
            <div class="search-wrap">
              <span class="search-icon">⌕</span>
              <input
                v-model="searchText"
                class="search-input"
                type="text"
                placeholder="查找产线或运行状态"
              />
            </div>
            <div class="tab-group">
              <button
                v-for="t in tabs"
                :key="t.key"
                class="tab"
                :class="{ active: tab === t.key }"
                @click="setTab(t.key)"
              >
                <span class="tab-label">{{ t.label }}</span>
                <span class="tab-count">{{ t.getCount() }}</span>
              </button>
            </div>
          </div>

          <!-- 顶部统计卡 -->
          <div class="stats-row">
            <div class="stat-card">
              <div class="stat-label">产线总数</div>
              <div class="stat-value-row">
                <span class="stat-value">{{ stats.totalLines }}</span>
                <span class="stat-unit">条</span>
              </div>
              <div class="stat-tip">全后位数</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">在制品数</div>
              <div class="stat-value-row">
                <span class="stat-value">{{ stats.inProcess }}</span>
                <span class="stat-unit">件</span>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-label">整体产出速率</div>
              <div class="stat-value-row">
                <span class="stat-value">{{ stats.avgRate }}</span>
                <span class="stat-unit">件/时</span>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-label">异常影响产线</div>
              <div class="stat-value-row">
                <span class="stat-value" :class="stats.abnormalLines > 0 ? 'critical' : ''">{{ stats.abnormalLines }}</span>
                <span class="stat-unit">条</span>
              </div>
            </div>
          </div>

          <!-- 主体：左表格 + 右详情 -->
          <div class="body-grid">
            <!-- 左侧产线对比表 -->
            <div class="line-table">
              <div class="lt-head">
                <div class="col-line">产线 / 状态</div>
                <div class="col-num">在制</div>
                <div class="col-num">产出速率</div>
                <div class="col-takt">实际 / 标准节拍</div>
                <div class="col-watch">待关注</div>
              </div>
              <div class="lt-body">
                <div
                  v-for="line in filteredList"
                  :key="line.id"
                  class="lt-row"
                  :class="{ active: selected && selected.id === line.id }"
                  @click="selectRow(line)"
                >
                  <div class="col-line">
                    <div class="line-name">{{ line.name }}</div>
                    <div :class="['line-status', statusClass(line.status)]">{{ statusText(line.status) }}</div>
                  </div>
                  <div class="col-num">{{ line.inProcess }}</div>
                  <div class="col-num">
                    <span class="rate-val">{{ line.outputRate }}</span>
                    <span class="rate-unit">件/时</span>
                  </div>
                  <div class="col-takt">
                    <span class="takt-actual">{{ line.actualTakt }}</span>
                    <span class="takt-sep"> / </span>
                    <span class="takt-std">{{ line.standardTakt }}</span>
                    <span class="takt-unit">秒</span>
                  </div>
                  <div class="col-watch">
                    <span class="watch-num">{{ line.watchCount || 0 }}</span>
                  </div>
                </div>
                <div v-if="!filteredList.length" class="empty-row">没有匹配的产线</div>
              </div>
            </div>

            <!-- 右侧详情 -->
            <div class="detail-panel">
              <template v-if="selected">
                <div class="dp-head">
                  <div class="dp-label">当前下钻产线</div>
                  <div class="dp-name-row">
                    <span class="dp-name">{{ selected.name }}</span>
                    <span :class="['dp-badge', statusClass(selected.status)]">{{ statusText(selected.status) }}</span>
                  </div>
                </div>

                <div class="dp-metrics">
                  <div class="dp-metric">
                    <div class="m-label">在制</div>
                    <div class="m-value-row">
                      <span class="m-value">{{ selected.inProcess }}</span>
                      <span class="m-unit">件</span>
                    </div>
                  </div>
                  <div class="dp-metric">
                    <div class="m-label">产出速率</div>
                    <div class="m-value-row">
                      <span class="m-value">{{ selected.outputRate }}</span>
                      <span class="m-unit">件/时</span>
                    </div>
                  </div>
                  <div class="dp-metric">
                    <div class="m-label">节拍</div>
                    <div class="m-value-row">
                      <span class="m-value">{{ selected.actualTakt }}</span>
                      <span class="m-unit">秒</span>
                    </div>
                  </div>
                </div>

                <div class="dp-records">
                  <div class="rec-head">
                    <span class="rec-title">异常、拥堵与滞留记录</span>
                    <span class="rec-count">{{ (selected.stations || []).length }} 条</span>
                  </div>
                  <div class="rec-list">
                    <div
                      v-for="st in (selected.stations || [])"
                      :key="st.id"
                      class="rec-item"
                    >
                      <div class="rec-pin">📍</div>
                      <div class="rec-main">
                        <div class="rec-name">{{ st.name }}</div>
                        <div class="rec-meta">
                          <span v-if="st.sn" class="rec-sn">{{ st.sn }} · </span>
                          <span class="rec-station">{{ st.stationNo }}</span>
                        </div>
                        <div class="rec-desc">{{ st.desc }}</div>
                      </div>
                      <div class="rec-stay">
                        <span class="stay-num">{{ st.stayMinutes }}</span>
                        <span class="stay-unit">分</span>
                      </div>
                    </div>
                    <div v-if="!(selected.stations || []).length" class="rec-empty">该产线暂无明细</div>
                  </div>
                </div>

                <button class="locate-btn" @click="locate">
                  <span class="locate-icon">◎</span>
                  定位到该产线场景
                </button>
              </template>
              <div v-else class="dp-empty">请从左侧选择产线查看详情</div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* ============== 弹层遮罩 ============== */
.popup-mask {
  position: fixed;
  inset: 0;
  background: rgba(2, 8, 18, 0.78);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9000;
  padding: 24px;
}

.popup-panel {
  width: min(1280px, 96vw);
  max-height: 92vh;
  display: flex;
  flex-direction: column;
  background:
    linear-gradient(180deg, rgba(0, 40, 80, 0.92) 0%, rgba(0, 18, 38, 0.96) 100%);
  border: 1px solid rgba(0, 212, 255, 0.4);
  box-shadow:
    0 0 0 1px rgba(0, 212, 255, 0.15) inset,
    0 0 32px rgba(0, 180, 255, 0.25),
    0 24px 60px rgba(0, 0, 0, 0.6);
  border-radius: 4px;
  overflow: hidden;
  position: relative;
}
.popup-panel::before,
.popup-panel::after {
  content: '';
  position: absolute;
  width: 14px; height: 14px;
  border: 1.5px solid var(--primary-blue);
  pointer-events: none;
}
.popup-panel::before { top: 0; left: 0; border-right: none; border-bottom: none; }
.popup-panel::after  { bottom: 0; right: 0; border-left: none; border-top: none; }

/* ============== 头部 ============== */
.popup-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 18px 28px 14px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.25);
  background: linear-gradient(90deg, rgba(0, 60, 110, 0.45) 0%, rgba(0, 20, 45, 0.0) 100%);
}
.title-block { display: flex; flex-direction: column; gap: 4px; }
.en-caption {
  font-size: 11px;
  letter-spacing: 3px;
  color: var(--primary-blue);
  font-weight: 600;
}
.cn-title {
  font-size: 24px;
  font-weight: 700;
  color: #fff;
  margin: 0;
  text-shadow: 0 0 12px rgba(0, 212, 255, 0.35);
}
.subtitle {
  font-size: 12px;
  color: var(--text-secondary);
}
.close-btn {
  width: 32px; height: 32px;
  background: rgba(0, 20, 45, 0.7);
  border: 1px solid rgba(0, 212, 255, 0.3);
  color: var(--text-secondary);
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
  transition: all 0.2s;
}
.close-btn:hover { background: rgba(0, 212, 255, 0.2); color: var(--primary-blue); }

/* ============== 工具栏 ============== */
.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 28px;
}
.search-wrap {
  position: relative;
  flex: 1 1 240px;
  min-width: 200px;
  max-width: 360px;
}
.search-icon {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--primary-blue);
  font-size: 14px;
}
.search-input {
  width: 100%;
  padding: 6px 10px 6px 30px;
  background: rgba(0, 20, 45, 0.7);
  border: 1px solid rgba(0, 212, 255, 0.3);
  color: var(--text-primary);
  font-size: 12px;
  outline: none;
}
.search-input:focus { border-color: var(--primary-blue); }
.tab-group { display: flex; gap: 6px; }
.tab {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 16px;
  background: transparent;
  border: 1px solid rgba(0, 212, 255, 0.25);
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
}
.tab.active {
  background: rgba(0, 90, 160, 0.55);
  color: #fff;
  border-color: var(--primary-blue);
}
.tab-count {
  font-family: 'Consolas', monospace;
  font-weight: 700;
  color: var(--primary-blue);
}
.tab.active .tab-count { color: #fff; }

/* ============== 统计卡 ============== */
.stats-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  padding: 0 28px 12px;
}
.stat-card {
  padding: 10px 14px;
  background: rgba(0, 30, 60, 0.45);
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-left: 2px solid var(--primary-blue);
  position: relative;
}
.stat-label {
  font-size: 11px;
  color: var(--text-secondary);
  margin-bottom: 4px;
}
.stat-value-row {
  display: flex;
  align-items: baseline;
  gap: 4px;
}
.stat-value {
  font-size: 24px;
  font-weight: 700;
  color: #fff;
  font-family: 'Consolas', monospace;
  text-shadow: 0 0 8px rgba(0, 212, 255, 0.4);
}
.stat-value.critical {
  color: var(--accent-red, #ff5050);
  text-shadow: 0 0 8px rgba(255, 80, 80, 0.5);
}
.stat-unit { font-size: 12px; color: var(--text-secondary); }
.stat-tip {
  font-size: 10px;
  color: var(--text-secondary);
  margin-top: 3px;
  opacity: 0.7;
}

/* ============== 主体两栏 ============== */
.body-grid {
  display: grid;
  grid-template-columns: 1fr 360px;
  gap: 12px;
  padding: 0 28px 20px;
  min-height: 0;
  flex: 1;
}

/* ---------- 左侧产线对比表 ---------- */
.line-table {
  display: flex;
  flex-direction: column;
  background: rgba(0, 20, 45, 0.4);
  border: 1px solid rgba(0, 212, 255, 0.2);
  overflow: hidden;
  min-height: 0;
}
.lt-head, .lt-row {
  display: grid;
  grid-template-columns: 1.6fr 70px 110px 170px 70px;
  align-items: center;
  padding: 0 14px;
  font-size: 12px;
}
.lt-head {
  height: 36px;
  background: rgba(0, 50, 100, 0.55);
  color: var(--text-secondary);
  border-bottom: 1px solid rgba(0, 212, 255, 0.25);
  font-weight: 600;
}
.col-num, .col-watch { text-align: center; font-family: 'Consolas', monospace; }
.col-takt { text-align: right; font-family: 'Consolas', monospace; }
.lt-body { flex: 1; overflow-y: auto; min-height: 0; }
.lt-row {
  height: 64px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.08);
  cursor: pointer;
  transition: background 0.15s;
}
.lt-row:hover { background: rgba(0, 90, 160, 0.25); }
.lt-row.active {
  background: rgba(0, 130, 200, 0.35);
  box-shadow: inset 3px 0 0 var(--primary-blue);
}
.col-line { min-width: 0; }
.line-name {
  color: #fff;
  font-weight: 600;
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.line-status {
  display: inline-block;
  margin-top: 3px;
  padding: 1px 6px;
  font-size: 10px;
  border-radius: 2px;
  background: rgba(0, 255, 136, 0.15);
  color: var(--accent-green);
  border: 1px solid rgba(0, 255, 136, 0.35);
}
.line-status.st-critical { background: rgba(255, 80, 80, 0.15); color: #ff5050; border-color: rgba(255, 80, 80, 0.4); }
.line-status.st-warning  { background: rgba(255, 184, 77, 0.15); color: #ffb84d; border-color: rgba(255, 184, 77, 0.4); }
.line-status.st-pending  { background: rgba(255, 184, 77, 0.12); color: #ffb84d; border-color: rgba(255, 184, 77, 0.35); }
.line-status.st-paused   { background: rgba(255, 80, 80, 0.18); color: #ff6060; border-color: rgba(255, 80, 80, 0.5); }

.rate-val { color: #fff; font-size: 14px; font-weight: 600; }
.rate-unit { font-size: 10px; color: var(--text-secondary); margin-left: 2px; }
.takt-actual { color: #ffb84d; font-size: 14px; font-weight: 700; }
.takt-std    { color: #4ade80; font-size: 14px; }
.takt-sep, .takt-unit { color: var(--text-secondary); font-size: 11px; }
.watch-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 8px;
  border-radius: 12px;
  background: rgba(0, 212, 255, 0.18);
  color: var(--primary-blue);
  font-weight: 700;
  font-size: 13px;
  border: 1px solid rgba(0, 212, 255, 0.4);
}
.empty-row {
  padding: 40px 0;
  text-align: center;
  color: var(--text-secondary);
  font-size: 13px;
}

/* ---------- 右侧详情 ---------- */
.detail-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  background: rgba(0, 20, 45, 0.5);
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-radius: 2px;
  min-height: 0;
  overflow-y: auto;
}
.dp-head {
  padding-bottom: 10px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
}
.dp-label { font-size: 11px; color: var(--text-secondary); margin-bottom: 4px; }
.dp-name-row { display: flex; align-items: center; gap: 8px; }
.dp-name {
  font-size: 16px;
  color: #fff;
  font-weight: 700;
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dp-badge {
  display: inline-block;
  padding: 2px 8px;
  font-size: 11px;
  border-radius: 2px;
  background: rgba(255, 80, 80, 0.18);
  color: #ff6060;
  border: 1px solid rgba(255, 80, 80, 0.45);
  flex-shrink: 0;
}
.dp-badge.st-critical { background: rgba(255, 80, 80, 0.18); color: #ff6060; border-color: rgba(255, 80, 80, 0.45); }
.dp-badge.st-warning  { background: rgba(255, 184, 77, 0.18); color: #ffb84d; border-color: rgba(255, 184, 77, 0.45); }
.dp-badge.st-normal   { background: rgba(0, 255, 136, 0.18); color: var(--accent-green); border-color: rgba(0, 255, 136, 0.45); }
.dp-badge.st-paused   { background: rgba(255, 80, 80, 0.22); color: #ff7070; border-color: rgba(255, 80, 80, 0.55); }

.dp-metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.dp-metric {
  padding: 8px 10px;
  background: rgba(0, 30, 60, 0.4);
  border-left: 2px solid var(--primary-blue);
}
.m-label { font-size: 11px; color: var(--text-secondary); margin-bottom: 3px; }
.m-value-row { display: flex; align-items: baseline; gap: 4px; }
.m-value {
  font-family: 'Consolas', monospace;
  font-size: 18px;
  font-weight: 700;
  color: #fff;
  text-shadow: 0 0 6px rgba(0, 212, 255, 0.35);
}
.m-unit { font-size: 11px; color: var(--text-secondary); }

.dp-records {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 4px;
}
.rec-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 0 2px;
}
.rec-title {
  font-size: 12px;
  color: var(--primary-blue);
  font-weight: 600;
}
.rec-count { font-size: 11px; color: var(--text-secondary); }
.rec-list { display: flex; flex-direction: column; gap: 6px; }
.rec-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: linear-gradient(90deg, rgba(255, 80, 80, 0.12) 0%, rgba(40, 10, 15, 0.0) 100%);
  border: 1px solid rgba(255, 80, 80, 0.4);
  border-left: 3px solid #ff5050;
}
.rec-pin { font-size: 14px; flex-shrink: 0; }
.rec-main { flex: 1; min-width: 0; }
.rec-name {
  color: #fff;
  font-weight: 600;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rec-meta {
  font-size: 10px;
  color: var(--text-secondary);
  margin-top: 1px;
}
.rec-sn { color: #ffb84d; }
.rec-station { color: #ff9090; }
.rec-desc {
  font-size: 10px;
  color: var(--text-secondary);
  margin-top: 2px;
}
.rec-stay {
  font-family: 'Consolas', monospace;
  display: flex;
  align-items: baseline;
  flex-shrink: 0;
}
.stay-num {
  font-size: 22px;
  font-weight: 700;
  color: #ff5050;
  text-shadow: 0 0 8px rgba(255, 80, 80, 0.5);
}
.stay-unit { font-size: 11px; color: #ff9090; margin-left: 2px; }
.rec-empty {
  padding: 16px 0;
  text-align: center;
  color: var(--text-secondary);
  font-size: 11px;
}

.locate-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px 0;
  background: linear-gradient(90deg, rgba(0, 130, 200, 0.6) 0%, rgba(0, 80, 160, 0.6) 100%);
  border: 1px solid var(--primary-blue);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  letter-spacing: 1px;
  transition: all 0.2s;
  margin-top: 4px;
}
.locate-btn:hover {
  background: linear-gradient(90deg, rgba(0, 160, 240, 0.7) 0%, rgba(0, 110, 190, 0.7) 100%);
  box-shadow: 0 0 12px rgba(0, 212, 255, 0.5);
}
.locate-icon { font-size: 14px; }

.dp-empty {
  padding: 60px 0;
  text-align: center;
  color: var(--text-secondary);
  font-size: 12px;
}

/* ============== 过渡 ============== */
.popup-fade-enter-active, .popup-fade-leave-active { transition: opacity 0.2s ease; }
.popup-fade-enter-from, .popup-fade-leave-to { opacity: 0; }
</style>
