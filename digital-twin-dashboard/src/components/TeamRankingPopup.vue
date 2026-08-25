<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { callUE } from '../utils/ue-bridge'

/* ========== Props / Emits ========== */
const props = defineProps<{
  visible: boolean
  /** 已有的 TOP 3 数据（来自父组件的 teamTop3） */
  top3?: any[]
  /** UE 端推送的完整排名数据（可为空，使用默认 mock） */
  fullRanking?: any[]
}>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'locate', team: any): void
}>()

/* ========== 维度切换：日 / 周 / 月 ========== */
type RankDim = 'day' | 'week' | 'month'
const dim = ref<RankDim>('day')
const dims: { key: RankDim; label: string }[] = [
  { key: 'day',   label: '日排名' },
  { key: 'week',  label: '周排名' },
  { key: 'month', label: '月排名' }
]
const setDim = (d: RankDim) => {
  dim.value = d
  callUE('onTeamRankDimChange', { dim: d })
}

/* ========== 工具栏：搜索 / 筛选 / 排序 ========== */
const searchText = ref('')
const lineFilter  = ref('all')   // all / prep / valve / ...
const shiftFilter = ref('all')   // all / 白班 / 中班 / 夜班
const sortBy      = ref('score') // score / perCapita / timeUtil / skillMatch / qualityRate

const resetFilter = () => {
  searchText.value = ''
  lineFilter.value = 'all'
  shiftFilter.value = 'all'
  sortBy.value = 'score'
}

const LINE_OPTIONS = [
  { value: 'all',      label: '全部产线' },
  { value: 'prep',     label: '生产准备单元' },
  { value: 'valve',    label: '功能阀装配单元' },
  { value: 'module',   label: '模块组件装配单元' },
  { value: 'ctrl',     label: '控制模块装配单元' },
  { value: 'actuator', label: '作动筒装配单元' },
  { value: 'final',    label: '总装单元' },
  { value: 'organize', label: '整理单元' },
  { value: 'debug',    label: '调试单元' }
]
const SHIFT_OPTIONS = [
  { value: 'all',   label: '全部班次' },
  { value: '白班',  label: '白班' },
  { value: '中班',  label: '中班' },
  { value: '夜班',  label: '夜班' }
]
const SORT_OPTIONS = [
  { value: 'score',       label: '综合排名' },
  { value: 'perCapita',   label: '人均产出' },
  { value: 'timeUtil',    label: '工时利用率' },
  { value: 'skillMatch',  label: '技能匹配度' },
  { value: 'qualityRate', label: '质量合格率' }
]

/* ========== 默认 mock 数据（无 UE 推送时使用） ========== */
const MOCK_FULL: any[] = [
  { rank:1, name:'作动器装调产线班组', lineName:'作动器装调产线', lineKey:'actuator', workerId:'演示员工27', shift:'中班', perCapita:0.3, timeUtil:94.6, skillMatch:62.5, qualityRate:100.0, score:42.9, teamLeader:'演示员工27', attendance:14, headcount:14 },
  { rank:2, name:'作动筒装调产线班组', lineName:'作动筒装调产线', lineKey:'actuator', workerId:'演示员工23', shift:'白班', perCapita:1.3, timeUtil:86.1, skillMatch:66.7, qualityRate:85.7,  score:40,   teamLeader:'演示员工23', attendance:13, headcount:14 },
  { rank:3, name:'门筒分离组件装调产线班组', lineName:'门筒分离组件装调产线', lineKey:'module', workerId:'演示员工14', shift:'夜班', perCapita:0.7, timeUtil:83.6, skillMatch:60.0, qualityRate:85.7,  score:38.3, teamLeader:'演示员工14', attendance:12, headcount:14 },
  { rank:4, name:'壳体组件装调产线班组', lineName:'壳体组件装调产线', lineKey:'final', workerId:'演示员工05', shift:'中班', perCapita:0.6, timeUtil:79.1, skillMatch:80.0, qualityRate:87.5,  score:36.2, teamLeader:'演示员工05', attendance:13, headcount:14 },
  { rank:5, name:'功能阀组件产线班组', lineName:'功能阀组件产线', lineKey:'valve', workerId:'演示员工01', shift:'白班', perCapita:1.3, timeUtil:72.6, skillMatch:66.7, qualityRate:88.9,  score:34,   teamLeader:'演示员工01', attendance:12, headcount:14 }
]

