<script setup lang="ts">
import { ref, computed } from 'vue'
import { registerUEInterfaceFunction } from '../utils/ue-bridge'

/* ========== 异常闭环数据 ========== */
const anomalyData = ref({
  total: 30,
  closed: 18,
  unclosed: 12,
  closureRate: 60,
  avgResponse: 129,   // 平均响应（分钟）
  avgRestore: 106,    // 平均恢复（分钟）
  categories: [
    { key: 'device',  name: '设备', count: 20, color: 'var(--accent-red)' },
    { key: 'material', name: '物料', count: 1,  color: 'var(--accent-yellow)' },
    { key: 'collab',  name: '协作', count: 9,  color: 'var(--primary-blue)' }
  ]
})

/* ========== UE 更新函数 ========== */
const updateAnomalyData = (data: any) => {
  const payload = typeof data === 'string' ? JSON.parse(data) : data
  if (payload.total !== undefined)         anomalyData.value.total = Number(payload.total)
  if (payload.closed !== undefined)       anomalyData.value.closed = Number(payload.closed)
  if (payload.unclosed !== undefined)     anomalyData.value.unclosed = Number(payload.unclosed)
  if (payload.closureRate !== undefined)  anomalyData.value.closureRate = Number(payload.closureRate)
  if (payload.avgResponse !== undefined)  anomalyData.value.avgResponse = Number(payload.avgResponse)
  if (payload.avgRestore !== undefined)   anomalyData.value.avgRestore = Number(payload.avgRestore)
  if (Array.isArray(payload.categories)) {
    for (const c of payload.categories) {
      const item = anomalyData.value.categories.find(x => x.key === c.key)
      if (item && c.count !== undefined) item.count = Number(c.count)
    }
  }
}

/* ========== 派生：闭环率圆环参数 ========== */
const circleDash = computed(() => {
  const r = 56
  const circumference = 2 * Math.PI * r
  const percent = anomalyData.value.closureRate / 100
  return {
    circumference,
    offset: circumference * (1 - percent)
  }
})

/* ========== 注册 UE 接口函数 ========== */
registerUEInterfaceFunction('updateAnomalyData', updateAnomalyData)
registerUEInterfaceFunction('updateAnomalyPanel', updateAnomalyData)
</script>

<template>
  <div class="panel anomaly-panel">
    <div class="panel-header">
      异常闭环指标
    </div>

    <div class="panel-content anomaly-content">
      <!-- 顶部数据条 -->
      <div class="top-stats">
        <div class="total-block">
          <span class="total-label">总体异常</span>
          <span class="total-value">{{ anomalyData.total }}</span>
          <span class="total-unit">次</span>
        </div>
        <div class="category-chips">
          <div
            v-for="cat in anomalyData.categories"
            :key="cat.key"
            class="cat-chip"
            :style="{ '--chip-color': cat.color }"
          >
            <span class="chip-icon">●</span>
            <span class="chip-name">{{ cat.name }}</span>
            <span class="chip-count">{{ cat.count }}</span>
          </div>
        </div>
      </div>

      <!-- 主体：左侧闭环率圆环 + 右侧时间统计 -->
      <div class="main-stats">
        <div class="closure-rate">
          <svg class="ring-svg" viewBox="0 0 140 140">
            <circle
              class="ring-bg"
              cx="70" cy="70" r="56"
              fill="none"
              stroke="rgba(0, 212, 255, 0.12)"
              stroke-width="10"
            />
            <circle
              class="ring-fg"
              cx="70" cy="70" r="56"
              fill="none"
              :stroke="anomalyData.closureRate >= 80 ? 'var(--accent-green)' :
                       anomalyData.closureRate >= 50 ? 'var(--accent-yellow)' : 'var(--accent-red)'"
              stroke-width="10"
              stroke-linecap="round"
              :stroke-dasharray="circleDash.circumference"
              :stroke-dashoffset="circleDash.offset"
              transform="rotate(-90 70 70)"
            />
          </svg>
          <div class="ring-center">
            <div class="ring-value">{{ anomalyData.closureRate }}%</div>
            <div class="ring-label">闭环率</div>
          </div>
        </div>

        <div class="time-stats">
          <div class="time-row">
            <span class="time-dot response"></span>
            <span class="time-name">平均响应</span>
            <span class="time-bar">
              <span
                class="time-bar-fill"
                :style="{ width: Math.min(100, anomalyData.avgResponse / 2) + '%' }"
              ></span>
            </span>
            <span class="time-value">{{ anomalyData.avgResponse }}<span class="time-unit">分</span></span>
          </div>
          <div class="time-row">
            <span class="time-dot restore"></span>
            <span class="time-name">平均恢复</span>
            <span class="time-bar">
              <span
                class="time-bar-fill restore"
                :style="{ width: Math.min(100, anomalyData.avgRestore / 2) + '%' }"
              ></span>
            </span>
            <span class="time-value">{{ anomalyData.avgRestore }}<span class="time-unit">分</span></span>
          </div>
        </div>
      </div>

      <!-- 底部：已闭环 / 未闭环 计数 -->
      <div class="footer-stats">
        <div class="footer-cell closed">
          <span class="footer-num">{{ anomalyData.closed }}</span>
          <span class="footer-name">已闭环</span>
        </div>
        <div class="footer-divider"></div>
        <div class="footer-cell unclosed">
          <span class="footer-num">{{ anomalyData.unclosed }}</span>
          <span class="footer-name">未闭环</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.anomaly-panel {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.anomaly-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 12px;
  min-height: 0;
}

