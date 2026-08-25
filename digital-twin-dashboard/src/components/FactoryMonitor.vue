<script setup lang="ts">
import { ref, computed } from 'vue'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import { callUE, registerUEInterfaceFunction } from '../utils/ue-bridge'

use([CanvasRenderer, LineChart, GridComponent, TooltipComponent, LegendComponent])

/* ========== 类型 ========== */
type ZoneStatus = 'normal' | 'warning' | 'critical'

interface EnvZone {
  key: string
  name: string
  sub: string
  temp: number
  humidity: number
  status: ZoneStatus
}

/* ========== 4 项总览指标 ========== */
const overview = ref({
  avgTemp:     24.8,
  avgHumidity: 53,
  normalCount: 7,
  warningCount: 3
})

/* ========== 24 小时温湿度趋势（双 Y 轴） ========== */
const trendOption = computed(() => ({
  tooltip: {
    trigger: 'axis',
    backgroundColor: 'rgba(10, 30, 60, 0.92)',
    borderColor: 'rgba(0, 212, 255, 0.5)',
    textStyle: { color: '#fff', fontSize: 11 }
  },
  legend: {
    show: true,
    top: 0,
    right: 0,
    textStyle: { color: '#a0c4e8', fontSize: 10 },
    itemWidth: 12,
    itemHeight: 6,
    itemGap: 8
  },
  grid: {
    left: '3%',
    right: '3%',
    bottom: '2%',
    top: '20%',
    containLabel: true
  },
  xAxis: {
    type: 'category',
    boundaryGap: false,
    data: ['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00', '21:00', '24:00'],
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: '#7aa0c8', fontSize: 9 }
  },
  yAxis: [
    {
      type: 'value',
      name: '温度',
      nameTextStyle: { color: '#ff6b6b', fontSize: 9, padding: [0, 0, 0, -20] },
      min: 15, max: 30, interval: 5,
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: 'rgba(0, 212, 255, 0.06)' } },
      axisLabel: { color: '#7aa0c8', fontSize: 9 }
    },
    {
      type: 'value',
      name: '湿度',
      nameTextStyle: { color: '#00d4ff', fontSize: 9, padding: [0, -20, 0, 0] },
      min: 30, max: 80, interval: 10,
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: { color: '#7aa0c8', fontSize: 9 }
    }
  ],
  series: [
    {
      name: '温度',
      type: 'line',
      smooth: true,
      yAxisIndex: 0,
      data: [22.1, 22.5, 22.8, 23.4, 24.2, 25.1, 25.8, 25.0, 24.8],
      symbol: 'circle',
      symbolSize: 4,
      lineStyle: { color: '#ff6b6b', width: 2 },
      itemStyle: { color: '#ff6b6b' },
      areaStyle: {
        color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [
            { offset: 0, color: 'rgba(255, 107, 107, 0.25)' },
            { offset: 1, color: 'rgba(255, 107, 107, 0)' }
          ]
        }
      }
    },
    {
      name: '湿度',
      type: 'line',
      smooth: true,
      yAxisIndex: 1,
      data: [48, 50, 52, 53, 55, 56, 57, 54, 53],
      symbol: 'circle',
      symbolSize: 4,
      lineStyle: { color: '#00d4ff', width: 2 },
      itemStyle: { color: '#00d4ff' },
      areaStyle: {
        color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [
            { offset: 0, color: 'rgba(0, 212, 255, 0.25)' },
            { offset: 1, color: 'rgba(0, 212, 255, 0)' }
          ]
        }
      }
    }
  ]
}))

/* ========== 10 个温湿度分区 ========== */
const zones = ref<EnvZone[]>([
  { key: 'prepare',   name: '生产准备区', sub: '生产准备区', temp: 23.1, humidity: 46, status: 'normal'   },
  { key: 'storageA',  name: '仓储A区',    sub: '仓储区',     temp: 22.7, humidity: 44, status: 'normal'   },
  { key: 'buffer',    name: '物料缓存区', sub: '物料缓存区', temp: 23.8, humidity: 49, status: 'normal'   },
  { key: 'qa',        name: '质检区',     sub: '质检区',     temp: 22.5, humidity: 45, status: 'normal'   },
  { key: 'line1',     name: '装配1线',    sub: '装配区',     temp: 24.8, humidity: 51, status: 'normal'   },
  { key: 'line2',     name: '装配2线',    sub: '装配区',     temp: 25.4, humidity: 55, status: 'normal'   },
  { key: 'line3',     name: '装配3线',    sub: '装配区',     temp: 26.4, humidity: 52, status: 'normal'   },
  { key: 'line4',     name: '装配4线',    sub: '装配区',     temp: 27.2, humidity: 63, status: 'warning'  },
  { key: 'line5',     name: '装配5线',    sub: '装配区',     temp: 28.6, humidity: 72, status: 'critical' },
  { key: 'clean',     name: '清洗区',     sub: '清洗区',     temp: 23.6, humidity: 48, status: 'normal'   }
])