/* ========== 完整数据源（优先 UE 推送，否则 mock） ========== */
const fullData = computed<any[]>(() => {
  if (Array.isArray(props.fullRanking) && props.fullRanking.length) return props.fullRanking
  return MOCK_FULL
})

/* ========== 过滤 + 排序 ========== */
const filteredList = computed<any[]>(() => {
  let list = [...fullData.value]
  if (searchText.value.trim()) {
    const kw = searchText.value.trim().toLowerCase()
    list = list.filter(t =>
      String(t.name).toLowerCase().includes(kw) ||
      String(t.lineName || '').toLowerCase().includes(kw) ||
      String(t.workerId || '').toLowerCase().includes(kw)
    )
  }
  if (lineFilter.value !== 'all') {
    list = list.filter(t => t.lineKey === lineFilter.value)
  }
  if (shiftFilter.value !== 'all') {
    list = list.filter(t => t.shift === shiftFilter.value)
  }
  list.sort((a, b) => (b[sortBy.value] || 0) - (a[sortBy.value] || 0))
  return list.map((t, i) => ({ ...t, rank: i + 1 }))
})

/* ========== 顶部统计卡片 ========== */
const stats = computed(() => {
  const list = filteredList.value
  const n = list.length || 1
  const avg = (key: string) =>
    list.length ? +(list.reduce((s, t) => s + (t[key] || 0), 0) / n).toFixed(1) : 0
  return {
    count:      list.length,
    perCapita:  avg('perCapita'),
    timeUtil:   avg('timeUtil'),
    qualityRate:avg('qualityRate')
  }
})

/* ========== 当前查看者（默认选中排名 1，可点击切换） ========== */
const selected = ref<any | null>(null)
watch(filteredList, (list) => {
  if (!list.length) { selected.value = null; return }
  if (!selected.value || !list.find(t => t.workerId === selected.value.workerId)) {
    selected.value = list[0]
  }
}, { immediate: true })

const selectRow = (team: any) => {
  selected.value = team
  callUE('onTeamRankRowFocus', {
    rank: team.rank,
    name: team.name,
    lineKey: team.lineKey,
    workerId: team.workerId
  })
}

/* ========== 关闭 / 定位 ========== */
const close = () => {
  emit('close')
  callUE('onTeamRankClose', { dim: dim.value })
}
const locate = () => {
  if (!selected.value) return
  emit('locate', selected.value)
  callUE('onLineFocus', {
    lineKey:   selected.value.lineKey,
    lineName:  selected.value.lineName,
    source:    'team-ranking-popup',
    teamName:  selected.value.name,
    workerId:  selected.value.workerId
  })
}

/* ========== 工具函数 ========== */
const fmtPct = (v: number) => `${(v || 0).toFixed(1)}%`
const fmtNum = (v: number) => (v || 0).toFixed(1)
</script>

