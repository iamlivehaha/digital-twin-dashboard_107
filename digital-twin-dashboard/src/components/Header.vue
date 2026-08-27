<script setup lang="ts">
import { ref, watch } from 'vue'
import { callUE, UE_EVENTS } from '../utils/ue-bridge'

const props = defineProps<{
  currentTime: Date
  activePage?: 'cockpit' | 'building' | 'line' | 'station' | 'device' | 'quality' | 'storage'
}>()

const emit = defineEmits<{
  (e: 'weather-change', weather: string): void
  (e: 'fullscreen'): void
  (e: 'refresh'): void
  (e: 'settings'): void
  (e: 'nav-change', key: string): void
}>()

/* ========== 顶部 7 个导航 Tab ========== */
const navTabs = ref([
  { key: 'cockpit',   label: '智能驾驶舱', icon: '🎯' },
  { key: 'building',  label: '厂房监测',   icon: '🏭' },
  { key: 'line',      label: '产线监测',   icon: '📊' },
  { key: 'station',   label: '工位感知',   icon: '📍' },
  { key: 'device',    label: '设备监测',   icon: '⚙️' },
  { key: 'quality',   label: '质量监控',   icon: '🔷' },
  { key: 'storage',   label: '仓储物流',   icon: '📦' }
])

/** 当前激活的 Tab（由父组件 currentPage 决定） */
const activeNavKey = ref<string>(props.activePage || 'cockpit')

watch(() => props.activePage, (newPage) => {
  if (newPage) activeNavKey.value = newPage
})

const handleNavClick = (key: string) => {
  activeNavKey.value = key
  emit('nav-change', key)
  callUE(UE_EVENTS.PANEL_SWITCH, { panel: key, source: 'top-nav' })
}

/* ========== 数据链路状态 ========== */
const dataLinkStatus = ref<'online' | 'offline'>('online')

/* ========== 天气控制 ========== */
const weatherOptions = [
  { key: 'sunny', icon: '☀️', label: '晴天', desc: '晴朗无云',     ueEvent: 'OnWeatherSunny' },
  { key: 'rainy', icon: '🌧️', label: '雨天', desc: '中雨 东南风3级', ueEvent: 'OnWeatherRainy' },
  { key: 'snowy', icon: '❄️', label: '下雪', desc: '小雪 西北风2级', ueEvent: 'OnWeatherSnowy' }
]
const currentWeather = ref('sunny')

const handleWeatherChange = (weather: typeof weatherOptions[number]) => {
  currentWeather.value = weather.key
  emit('weather-change', weather.key)
  callUE(UE_EVENTS.WEATHER_CHANGE, {
    weather: weather.key,
    label: weather.label,
    event: weather.ueEvent,
    intensity: weather.key === 'rainy' ? 0.6 : weather.key === 'snowy' ? 0.4 : 0,
    windDirection: weather.key === 'rainy' ? 'SE' : weather.key === 'snowy' ? 'NW' : 'NE',
    windLevel: weather.key === 'sunny' ? 1 : 3
  }, (response) => {
    console.log('[UE 天气切换] 返回:', response)
  })
}

/* ========== 时间格式化 ========== */
const formatDate = (date: Date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const time = date.toLocaleTimeString('zh-CN', { hour12: false })
  return `${year}/${month}/${day} ${time}`
}

/* ========== 顶部按钮处理 ========== */
const handleAction = (action: 'fullscreen' | 'refresh' | 'settings', event: string) => {
  if (action === 'fullscreen') emit('fullscreen')
  else if (action === 'refresh')  emit('refresh')
  else if (action === 'settings') emit('settings')
  callUE(event, { timestamp: Date.now() })
}
</script>