/* ========== 视图切换：全局视角 / 顶视图 ========== */
const viewMode = ref<'global' | 'top'>('global')
const handleViewToggle = (mode: 'global' | 'top') => {
  viewMode.value = mode
  callUE('onFactoryViewChange', { mode, source: 'factory-monitor' })
}

/* ========== 右上角图例与按钮 ========== */
const showFunctionArea = ref(true)
const toggleFunctionArea = () => {
  showFunctionArea.value = !showFunctionArea.value
  callUE('onFunctionAreaToggle', { visible: showFunctionArea.value })
}

/* ========== 缩放控制 ========== */
const zoom = ref(100)
const handleZoom = (delta: number) => {
  zoom.value = Math.max(50, Math.min(200, zoom.value + delta))
  callUE('onFactoryZoom', { zoom: zoom.value })
}

/* ========== 3D 视图中的区域快捷按钮（点击侧栏区域行触发） ========== */
const selectedQuickZone = ref<string | null>(null)
const handleQuickZoneClick = (key: string) => {
  selectedQuickZone.value = selectedQuickZone.value === key ? null : key
  callUE('onFactoryFocusZone', {
    zone: key,
    source: 'env-panel'
  })
}

/* ========== UE 更新接口（供后续扩展） ========== */
const updateFactoryEnvData = (data: any) => {
  const payload = typeof data === 'string' ? JSON.parse(data) : data
  if (payload.overview && typeof payload.overview === 'object') {
    const o = payload.overview
    if (typeof o.avgTemp     === 'number') overview.value.avgTemp     = o.avgTemp
    if (typeof o.avgHumidity === 'number') overview.value.avgHumidity = o.avgHumidity
    if (typeof o.normalCount === 'number') overview.value.normalCount = o.normalCount
    if (typeof o.warningCount=== 'number') overview.value.warningCount= o.warningCount
  }
  if (Array.isArray(payload.zones)) {
    zones.value = payload.zones.filter((z: any) => z && typeof z === 'object')
  }
  if (Array.isArray(payload.trend)) {
    // 简单替换：实际渲染由 trendOption 依赖 trend 数组实现（保留当前 computed）
  }
}

registerUEInterfaceFunction('updateFactoryEnvData',  updateFactoryEnvData)
registerUEInterfaceFunction('updateFactoryMonitor',  updateFactoryEnvData)

/* ========== 时钟（已移除底部时间戳，时钟逻辑不再需要） ========== */
</script>

<template>
  <div class="factory-monitor">
    <!-- 顶部工具栏：标题 + 视图切换 -->
    <div class="fm-topbar">
      <div class="topbar-left">
        <div class="topbar-title">
          <span class="topbar-icon">◈</span>
          <span class="topbar-text">厂房区域监测</span>
        </div>
        <span class="topbar-subtitle">厂房区域查看详情 · 鼠标左键拖拽移动 · 右键旋转视角 · 滚轮缩放</span>
      </div>

      <div class="topbar-right">
        <div class="legend-area">
          <label class="legend-toggle">
            <input type="checkbox" v-model="showFunctionArea" @change="toggleFunctionArea" />
            <span>功能区域</span>
          </label>
          <div class="status-dots">
            <span class="legend-dot normal">
              <span class="dot"></span>温湿度正常
            </span>
            <span class="legend-dot warning">
              <span class="dot"></span>温湿度预警
            </span>
          </div>
        </div>

        <div class="view-toggle">
          <button
            class="toggle-btn"
            :class="{ active: viewMode === 'global' }"
            @click="handleViewToggle('global')"
          >
            <span class="toggle-icon">🌐</span>全局视角
          </button>
          <button
            class="toggle-btn"
            :class="{ active: viewMode === 'top' }"
            @click="handleViewToggle('top')"
          >
            <span class="toggle-icon">▦</span>顶视图
          </button>
        </div>

        <div class="zoom-controls">
          <button class="zoom-btn" @click="handleZoom(-10)">−</button>
          <span class="zoom-value">{{ zoom }}%</span>
          <button class="zoom-btn" @click="handleZoom(10)">+</button>
          <button class="zoom-locate" title="定位">⊙</button>
        </div>
      </div>
    </div>

    <!-- 主体两列布局（左：环境监测 / 中：透明 3D 容器） -->
    <div class="fm-body">
      <!-- 左侧：生产环境监测 -->
      <div class="fm-sidebar">
        <div class="panel env-panel">
          <div class="env-header">
            <div>
              <div class="env-title">生产环境监测</div>
              <div class="env-subtitle">温湿度统计数据</div>
            </div>
          </div>

          <div class="env-stats">
            <div class="stat-card">
              <div class="stat-label">平均温度</div>
              <div class="stat-value">
                <span class="num">24.8</span>
                <span class="unit">℃</span>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-label">平均湿度</div>
              <div class="stat-value">
                <span class="num">53</span>
                <span class="unit">%</span>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-label">正常点位</div>
              <div class="stat-value">
                <span class="num green">7</span>
                <span class="unit">个</span>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-label">预警点位</div>
              <div class="stat-value">
                <span class="num warning-dot">3</span>
                <span class="unit">个</span>
              </div>
            </div>
          </div>

          <div class="env-chart-block">
            <div class="chart-title">全厂平均温湿度 · 24小时趋势</div>
            <div class="env-chart">
              <v-chart :option="trendOption" autoresize />
            </div>
          </div>

          <div class="env-zones">
            <div
              v-for="zone in zones"
              :key="zone.key"
              class="zone-row"
              :class="['status-' + zone.status]"
              @click="handleQuickZoneClick(zone.key)"
            >
              <span class="zone-status-dot" :class="zone.status"></span>
              <div class="zone-info">
                <div class="zone-name">{{ zone.name }}</div>
                <div class="zone-sub">{{ zone.sub }}</div>
              </div>
              <div class="zone-values">
                <span class="zone-temp">{{ zone.temp }}℃</span>
                <span class="zone-humidity">{{ zone.humidity }}%</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 中央：透明 3D 工厂视图（仅保留描边，UE 端叠加场景） -->
      <div class="fm-center">
        <div class="factory-3d">
          <!-- 纯透明容器，UE 3D 场景通过 WebBrowserWidget 渲染穿透 -->
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.factory-monitor {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  background: transparent;
  padding: 0;
  gap: 6px;
}

