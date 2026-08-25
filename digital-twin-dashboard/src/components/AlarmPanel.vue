<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from 'vue'
import { callUE, UE_EVENTS, registerUEInterfaceFunction } from '../utils/ue-bridge'

/* ========== 类型 ========== */
type AlarmCategory = 'device' | 'oil' | 'quality' | 'production' | 'storage'
type AlarmLevel   = 'urgent' | 'major' | 'minor' | 'info'
type AlarmState   = 'pending' | 'handling' | 'closed' | 'unhandled'

interface AlarmItem {
  id: string
  category: AlarmCategory
  level: AlarmLevel
  code: string
  target: string
  person: string
  state: AlarmState
  time: string
}

/* ========== 类别 Tab（计数从 alarmList 实时派生） ========== */
const categoryLabels: { key: AlarmCategory; label: string }[] = [
  { key: 'device',     label: '设备预警' },
  { key: 'oil',        label: '油液预警' },
  { key: 'quality',    label: '质量预警' },
  { key: 'production', label: '生产预警' },
  { key: 'storage',    label: '仓储预警' }
]

/** 各类别预警数量（按 alarmList 实时统计） */
const categoryCounts = computed<Record<AlarmCategory, number>>(() => {
  const counts: Record<AlarmCategory, number> = {
    device: 0, oil: 0, quality: 0, production: 0, storage: 0
  }
  for (const a of alarmList.value) {
    if (a.category in counts) {
      counts[a.category] += 1
    }
  }
  return counts
})

/** 渲染用的 Tab 列表：标签 + 实时计数 */
const categoryTabs = computed(() =>
  categoryLabels.map(t => ({
    ...t,
    count: categoryCounts.value[t.key]
  }))
)

/** 各类别总预警数（用于 console 日志） */
const totalAlarmCount = computed(() => alarmList.value.length)

const activeCategory = ref<AlarmCategory>('device')

/* ========== 预警数据 ========== */
const alarmList = ref<AlarmItem[]>([
  { id: 'A-001', category: 'device',  level: 'urgent', code: 'ALM-005', target: '提升阀组2-001', person: '张明明',  state: 'pending',  time: '07-29 03:20' },
  { id: 'A-002', category: 'device',  level: 'urgent', code: 'ALM-004', target: 'SM-20250729-0020', person: '清洗员工08', state: 'handling', time: '07-29 02:55' },
  { id: 'A-003', category: 'device',  level: 'urgent', code: 'ALM-003', target: '胶泵力矩柜手-001', person: '未绑定',   state: 'unhandled', time: '07-29 02:30' },
  { id: 'A-004', category: 'device',  level: 'major',  code: 'ALM-002', target: 'SM-20250729-0053', person: '清洗员工15', state: 'handling', time: '07-29 02:05' },
  { id: 'A-005', category: 'device',  level: 'urgent', code: 'ALM-001', target: 'SM-DEMO-001',     person: '清洗员工01', state: 'pending',  time: '07-29 01:40' },
  { id: 'A-006', category: 'device',  level: 'info',   code: 'ALM-018', target: '变频器1-001',     person: '王伟',     state: 'closed',   time: '07-29 00:45' },
  { id: 'A-007', category: 'quality', level: 'info',   code: 'ALM-017', target: '点胶机-001',      person: '高低温箱2-001', state: 'closed',   time: '07-29 07:05' },
  { id: 'A-008', category: 'quality', level: 'major',  code: 'ALM-014', target: 'SM-20250729-0080', person: '未绑定',   state: 'handling', time: '07-29 06:40' },
  { id: 'A-009', category: 'quality', level: 'info',   code: 'ALM-013', target: '作动器测试设备3-001', person: '未绑定', state: 'closed',   time: '07-29 05:00' },
  { id: 'A-010', category: 'quality', level: 'major',  code: 'ALM-009', target: 'SM-20250729-0077', person: '清洗员工26', state: 'closed',   time: '07-29 05:00' },
  { id: 'A-011', category: 'quality', level: 'info',   code: 'ALM-006', target: 'SM-20250729-0025', person: '清洗员工07', state: 'closed',   time: '07-29 03:45' },
  { id: 'A-012', category: 'device',  level: 'info',   code: 'ALM-020', target: '一体式计算机-001', person: '未绑定',  state: 'closed',   time: '07-29 03:35' },
  { id: 'A-013', category: 'device',  level: 'info',   code: 'ALM-019', target: '变频器2-001',      person: '未绑定',  state: 'closed',   time: '07-29 03:10' },
  { id: 'A-014', category: 'device',  level: 'info',   code: 'ALM-016', target: 'SM-20250729-0040', person: '清洗员工14', state: 'closed',   time: '07-29 07:55' },
  { id: 'A-015', category: 'oil',     level: 'major',  code: 'ALM-015', target: 'SM-20250729-0037', person: '清洗员工06', state: 'closed',   time: '07-29 07:30' },
  { id: 'A-016', category: 'oil',     level: 'info',   code: 'ALM-012', target: 'SM-20250729-0013', person: '清洗员工04', state: 'closed',   time: '07-29 06:15' },
  { id: 'A-017', category: 'storage', level: 'info',   code: 'ALM-011', target: '冷藏库-001',       person: '未绑定',  state: 'closed',   time: '07-29 05:50' },
  { id: 'A-018', category: 'storage', level: 'info',   code: 'ALM-007', target: 'SM-20250729-0057', person: '清洗员工16', state: 'closed',   time: '07-29 04:20' }
])