<template>
  <Teleport to="body">
    <Transition name="popup-fade">
      <div v-if="visible" class="popup-mask" @click.self="close">
        <div class="popup-panel" role="dialog" aria-label="生产班组绩效排名">
          <!-- 头部 -->
          <header class="popup-header">
            <div class="title-block">
              <div class="en-caption">TEAM PERFORMANCE ANALYSIS</div>
              <h2 class="cn-title">生产班组绩效排名</h2>
              <div class="subtitle">人均产出、工时利用率、技能匹配度与质量结果透明对照</div>
            </div>
            <button class="close-btn" @click="close" aria-label="关闭">×</button>
          </header>

          <!-- 维度 Tab -->
          <div class="dim-tabs">
            <button
              v-for="d in dims"
              :key="d.key"
              class="dim-tab"
              :class="{ active: dim === d.key }"
              @click="setDim(d.key)"
            >{{ d.label }}</button>
            <div class="dim-tip">当前为演示数据，正式排名口径待接口确认</div>
          </div>

          <!-- 工具栏 -->
          <div class="toolbar">
            <div class="search-wrap">
              <span class="search-icon">⌕</span>
              <input
                v-model="searchText"
                class="search-input"
                type="text"
                placeholder="查找班组、产线、班组长"
              />
            </div>
            <div class="filter-group">
              <label class="filter-label">产线</label>
              <select v-model="lineFilter" class="filter-select">
                <option v-for="o in LINE_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</option>
              </select>
            </div>
            <div class="filter-group">
              <label class="filter-label">班次</label>
              <select v-model="shiftFilter" class="filter-select">
                <option v-for="o in SHIFT_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</option>
              </select>
            </div>
            <div class="filter-group">
              <label class="filter-label">排序</label>
              <select v-model="sortBy" class="filter-select">
                <option v-for="o in SORT_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</option>
              </select>
            </div>
            <button class="reset-btn" @click="resetFilter">
              <span class="reset-icon">↻</span>重置
            </button>
          </div>

          <!-- 统计卡片 -->
          <div class="stats-row">
            <div class="stat-card">
              <div class="stat-label">筛选结果</div>
              <div class="stat-value-row">
                <span class="stat-value">{{ stats.count }}</span>
                <span class="stat-unit">个班组</span>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-label">平均人均产出</div>
              <div class="stat-value-row">
                <span class="stat-value">{{ fmtNum(stats.perCapita) }}</span>
                <span class="stat-unit">件/人</span>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-label">平均工时利用率</div>
              <div class="stat-value-row">
                <span class="stat-value">{{ fmtNum(stats.timeUtil) }}</span>
                <span class="stat-unit">%</span>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-label">平均质量合格率</div>
              <div class="stat-value-row">
                <span class="stat-value">{{ fmtNum(stats.qualityRate) }}</span>
                <span class="stat-unit">%</span>
              </div>
            </div>
          </div>

          <!-- 主体：左表格 + 右详情 -->
          <div class="body-grid">
            <!-- 左侧排名表 -->
            <div class="rank-table">
              <div class="rt-head">
                <div class="col-rank">排名</div>
                <div class="col-team">班组/产线</div>
                <div class="col-shift">班次</div>
                <div class="col-num">人均产出</div>
                <div class="col-num">工时利用率</div>
                <div class="col-num">技能匹配度</div>
                <div class="col-num">质量合格率</div>
                <div class="col-score">得分</div>
              </div>
              <div class="rt-body">
                <div
                  v-for="team in filteredList"
                  :key="team.workerId"
                  class="rt-row"
                  :class="{ active: selected && selected.workerId === team.workerId }"
                  @click="selectRow(team)"
                >
                  <div class="col-rank">
                    <span class="rank-num" :class="`r-${team.rank}`">{{ String(team.rank).padStart(2,'0') }}</span>
                  </div>
                  <div class="col-team">
                    <div class="team-name">{{ team.name }}</div>
                    <div class="team-line">{{ team.lineName }} · {{ team.workerId }}</div>
                  </div>
                  <div class="col-shift">{{ team.shift }}</div>
                  <div class="col-num">{{ fmtNum(team.perCapita) }}</div>
                  <div class="col-num">{{ fmtPct(team.timeUtil) }}</div>
                  <div class="col-num">{{ fmtPct(team.skillMatch) }}</div>
                  <div class="col-num">{{ fmtPct(team.qualityRate) }}</div>
                  <div class="col-score">{{ fmtNum(team.score) }}</div>
                </div>
                <div v-if="!filteredList.length" class="empty-row">没有匹配的班组数据</div>
              </div>
            </div>

            <!-- 右侧详情 -->
            <div class="detail-panel">
              <template v-if="selected">
                <div class="dp-row">
                  <div class="dp-col">
                    <div class="dp-label">当前查看者</div>
                    <div class="dp-name">{{ selected.name }}</div>
                    <div class="dp-sub">{{ selected.lineName }} · {{ selected.shift }}</div>
                  </div>
                  <div class="dp-col dp-rank">
                    <div class="dp-label">综合排名</div>
                    <div class="dp-rank-row">
                      <span class="dp-rank-num">{{ selected.rank }}</span>
                      <span class="dp-rank-total">/ {{ filteredList.length || 5 }}</span>
                    </div>
                  </div>
                </div>

                <div class="dp-metrics">
                  <div class="dp-metric">
                    <div class="m-label">人均产出</div>
                    <div class="m-value-row">
                      <span class="m-value">{{ fmtNum(selected.perCapita) }}</span>
                      <span class="m-unit">件/人</span>
                    </div>
                    <div class="m-tip">4 件合格产出 ÷ 14 人实际出勤</div>
                  </div>
                  <div class="dp-metric">
                    <div class="m-label">工时利用率</div>
                    <div class="m-value-row">
                      <span class="m-value">{{ fmtPct(selected.timeUtil) }}</span>
                    </div>
                    <div class="m-tip">106h 有效作业 ÷ 112h 出勤工时</div>
                  </div>
                  <div class="dp-metric">
                    <div class="m-label">技能匹配度</div>
                    <div class="m-value-row">
                      <span class="m-value">{{ fmtPct(selected.skillMatch) }}</span>
                    </div>
                    <div class="m-tip">5 人满足要求 ÷ 8 个技能岗位</div>
                  </div>
                  <div class="dp-metric">
                    <div class="m-label">产品合格率</div>
                    <div class="m-value-row">
                      <span class="m-value">{{ fmtPct(selected.qualityRate) }}</span>
                    </div>
                    <div class="m-tip">质量结果来自当前统计周期内的合格产出记录</div>
                  </div>
                </div>

                <div class="dp-meta">
                  <div class="meta-item">
                    <div class="meta-label">班组长</div>
                    <div class="meta-value">{{ selected.teamLeader || selected.workerId }}</div>
                  </div>
                  <div class="meta-item">
                    <div class="meta-label">出勤/编制</div>
                    <div class="meta-value">{{ selected.attendance || 0 }} / {{ selected.headcount || 0 }} 人</div>
                  </div>
                  <div class="meta-item">
                    <div class="meta-label">综合得分</div>
                    <div class="meta-value score">{{ fmtNum(selected.score) }} 分</div>
                  </div>
                </div>

                <div class="dp-note">
                  <span class="note-icon">ⓘ</span>
                  当前综合排名示例口径：人均产出 55% + 工时利用率 45%。技能匹配度和质量合格率独立展示，不计入末梢权重。
                </div>

                <button class="locate-btn" @click="locate">
                  <span class="locate-icon">◎</span>
                  定位到该班组产线
                </button>
              </template>
              <div v-else class="dp-empty">请从左侧选择班组查看详情</div>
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