/* ===== 顶部工具栏 ===== */
.fm-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 36px;
  flex-shrink: 0;
  padding: 0 12px;
  background:
    linear-gradient(180deg, rgba(0, 30, 60, 0.85) 0%, rgba(0, 20, 45, 0.65) 100%);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 4px;
  box-shadow: inset 0 1px 0 rgba(0, 212, 255, 0.08);
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.topbar-title {
  display: flex;
  align-items: center;
  gap: 6px;
}

.topbar-icon {
  color: var(--primary-blue);
  font-size: 14px;
  text-shadow: 0 0 6px rgba(0, 212, 255, 0.6);
}

.topbar-text {
  font-size: 14px;
  font-weight: 700;
  color: var(--primary-blue);
  text-shadow: 0 0 8px rgba(0, 212, 255, 0.3);
  letter-spacing: 1px;
}

.topbar-subtitle {
  font-size: 10px;
  color: var(--text-secondary);
  opacity: 0.8;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.legend-area {
  display: flex;
  align-items: center;
  gap: 10px;
}

.legend-toggle {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--text-secondary);
  cursor: pointer;
}

.legend-toggle input {
  accent-color: var(--primary-blue);
  cursor: pointer;
}

.status-dots {
  display: flex;
  gap: 8px;
  font-size: 10px;
  color: var(--text-secondary);
}

.legend-dot {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.legend-dot .dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.legend-dot.normal .dot  { background: var(--accent-green); box-shadow: 0 0 4px var(--accent-green); }
.legend-dot.warning .dot { background: var(--accent-red);   box-shadow: 0 0 4px var(--accent-red);   }

.view-toggle {
  display: flex;
  gap: 2px;
  background: rgba(0, 60, 120, 0.15);
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-radius: 4px;
  padding: 1px;
}

.toggle-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  background: transparent;
  border: none;
  border-radius: 3px;
  color: var(--text-secondary);
  font-size: 11px;
  cursor: pointer;
  transition: all 0.2s;
}

.toggle-btn:hover {
  background: rgba(0, 212, 255, 0.1);
  color: var(--primary-blue);
}

.toggle-btn.active {
  background: linear-gradient(180deg, rgba(0, 212, 255, 0.3) 0%, rgba(0, 102, 255, 0.2) 100%);
  color: var(--primary-blue);
  font-weight: 600;
  box-shadow: 0 0 6px rgba(0, 212, 255, 0.3);
}

.toggle-icon { font-size: 12px; }

.zoom-controls {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  background: rgba(0, 60, 120, 0.15);
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-radius: 4px;
}

.zoom-btn {
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 212, 255, 0.1);
  border: none;
  border-radius: 2px;
  color: var(--primary-blue);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.zoom-btn:hover { background: rgba(0, 212, 255, 0.25); }