/* ========== 过滤后的列表 ========== */
const filteredAlarms = computed(() =>
  alarmList.value.filter(a => a.category === activeCategory.value)
)

/* ========== 状态样式 ========== */
const getStateText = (state: AlarmState) => {
  const map: Record<AlarmState, string> = {
    pending:   '未响应',
    handling:  '处理中',
    closed:    '已闭环',
    unhandled: '未响应'
  }
  return map[state]
}

/* ========== UE 更新函数 ========== */
// 注：categoryTabs.count 已改为基于 alarmList 实时派生，
//     不再接受外部 categoryCounts 覆盖，避免双源数据不一致
const updateAlarmList = (data: any) => {
  const payload = typeof data === 'string' ? JSON.parse(data) : data
  if (Array.isArray(payload?.alarms)) {
    alarmList.value = payload.alarms as AlarmItem[]
  }
  // 兼容旧 payload 中的 categoryCounts 字段，忽略之
  console.log(
    `[预警推送] 已更新 ${alarmList.value.length} 条预警`,
    `分类统计：`, categoryCounts.value
  )
}


registerUEInterfaceFunction('updateAlarmList',     updateAlarmList)

/* ========== 交互 ========== */
const handleAlarmClick = (alarm: AlarmItem, index: number) => {
  callUE(UE_EVENTS.ALARM_FOCUS, {
    alarmId: `${alarm.code}_${index}`,
    code: alarm.code,
    content: alarm.target,
    level: alarm.level,
    state: alarm.state,
    category: alarm.category,
    time: alarm.time
  })
}

const handleCategoryClick = (key: AlarmCategory) => {
  activeCategory.value = key
  callUE('onAlarmCategoryChange', { category: key })
}

/* ========== 拖动滚动支持 ========== */
const alarmScrollRef = ref<HTMLElement | null>(null)
const alarmScrollProgress = ref(0)
const isDraggingAlarm = ref(false)
let alarmDragStartY = 0
let alarmDragStartScrollTop = 0

const updateAlarmScrollState = () => {
  const el = alarmScrollRef.value
  if (!el) return
  const maxScroll = el.scrollHeight - el.clientHeight
  alarmScrollProgress.value = maxScroll > 0 ? (el.scrollTop / maxScroll) * 100 : 0
}

const startAlarmDrag = (e: MouseEvent) => {
  const el = alarmScrollRef.value
  if (!el) return
  isDraggingAlarm.value = true
  alarmDragStartY = e.clientY
  alarmDragStartScrollTop = el.scrollTop
  document.addEventListener('mousemove', onAlarmDrag)
  document.addEventListener('mouseup', stopAlarmDrag)
  e.preventDefault()
}

const onAlarmDrag = (e: MouseEvent) => {
  if (!isDraggingAlarm.value) return
  const el = alarmScrollRef.value
  if (!el) return
  const dy = e.clientY - alarmDragStartY
  el.scrollTop = alarmDragStartScrollTop - dy
}

