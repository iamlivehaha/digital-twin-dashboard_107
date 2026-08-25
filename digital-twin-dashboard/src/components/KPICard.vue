<script setup lang="ts">
defineProps<{
  icon: string
  label: string
  value: number
  unit: string
  trend: number
  trendUp: boolean
}>()
</script>

<template>
  <div class="kpi-card glow-blue">
    <div class="kpi-icon">{{ icon }}</div>
    <div class="kpi-info">
      <div class="kpi-value-wrap">
        <span class="kpi-value">{{ value }}</span>
        <span class="kpi-unit">{{ unit }}</span>
      </div>
      <div class="kpi-label">{{ label }}</div>
      <div class="kpi-trend" :class="trendUp ? 'up' : 'down'">
        <span class="trend-arrow">{{ trendUp ? '↑' : '↓' }}</span>
        <span>{{ trend }}</span>
        <span class="trend-label">较昨日</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.kpi-card {
  background: linear-gradient(135deg, rgba(0, 30, 60, 0.85) 0%, rgba(0, 20, 45, 0.65) 100%);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 6px;
  padding: 10px 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  position: relative;
  overflow: hidden;
  min-height: 64px;
  box-shadow: inset 0 1px 0 rgba(0, 212, 255, 0.08);
}

.kpi-card::before,
.kpi-card::after {
  content: '';
  position: absolute;
  width: 8px;
  height: 8px;
  border: 1.5px solid var(--primary-blue);
  opacity: 0.7;
}

.kpi-card::before {
  top: 0;
  left: 0;
  border-right: none;
  border-bottom: none;
}

.kpi-card::after {
  bottom: 0;
  right: 0;
  border-left: none;
  border-top: none;
}

.kpi-icon {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 20, 45, 0.7);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 50%;
  font-size: 20px;
  flex-shrink: 0;
}

.kpi-info {
  flex: 1;
  min-width: 0;
}

.kpi-value-wrap {
  display: flex;
  align-items: baseline;
  gap: 4px;
}

.kpi-value {
  font-size: 24px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1;
  text-shadow: 0 0 8px rgba(0, 212, 255, 0.3);
}

.kpi-unit {
  font-size: 13px;
  color: var(--text-secondary);
}

.kpi-label {
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 3px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.kpi-trend {
  display: flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  margin-top: 3px;
}

.kpi-trend.up {
  color: var(--accent-green);
}

.kpi-trend.down {
  color: var(--accent-red);
}

.trend-arrow {
  font-weight: 700;
}

.trend-label {
  color: var(--text-secondary);
  opacity: 0.8;
}
</style>