<template>
  <header class="dashboard-header">
    <!-- 第一行：链路 / 天气 / 标题(居中) / 时间戳 / 按钮 -->
    <div class="header-top">
      <div class="left-section">
        <div class="link-status">
          <span class="status-dot" :class="dataLinkStatus"></span>
          <span class="status-label">数据链路</span>
          <span class="status-text">{{ dataLinkStatus === 'online' ? '在线' : '离线' }}</span>
        </div>

        <!-- 天气控制：标题左侧 -->
        <div class="weather-controls">
          <button
            v-for="weather in weatherOptions"
            :key="weather.key"
            class="weather-btn"
            :class="{ active: currentWeather === weather.key }"
            :title="weather.desc"
            @click="handleWeatherChange(weather)"
          >
            <span class="weather-btn-icon">{{ weather.icon }}</span>
            <span class="weather-btn-label">{{ weather.label }}</span>
          </button>
        </div>
      </div>

      <div class="header-right">
        <div class="datetime">{{ formatDate(currentTime) }}</div>

        <div class="header-actions">
          <button class="action-btn" title="全屏" @click="handleAction('fullscreen', UE_EVENTS.FULLSCREEN)">⛶</button>
          <button class="action-btn" title="刷新" @click="handleAction('refresh', UE_EVENTS.REFRESH)">↻</button>
          <button class="action-btn" title="设置" @click="handleAction('settings', UE_EVENTS.SETTINGS)">⚙</button>
          <button class="action-btn user" title="管理员">
            <span class="user-avatar">👤</span>
          </button>
        </div>
      </div>

      <!-- 标题：绝对居中 -->
      <h1 class="dashboard-title">
        <span class="title-deco left">
          <span class="deco-line long"></span>
          <span class="deco-line short"></span>
        </span>
        <span class="title-text">
          <span class="title-icon">◈</span>
          618 数字孪生
          <span class="title-icon">◈</span>
        </span>
        <span class="title-deco right">
          <span class="deco-line short"></span>
          <span class="deco-line long"></span>
        </span>
      </h1>
    </div>

    <!-- 第二行：7 个导航 Tab -->
    <div class="header-bottom">
      <div class="nav-tabs">
        <div
          v-for="item in navTabs"
          :key="item.key"
          class="nav-tab"
          :class="{ active: activeNavKey === item.key }"
          @click="handleNavClick(item.key)"
        >
          <span class="nav-icon">{{ item.icon }}</span>
          <span class="nav-label">{{ item.label }}</span>
        </div>
      </div>
    </div>
  </header>
</template>

<style scoped>
.dashboard-header {
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, rgba(0, 30, 60, 0.85) 0%, rgba(0, 20, 45, 0.65) 100%);
  border-bottom: 1px solid rgba(0, 212, 255, 0.3);
  position: relative;
  flex-shrink: 0;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.4);
}

.dashboard-header::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--primary-blue), transparent);
}

/* ===== 第一行 ===== */
.header-top {
  height: 68px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  gap: 12px;
  position: relative;
}

.left-section {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
  min-width: 0;
  z-index: 1;
}

.link-status {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: rgba(0, 20, 45, 0.6);
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-radius: 4px;
  flex-shrink: 0;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent-green);
  box-shadow: 0 0 6px var(--accent-green);
  animation: pulse 2s infinite;
}

.status-dot.offline {
  background: var(--accent-red);
  box-shadow: 0 0 6px var(--accent-red);
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50%      { opacity: 0.5; }
}

.status-label {
  font-size: 11px;
  color: var(--text-secondary);
}

.status-text {
  font-size: 11px;
  color: var(--accent-green);
  font-weight: 600;
}

/* ===== 标题：绝对居中 ===== */
.dashboard-title {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  gap: 16px;
  margin: 0;
  padding: 0 24px;
  z-index: 2;
  pointer-events: none;
}

.title-deco {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 80px;
  height: 22px;
  justify-content: center;
}

.deco-line {
  display: block;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--primary-blue));
  border-radius: 1px;
  box-shadow: 0 0 4px rgba(0, 212, 255, 0.4);
}

.deco-line.long  { width: 100%; }
.deco-line.short { width: 60%; }

.title-deco.right .deco-line {
  background: linear-gradient(-90deg, transparent, var(--primary-blue));
}

