<script setup lang="ts">
import { ref } from 'vue'
import { registerUEInterfaceFunction } from '../utils/ue-bridge'

/* ========== SQCDPE 月度状态数据 ========== */
const sqcdpeData = ref([
  { letter: 'S', name: '安全',   value: 98.8, green: 38, red: 1, color: '#00ff88' },
  { letter: 'Q', name: '质量',   value: 93.5, green: 29, red: 2, color: '#00d4ff' },
  { letter: 'C', name: '成本',   value: 87.1, green: 27, red: 4, color: '#ffcc00' },
  { letter: 'D', name: '交付',   value: 71.0, green: 22, red: 9, color: '#ff8800' },
  { letter: 'P', name: '人员',   value: 90.3, green: 28, red: 3, color: '#00ff88' },
  { letter: 'E', name: '环境',   value: 83.9, green: 26, red: 5, color: '#00d4ff' }
])

/* ========== 颜色根据 value 自动调整 ========== */
const getStatusColor = (value: number) => {
  if (value >= 90) return 'var(--accent-green)'
  if (value >= 75) return 'var(--accent-yellow)'
  return 'var(--accent-red)'
}

/* ========== UE 更新函数 ========== */
const updateSQCDPE = (data: any) => {
  const payload = typeof data === 'string' ? JSON.parse(data) : data
  if (Array.isArray(payload)) {
    payload.forEach((item, i) => {
      const target = sqcdpeData.value[i]
      if (!target) return
      if (item.value !== undefined) target.value = Number(item.value)
      if (item.green !== undefined) target.green = Number(item.green)
      if (item.red !== undefined)   target.red = Number(item.red)
    })
  }
}

/* ========== 注册 UE 接口函数 ========== */
registerUEInterfaceFunction('updateSQCDPE',      updateSQCDPE)
registerUEInterfaceFunction('updateSQCDPEPanel', updateSQCDPE)
</script>

<template>
  <div class="panel sqcdpe-panel">
    <div class="panel-header">
      <span class="header-title">SQCDPE 月度状态</span>
      <span class="header-tip">点击字母查看本月日历</span>
    </div>

    <div class="panel-content">
      <div class="sqcdpe-grid">
        <div
          v-for="item in sqcdpeData"
          :key="item.letter"
          class="sqcdpe-cell"
        >
          <div
            class="cell-letter"
            :style="{ color: getStatusColor(item.value), textShadow: `0 0 10px ${getStatusColor(item.value)}` }"
          >
            {{ item.letter }}
          </div>
          <div class="cell-name">{{ item.name }}</div>
          <div
            class="cell-value"
            :style="{ color: getStatusColor(item.value) }"
          >
            {{ item.value }}%
          </div>
          <div class="cell-detail">
            <span class="detail-green">
              <span class="dot green"></span>绿色 {{ item.green }}天
            </span>
            <span class="detail-red">
              <span class="dot red"></span>红色 {{ item.red }}天
            </span>
          </div>
          <div class="cell-bar">
            <div
              class="cell-bar-fill"
              :style="{
                width: item.value + '%',
                background: `linear-gradient(90deg, ${getStatusColor(item.value)} 0%, ${getStatusColor(item.value)}88 100%)`
              }"
            ></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sqcdpe-panel {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}

.sqcdpe-panel .panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.header-title {
  color: var(--primary-blue);
  font-weight: 600;
  font-size: 12px;
}

.header-tip {
  font-size: 10px;
  color: var(--text-secondary);
  opacity: 0.7;
  cursor: pointer;
}

.sqcdpe-panel .panel-content {
  padding: 8px 10px 10px;
}

.sqcdpe-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 8px;
}

.sqcdpe-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 6px 4px;
  background: rgba(0, 102, 255, 0.06);
  border: 1px solid rgba(0, 212, 255, 0.15);
  border-radius: 4px;
  position: relative;
  transition: all 0.3s;
  cursor: pointer;
}

.sqcdpe-cell:hover {
  background: rgba(0, 102, 255, 0.15);
  border-color: var(--primary-blue);
  transform: translateY(-1px);
}

.cell-letter {
  font-size: 28px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: 1px;
}

.cell-name {
  font-size: 11px;
  color: var(--text-secondary);
  margin-top: 2px;
}

.cell-value {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.2;
  margin-top: 2px;
}

.cell-detail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  font-size: 9px;
  color: var(--text-secondary);
  margin-top: 3px;
}

.detail-green, .detail-red {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.dot {
  display: inline-block;
  width: 5px;
  height: 5px;
  border-radius: 50%;
}

.dot.green { background: var(--accent-green); }
.dot.red   { background: var(--accent-red); }

.cell-bar {
  width: 100%;
  height: 3px;
  background: rgba(0, 212, 255, 0.08);
  border-radius: 2px;
  overflow: hidden;
  margin-top: 4px;
}

.cell-bar-fill {
  height: 100%;
  border-radius: 2px;
  transition: width 0.5s;
}
</style>