/* 顶部 */
.top-stats {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}

.total-block {
  display: flex;
  align-items: baseline;
  gap: 4px;
  flex-shrink: 0;
}

.total-label {
  font-size: 11px;
  color: var(--text-secondary);
  margin-right: 4px;
}

.total-value {
  font-size: 26px;
  font-weight: 700;
  color: var(--accent-red);
  text-shadow: 0 0 8px rgba(255, 68, 68, 0.4);
  line-height: 1;
}

.total-unit {
  font-size: 12px;
  color: var(--text-secondary);
}

.category-chips {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.cat-chip {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  background: rgba(0, 212, 255, 0.06);
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-radius: 10px;
  font-size: 10px;
}

.chip-icon {
  color: var(--chip-color, var(--primary-blue));
  font-size: 8px;
}

.chip-name {
  color: var(--text-secondary);
}

.chip-count {
  color: var(--text-primary);
  font-weight: 600;
}

/* 主体 */
.main-stats {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
  min-height: 0;
}

/* 圆环 */
.closure-rate {
  position: relative;
  width: 120px;
  height: 120px;
  flex-shrink: 0;
}

.ring-svg {
  width: 100%;
  height: 100%;
  display: block;
}

.ring-bg {
  filter: drop-shadow(0 0 2px rgba(0, 212, 255, 0.2));
}

.ring-fg {
  transition: stroke-dashoffset 0.6s ease;
  filter: drop-shadow(0 0 4px currentColor);
}

.ring-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.ring-value {
  font-size: 24px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1;
  text-shadow: 0 0 8px rgba(0, 212, 255, 0.4);
}

.ring-label {
  font-size: 10px;
  color: var(--text-secondary);
  margin-top: 4px;
}

/* 时间统计 */
.time-stats {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.time-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
}

.time-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.time-dot.response { background: var(--primary-blue); box-shadow: 0 0 4px var(--primary-blue); }
.time-dot.restore  { background: var(--accent-green); box-shadow: 0 0 4px var(--accent-green); }

.time-name {
  color: var(--text-secondary);
  flex-shrink: 0;
  min-width: 50px;
}

.time-bar {
  flex: 1;
  height: 4px;
  background: rgba(0, 212, 255, 0.08);
  border-radius: 2px;
  overflow: hidden;
}

.time-bar-fill {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, var(--primary-blue), var(--accent-cyan, #00d4ff));
  border-radius: 2px;
  transition: width 0.4s;
}

.time-bar-fill.restore {
  background: linear-gradient(90deg, var(--accent-green), #00ffaa);
}

.time-value {
  color: var(--text-primary);
  font-weight: 600;
  min-width: 50px;
  text-align: right;
  flex-shrink: 0;
}

.time-unit {
  font-size: 9px;
  color: var(--text-secondary);
  margin-left: 1px;
}

/* 底部 */
.footer-stats {
  display: flex;
  align-items: center;
  border-top: 1px solid rgba(0, 212, 255, 0.1);
  padding-top: 8px;
  flex-shrink: 0;
}

.footer-cell {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.footer-num {
  font-size: 18px;
  font-weight: 700;
  line-height: 1;
}

.footer-cell.closed   .footer-num { color: var(--accent-green); text-shadow: 0 0 6px rgba(0, 255, 136, 0.3); }
.footer-cell.unclosed .footer-num { color: var(--accent-red);   text-shadow: 0 0 6px rgba(255, 68, 68, 0.3); }

.footer-name {
  font-size: 10px;
  color: var(--text-secondary);
}

.footer-divider {
  width: 1px;
  height: 24px;
  background: rgba(0, 212, 255, 0.15);
}
</style>