const stopAlarmDrag = () => {
  isDraggingAlarm.value = false
  document.removeEventListener('mousemove', onAlarmDrag)
  document.removeEventListener('mouseup', stopAlarmDrag)
}

const onAlarmWheel = (e: WheelEvent) => {
  const el = alarmScrollRef.value
  if (!el) return
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    el.scrollTop += e.deltaY
    e.preventDefault()
  }
}

onMounted(() => {
  nextTick(() => updateAlarmScrollState())
})
</script>

<template>
  <div class="alarm-panel-container">
    <div class="panel alarm-push-panel">
      <div class="panel-header">
        <span class="header-title">预警推送</span>
        <span class="header-total">共 {{ totalAlarmCount }} 条</span>
      </div>

      <div class="alarm-content">
        <!-- 类别 Tab -->
        <div class="category-tabs">
          <div
            v-for="tab in categoryTabs"
            :key="tab.key"
            class="cat-tab"
            :class="{ active: activeCategory === tab.key }"
            @click="handleCategoryClick(tab.key)"
          >
            <span class="cat-label">{{ tab.label }}</span>
            <span class="cat-count">{{ tab.count }}</span>
          </div>
        </div>

        <!-- 表头 -->
        <div class="alarm-thead">
          <span class="col-level">等级/识别</span>
          <span class="col-target">关联对象</span>
          <span class="col-person">负责人/状态</span>
        </div>

        <!-- 列表：可拖动滚动 -->
        <div class="alarm-list-wrap">
          <div
            ref="alarmScrollRef"
            class="alarm-list"
            :class="{ dragging: isDraggingAlarm }"
            @scroll="updateAlarmScrollState"
            @mousedown="startAlarmDrag"
            @wheel="onAlarmWheel"
          >
            <div
              v-for="(alarm, index) in filteredAlarms"
              :key="alarm.id"
              class="alarm-row"
              :class="['level-' + alarm.level, 'state-' + alarm.state]"
              @click="handleAlarmClick(alarm, index)"
            >
              <div class="col-level">
                <span class="level-dot" :class="'lvl-' + alarm.level"></span>
                <span class="alarm-code">{{ alarm.code }}</span>
              </div>
              <span class="col-target">{{ alarm.target }}</span>
              <div class="col-person">
                <span class="person-name">{{ alarm.person }}</span>
                <span class="state-tag" :class="'st-' + alarm.state">
                  <span class="state-dot"></span>
                  {{ getStateText(alarm.state) }}
                </span>
              </div>
            </div>

            <div v-if="filteredAlarms.length === 0" class="empty">
              暂无该类别预警
            </div>
          </div>
          <!-- 滚动进度条 -->
          <div class="alarm-scroll-indicator">
            <div
              class="alarm-scroll-thumb"
              :style="{ top: alarmScrollProgress + '%' }"
            ></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.alarm-panel-container {
  display: flex;
  flex-direction: column;
  height: 100%;
  gap: 8px;
  overflow: hidden;
}

.alarm-push-panel {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.alarm-content {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  padding: 6px 8px 8px;
}

/* 类别 Tab */
.alarm-push-panel .panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.header-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--primary-blue);
}

.header-total {
  font-size: 9px;
  color: var(--text-secondary);
  padding: 1px 6px;
  background: rgba(0, 212, 255, 0.08);
  border: 1px solid rgba(0, 212, 255, 0.15);
  border-radius: 8px;
  letter-spacing: 0.3px;
}
.category-tabs {
  display: flex;
  gap: 2px;
  margin-bottom: 6px;
  flex-shrink: 0;
  background: rgba(0, 102, 255, 0.05);
  border: 1px solid rgba(0, 212, 255, 0.15);
  border-radius: 4px;
  padding: 2px;
}

.cat-tab {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 4px 2px;
  border-radius: 3px;
  cursor: pointer;
  transition: all 0.2s;
  min-width: 0;
}

.cat-tab:hover {
  background: rgba(0, 212, 255, 0.1);
}

.cat-tab.active {
  background: linear-gradient(180deg, rgba(0, 212, 255, 0.25) 0%, rgba(0, 102, 255, 0.15) 100%);
  box-shadow: 0 0 8px rgba(0, 212, 255, 0.2);
}

.cat-label {
  font-size: 10px;
  color: var(--text-secondary);
  white-space: nowrap;
}