/* ============== 维度 Tab ============== */
.dim-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 28px 0;
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
}
.dim-tab {
  padding: 6px 18px;
  background: transparent;
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-bottom: none;
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
  position: relative;
  top: 1px;
}
.dim-tab.active {
  background: rgba(0, 90, 160, 0.55);
  color: #fff;
  border-color: var(--primary-blue);
}
.dim-tip {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-secondary);
  opacity: 0.7;
  padding-bottom: 6px;
}

/* ============== 工具栏 ============== */
.toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 28px;
  flex-wrap: wrap;
}
.search-wrap {
  position: relative;
  flex: 1 1 240px;
  min-width: 200px;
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

.filter-group {
  display: flex;
  align-items: center;
  gap: 4px;
}
.filter-label {
  font-size: 11px;
  color: var(--text-secondary);
}
.filter-select {
  padding: 5px 8px;
  background: rgba(0, 20, 45, 0.7);
  border: 1px solid rgba(0, 212, 255, 0.3);
  color: var(--text-primary);
  font-size: 12px;
  outline: none;
  cursor: pointer;
}
.filter-select option { background: #0a1a30; color: #fff; }
.reset-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 5px 12px;
  background: rgba(0, 20, 45, 0.7);
  border: 1px solid rgba(0, 212, 255, 0.3);
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
}
.reset-btn:hover { background: rgba(0, 212, 255, 0.18); color: var(--primary-blue); }
.reset-icon { font-size: 14px; }

/* ============== 统计卡片 ============== */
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
.stat-unit { font-size: 12px; color: var(--text-secondary); }

/* ============== 主体两栏 ============== */
.body-grid {
  display: grid;
  grid-template-columns: 1fr 320px;
  gap: 12px;
  padding: 0 28px 20px;
  min-height: 0;
  flex: 1;
}

/* ---------- 左侧表格 ---------- */
.rank-table {
  display: flex;
  flex-direction: column;
  background: rgba(0, 20, 45, 0.4);
  border: 1px solid rgba(0, 212, 255, 0.2);
  overflow: hidden;
  min-height: 0;
}
.rt-head, .rt-row {
  display: grid;
  grid-template-columns: 56px 1.7fr 60px 90px 90px 90px 90px 70px;
  align-items: center;
  padding: 0 12px;
  font-size: 12px;
}
.rt-head {
  height: 36px;
  background: rgba(0, 50, 100, 0.55);
  color: var(--text-secondary);
  border-bottom: 1px solid rgba(0, 212, 255, 0.25);
  font-weight: 600;
}
.col-num, .col-score { text-align: right; font-family: 'Consolas', monospace; }
.col-shift { text-align: center; }
.rt-body {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}
.rt-row {
  height: 60px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.08);
  cursor: pointer;
  transition: background 0.15s;
}
.rt-row:hover { background: rgba(0, 90, 160, 0.25); }
.rt-row.active {
  background: rgba(0, 130, 200, 0.35);
  box-shadow: inset 3px 0 0 var(--primary-blue);
}
.rank-num {
  font-family: 'Consolas', monospace;
  font-size: 18px;
  font-weight: 700;
  color: var(--text-secondary);
}
.rank-num.r-1 { color: #ffb84d; }
.rank-num.r-2 { color: #c0c0c0; }
.rank-num.r-3 { color: #cd7f32; }
.col-team { min-width: 0; }
.team-name {
  color: #fff;
  font-weight: 600;
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.team-line {
  color: var(--text-secondary);
  font-size: 11px;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.col-score {
  color: #4ade80;
  font-size: 16px;
  font-weight: 700;
  text-shadow: 0 0 6px rgba(74, 222, 128, 0.4);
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
.dp-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding-bottom: 10px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
}
.dp-col { flex: 1; min-width: 0; }
.dp-col.dp-rank { flex: 0 0 auto; text-align: right; }
.dp-label {
  font-size: 11px;
  color: var(--text-secondary);
  margin-bottom: 3px;
}
.dp-name {
  font-size: 16px;
  color: #fff;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dp-sub {
  font-size: 11px;
  color: var(--text-secondary);
  margin-top: 2px;
}
.dp-rank-num {
  font-family: 'Consolas', monospace;
  font-size: 28px;
  color: var(--primary-blue);
  font-weight: 700;
  text-shadow: 0 0 10px rgba(0, 212, 255, 0.5);
}
.dp-rank-total {
  font-size: 13px;
  color: var(--text-secondary);
  font-family: 'Consolas', monospace;
}

.dp-metrics {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dp-metric {
  padding: 8px 10px;
  background: rgba(0, 30, 60, 0.4);
  border-left: 2px solid var(--primary-blue);
}
.m-label {
  font-size: 11px;
  color: var(--text-secondary);
  margin-bottom: 3px;
}
.m-value-row {
  display: flex;
  align-items: baseline;
  gap: 4px;
}
.m-value {
  font-family: 'Consolas', monospace;
  font-size: 18px;
  font-weight: 700;
  color: #fff;
  text-shadow: 0 0 6px rgba(0, 212, 255, 0.35);
}
.m-unit { font-size: 11px; color: var(--text-secondary); }
.m-tip {
  font-size: 10px;
  color: var(--text-secondary);
  opacity: 0.75;
  margin-top: 3px;
}

.dp-meta {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  padding: 10px 0;
  border-top: 1px solid rgba(0, 212, 255, 0.15);
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
}
.meta-item { text-align: center; }
.meta-label { font-size: 10px; color: var(--text-secondary); margin-bottom: 3px; }
.meta-value { font-size: 13px; color: #fff; font-weight: 600; }
.meta-value.score { color: #4ade80; font-family: 'Consolas', monospace; }

.dp-note {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 8px 10px;
  background: rgba(255, 184, 77, 0.08);
  border: 1px solid rgba(255, 184, 77, 0.3);
  font-size: 11px;
  color: #ffb84d;
  line-height: 1.5;
}
.note-icon { flex-shrink: 0; }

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
.popup-fade-enter-active, .popup-fade-leave-active {
  transition: opacity 0.2s ease;
}
.popup-fade-enter-from, .popup-fade-leave-to { opacity: 0; }
</style>