.title-text {
  font-size: 30px;
  font-weight: 800;
  letter-spacing: 6px;
  background: linear-gradient(180deg, #ffffff 0%, #00d4ff 50%, #0066ff 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  text-shadow: 0 0 20px rgba(0, 212, 255, 0.6);
  filter: drop-shadow(0 0 8px rgba(0, 212, 255, 0.4));
  white-space: nowrap;
  position: relative;
}

.title-icon {
  font-size: 16px;
  color: var(--primary-blue);
  -webkit-text-fill-color: var(--primary-blue);
  text-shadow: 0 0 10px rgba(0, 212, 255, 0.8);
  margin: 0 6px;
  animation: title-pulse 2.5s ease-in-out infinite;
}

@keyframes title-pulse {
  0%, 100% { opacity: 0.7; text-shadow: 0 0 6px rgba(0, 212, 255, 0.6); }
  50%      { opacity: 1;   text-shadow: 0 0 14px rgba(0, 212, 255, 1); }
}

/* ===== 右侧 ===== */
.header-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  justify-content: flex-end;
  min-width: 0;
  z-index: 1;
}

/* 天气控制按钮组 */
.weather-controls {
  display: flex;
  gap: 3px;
  flex-shrink: 0;
}

.weather-btn {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 3px 8px;
  background: rgba(0, 20, 45, 0.6);
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-radius: 3px;
  color: var(--text-secondary);
  font-size: 10px;
  cursor: pointer;
  transition: all 0.2s;
}

.weather-btn:hover {
  background: rgba(0, 212, 255, 0.2);
  color: var(--primary-blue);
  border-color: rgba(0, 212, 255, 0.4);
}

.weather-btn.active {
  background: linear-gradient(135deg, rgba(0, 102, 255, 0.4) 0%, rgba(0, 212, 255, 0.3) 100%);
  border-color: var(--primary-blue);
  color: var(--primary-blue);
  box-shadow: 0 0 6px rgba(0, 212, 255, 0.4);
}

.weather-btn-icon {
  font-size: 12px;
  line-height: 1;
}

.weather-btn-label {
  font-weight: 500;
}

.datetime {
  font-size: 12px;
  color: var(--primary-blue);
  font-family: 'Consolas', monospace;
  letter-spacing: 1px;
  text-shadow: 0 0 6px rgba(0, 212, 255, 0.3);
  flex-shrink: 0;
}

.header-actions {
  display: flex;
  gap: 4px;
}

.action-btn {
  width: 26px;
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 20, 45, 0.6);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 3px;
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.3s;
}

.action-btn:hover {
  background: rgba(0, 212, 255, 0.25);
  color: var(--primary-blue);
  border-color: var(--primary-blue);
  box-shadow: 0 0 8px rgba(0, 212, 255, 0.4);
}

.action-btn.user {
  background: rgba(0, 102, 255, 0.25);
  border-color: rgba(0, 212, 255, 0.5);
}

/* ===== 第二行：导航 Tab ===== */
.header-bottom {
  display: flex;
  justify-content: center;
  padding: 0 16px 6px;
}

.nav-tabs {
  display: flex;
  gap: 4px;
  background: rgba(0, 20, 45, 0.75);
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-radius: 6px;
  padding: 2px;
  box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.4);
}

.nav-tab {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 3px 12px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 11px;
  color: var(--text-secondary);
  transition: all 0.2s;
  user-select: none;
}

.nav-tab:hover {
  background: rgba(0, 212, 255, 0.18);
  color: var(--primary-blue);
}

.nav-tab.active {
  background: linear-gradient(180deg, rgba(0, 212, 255, 0.35) 0%, rgba(0, 102, 255, 0.25) 100%);
  border: 1px solid rgba(0, 212, 255, 0.6);
  color: var(--primary-blue);
  font-weight: 600;
  box-shadow: 0 0 8px rgba(0, 212, 255, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.nav-icon {
  font-size: 12px;
  line-height: 1;
}

.nav-label {
  white-space: nowrap;
}
</style>
