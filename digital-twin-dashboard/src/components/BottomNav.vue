<script setup lang="ts">
import { ref } from 'vue'

/* ========== 状态图例 ========== */
const legendItems = ref([
  { key: 'normal',     label: '正常运行',    color: 'var(--accent-green)' },
  { key: 'running',    label: '待机/执行中', color: 'var(--primary-blue)' },
  { key: 'pending',    label: '提示/待处理', color: 'var(--accent-yellow)' },
  { key: 'fault',      label: '故障/报警',   color: 'var(--accent-red)' },
  { key: 'offline',    label: '离线/无数据', color: '#666688' }
])

const showMock = ref(false)
const toggleMock = () => {
  showMock.value = !showMock.value
}
</script>

<template>
  <footer class="status-legend">
    <div class="legend-left">
      <span class="time-icon">🕒</span>
      <span class="time-text">2026-08-17 16:25:51</span>
      <span class="divider">|</span>
      <span class="update-text">数据更新时间: 16:24:15</span>
    </div>

    <div class="legend-center">
      <button
        class="mock-btn"
        :class="{ active: showMock }"
        @click="toggleMock"
      >
        <span class="mock-icon">●</span>
        演示 Mock 数据
      </button>
    </div>

    <div class="legend-right">
      <div
        v-for="item in legendItems"
        :key="item.key"
        class="legend-item"
      >
        <span class="legend-dot" :style="{ background: item.color, boxShadow: `0 0 4px ${item.color}` }"></span>
        <span class="legend-label">{{ item.label }}</span>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.status-legend {
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  background: linear-gradient(0deg, rgba(0, 20, 45, 0.85) 0%, rgba(0, 30, 60, 0.65) 100%);
  border-top: 1px solid rgba(0, 212, 255, 0.3);
  flex-shrink: 0;
  box-shadow: 0 -2px 12px rgba(0, 0, 0, 0.4);
  gap: 12px;
}

.legend-left,
.legend-right {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 11px;
  color: var(--text-secondary);
}

.legend-left {
  flex: 1;
  min-width: 0;
}

.time-icon {
  color: var(--primary-blue);
}

.time-text {
  color: var(--primary-blue);
  font-family: 'Consolas', monospace;
}

.divider {
  opacity: 0.4;
}

.legend-center {
  display: flex;
  justify-content: center;
  flex-shrink: 0;
}

.mock-btn {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  background: rgba(0, 20, 45, 0.6);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 3px;
  color: var(--text-secondary);
  font-size: 11px;
  cursor: pointer;
  transition: all 0.2s;
}

.mock-btn:hover {
  background: rgba(0, 212, 255, 0.2);
  color: var(--primary-blue);
}

.mock-btn.active {
  background: rgba(0, 255, 136, 0.1);
  border-color: var(--accent-green);
  color: var(--accent-green);
}

.mock-btn.active .mock-icon {
  color: var(--accent-green);
}

.mock-icon {
  color: var(--text-secondary);
  font-size: 8px;
}

.legend-right {
  flex: 1;
  justify-content: flex-end;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 4px;
}

.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.legend-label {
  white-space: nowrap;
}
</style>