.cat-tab.active .cat-label {
  color: var(--primary-blue);
  font-weight: 600;
}

.cat-count {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1;
}

.cat-tab.active .cat-count {
  color: var(--primary-blue);
  text-shadow: 0 0 6px rgba(0, 212, 255, 0.4);
}

/* 表头 */
.alarm-thead {
  display: grid;
  grid-template-columns: 80px 1fr 110px;
  gap: 6px;
  padding: 4px 4px;
  font-size: 10px;
  color: var(--text-secondary);
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
  flex-shrink: 0;
}

/* 列表：可拖动滚动 */
.alarm-list-wrap {
  flex: 1;
  display: flex;
  gap: 4px;
  min-height: 0;
  position: relative;
}

.alarm-list {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  min-height: 0;
  padding-right: 4px;
  cursor: grab;
  user-select: none;
  scroll-behavior: smooth;
}

.alarm-list.dragging {
  cursor: grabbing;
  scroll-behavior: auto;
}

.alarm-list::-webkit-scrollbar {
  width: 4px;
}

.alarm-list::-webkit-scrollbar-track {
  background: rgba(0, 212, 255, 0.05);
  border-radius: 2px;
}

.alarm-list::-webkit-scrollbar-thumb {
  background: rgba(0, 212, 255, 0.4);
  border-radius: 2px;
  transition: background 0.2s;
}

.alarm-list::-webkit-scrollbar-thumb:hover {
  background: rgba(0, 212, 255, 0.7);
}

.alarm-scroll-indicator {
  width: 3px;
  background: rgba(0, 212, 255, 0.08);
  border-radius: 2px;
  position: relative;
  flex-shrink: 0;
}

.alarm-scroll-thumb {
  position: absolute;
  left: 0;
  right: 0;
  height: 25%;
  background: linear-gradient(180deg, var(--primary-blue), var(--secondary-blue));
  border-radius: 2px;
  box-shadow: 0 0 4px rgba(0, 212, 255, 0.5);
  transition: top 0.1s;
  min-height: 20px;
}

.alarm-row {
  display: grid;
  grid-template-columns: 80px 1fr 110px;
  gap: 6px;
  align-items: center;
  padding: 5px 4px;
  font-size: 10px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.06);
  cursor: pointer;
  transition: background 0.2s;
}

.alarm-row:hover {
  background: rgba(0, 212, 255, 0.08);
}

.col-level {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.level-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.level-dot.lvl-urgent { background: var(--accent-red);    box-shadow: 0 0 4px var(--accent-red);    }
.level-dot.lvl-major  { background: var(--accent-orange); box-shadow: 0 0 4px var(--accent-orange); }
.level-dot.lvl-minor  { background: var(--accent-yellow); box-shadow: 0 0 4px var(--accent-yellow); }
.level-dot.lvl-info   { background: var(--primary-blue);  box-shadow: 0 0 4px var(--primary-blue);  }

.alarm-code {
  color: var(--text-primary);
  font-weight: 500;
  font-family: 'Consolas', monospace;
  font-size: 10px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.col-target {
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.col-person {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  justify-content: flex-end;
}

.person-name {
  color: var(--text-primary);
  font-size: 10px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 50px;
}

.state-tag {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 5px;
  border-radius: 8px;
  font-size: 9px;
  flex-shrink: 0;
}

.state-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
}

.state-tag.st-pending,
.state-tag.st-unhandled {
  background: rgba(255, 68, 68, 0.15);
  color: var(--accent-red);
}
.state-tag.st-pending .state-dot,
.state-tag.st-unhandled .state-dot {
  background: var(--accent-red);
  box-shadow: 0 0 4px var(--accent-red);
}

.state-tag.st-handling {
  background: rgba(255, 170, 0, 0.15);
  color: var(--accent-yellow);
}
.state-tag.st-handling .state-dot {
  background: var(--accent-yellow);
  box-shadow: 0 0 4px var(--accent-yellow);
}

.state-tag.st-closed {
  background: rgba(0, 255, 136, 0.15);
  color: var(--accent-green);
}
.state-tag.st-closed .state-dot {
  background: var(--accent-green);
  box-shadow: 0 0 4px var(--accent-green);
}

.empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  font-size: 12px;
  padding: 20px 0;
}
</style>