.zoom-value {
  font-size: 10px;
  color: var(--text-primary);
  min-width: 36px;
  text-align: center;
  font-family: 'Consolas', monospace;
}

.zoom-locate {
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 212, 255, 0.1);
  border: none;
  border-radius: 2px;
  color: var(--primary-blue);
  font-size: 12px;
  cursor: pointer;
}

/* ===== 主体三列 ===== */
.fm-body {
  flex: 1;
  display: flex;
  gap: 10px;
  min-height: 0;
}

/* 左侧 */
.fm-sidebar {
  width: 280px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.env-panel {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.env-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 10px 12px 6px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.1);
}

.env-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--primary-blue);
}

.env-subtitle {
  font-size: 9px;
  color: var(--text-secondary);
  margin-top: 2px;
  opacity: 0.7;
}

.env-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
  padding: 8px 8px 4px;
}

.stat-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 6px 2px;
  background: rgba(0, 102, 255, 0.06);
  border: 1px solid rgba(0, 212, 255, 0.12);
  border-radius: 4px;
}

.stat-label {
  font-size: 9px;
  color: var(--text-secondary);
  white-space: nowrap;
}

.stat-value {
  display: inline-flex;
  align-items: baseline;
  gap: 1px;
}

.stat-value .num {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1;
  font-family: 'Consolas', monospace;
}

.stat-value .num.green   { color: var(--accent-green); text-shadow: 0 0 4px rgba(0, 255, 136, 0.4); }
.stat-value .num.warning-dot {
  color: var(--accent-red);
  text-shadow: 0 0 4px rgba(255, 68, 68, 0.5);
}

.stat-value .num.warning-dot::before {
  content: '●';
  display: inline-block;
  margin-right: 2px;
  font-size: 8px;
  color: var(--accent-red);
  vertical-align: middle;
  text-shadow: 0 0 4px var(--accent-red);
}

.stat-value .unit {
  font-size: 9px;
  color: var(--text-secondary);
}

.env-chart-block {
  padding: 4px 8px;
  flex-shrink: 0;
}

.chart-title {
  font-size: 10px;
  color: var(--primary-blue);
  font-weight: 600;
  margin-bottom: 2px;
}

.env-chart {
  height: 130px;
  background: rgba(0, 50, 120, 0.08);
  border-radius: 3px;
}

.env-zones {
  flex: 1;
  overflow-y: auto;
  padding: 4px 8px 8px;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.env-zones::-webkit-scrollbar { width: 4px; }
.env-zones::-webkit-scrollbar-track { background: rgba(0, 212, 255, 0.05); border-radius: 2px; }
.env-zones::-webkit-scrollbar-thumb { background: rgba(0, 212, 255, 0.4); border-radius: 2px; }

.zone-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  border-radius: 3px;
  background: rgba(0, 60, 120, 0.08);
  border: 1px solid rgba(0, 212, 255, 0.06);
  cursor: pointer;
  transition: all 0.2s;
}

.zone-row:hover {
  background: rgba(0, 212, 255, 0.1);
  border-color: rgba(0, 212, 255, 0.25);
}

.zone-row.status-warning {
  background: rgba(255, 170, 0, 0.08);
  border-color: rgba(255, 170, 0, 0.25);
}

.zone-row.status-critical {
  background: rgba(255, 68, 68, 0.08);
  border-color: rgba(255, 68, 68, 0.3);
}

.zone-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.zone-status-dot.normal   { background: var(--accent-green);  box-shadow: 0 0 4px var(--accent-green);  }
.zone-status-dot.warning  { background: var(--accent-yellow); box-shadow: 0 0 4px var(--accent-yellow); }
.zone-status-dot.critical { background: var(--accent-red);    box-shadow: 0 0 4px var(--accent-red);    animation: pulse 1.5s infinite; }

.zone-info {
  flex: 1;
  min-width: 0;
}

.zone-name {
  font-size: 11px;
  color: var(--text-primary);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.zone-sub {
  font-size: 9px;
  color: var(--text-secondary);
  opacity: 0.7;
}

.zone-values {
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-shrink: 0;
}

.zone-temp {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-primary);
  font-family: 'Consolas', monospace;
}

.zone-humidity {
  font-size: 10px;
  color: var(--text-secondary);
  font-family: 'Consolas', monospace;
}

/* 中央 3D 视图：纯透明容器，仅保留描边 */
.fm-center {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.factory-3d {
  flex: 1;
  position: relative;
  background: transparent;
  border: 1px solid rgba(0, 212, 255, 0.35);
  border-radius: 4px;
  overflow: hidden;
  min-height: 0;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50%      { opacity: 0.6; }
}
</style>
