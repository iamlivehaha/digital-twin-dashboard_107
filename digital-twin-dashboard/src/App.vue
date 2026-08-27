<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted } from 'vue'
import Header from './components/Header.vue'
import KPICard from './components/KPICard.vue'
import ProductionPanel from './components/ProductionPanel.vue'
import AnomalyPanel from './components/AnomalyPanel.vue'
import FactoryView from './components/FactoryView.vue'
import SQCDPEPanel from './components/SQCDPEPanel.vue'
import AlarmPanel from './components/AlarmPanel.vue'
import FactoryMonitor from './components/FactoryMonitor.vue'
import LineMonitor from './components/LineMonitor.vue'
import WorkstationMonitor from './components/WorkstationMonitor.vue'
import DeviceMonitor from './components/DeviceMonitor.vue'
import QualityMonitor from './components/QualityMonitor.vue'
import WarehouseMonitor from './components/WarehouseMonitor.vue'
import BottomNav from './components/BottomNav.vue'
import { callUE, UE_EVENTS, registerUEInterfaceFunction } from './utils/ue-bridge'

/* ========== 时间显示 ========== */
const currentTime = ref(new Date())
let timer: number | null = null

const updateTime = () => {
  currentTime.value = new Date()
}

/* ========== KPI 数据（6 个指标） ========== */
interface KPIData {
  id: string
  icon: string
  label: string
  value: number
  unit: string
  trend: number
  trendUp: boolean
}

const kpiList = reactive<KPIData[]>([
  { id: 'order',     icon: '📊', label: '订单达成率', value: 90.0,  unit: '%',  trend: 3.6,   trendUp: true  },
  { id: 'equipment', icon: '⚙️', label: '设备稼动率', value: 86.6,  unit: '%',  trend: 2.8,   trendUp: true  },
  { id: 'oee',       icon: '🔄', label: 'OEE',       value: 75.5,  unit: '%',  trend: 2.0,   trendUp: true  },
  { id: 'quality',   icon: '🛡️', label: '质量合格率', value: 91.1,  unit: '%',  trend: 1.2,   trendUp: true  },
  { id: 'inventory', icon: '📋', label: '库存周转',   value: 0.02,  unit: '次', trend: 0.004, trendUp: true  },
  { id: 'delivery',  icon: '🚚', label: '配送准时率', value: 83.3,  unit: '%',  trend: 1.4,   trendUp: true  }
])

/* ========== UE 调用的全局更新函数 ========== */
const updateKPIPanel = (data: string | Record<string, any>) => {
  let payload: Record<string, any> = {}

  try {
    payload = typeof data === 'string' ? JSON.parse(data) : data
  } catch (err) {
    console.error('[KPI] JSON 解析失败:', err, '原始数据:', data)
    return
  }

  console.log('[KPI] 收到 UE 端更新数据:', payload)

  let updatedCount = 0
  for (const kpi of kpiList) {
    const item = payload[kpi.id]
    if (item && typeof item === 'object') {
      if (item.value !== undefined && !isNaN(Number(item.value))) {
        kpi.value = Number(item.value)
        updatedCount++
      }
      if (item.trend !== undefined && !isNaN(Number(item.trend))) {
        kpi.trend = Number(item.trend)
      }
      if (item.trendUp !== undefined) {
        kpi.trendUp = Boolean(item.trendUp)
      }
      if (item.label !== undefined && typeof item.label === 'string') {
        kpi.label = item.label
      }
      if (item.icon !== undefined && typeof item.icon === 'string') {
        kpi.icon = item.icon
      }
      if (item.unit !== undefined && typeof item.unit === 'string') {
        kpi.unit = item.unit
      }
    }
  }

  console.log(`[KPI] 已更新 ${updatedCount} 个指标`)

  callUE('onKpiUpdated', {
    success: true,
    updatedCount,
    timestamp: Date.now()
  })
}

registerUEInterfaceFunction('updateKPIPanel', updateKPIPanel)
registerUEInterfaceFunction('updateKpiPanel',  updateKPIPanel)

/* ========== 页面切换：驾驶舱 / 厂房监测 / 产线监测 / 工位感知 / 设备监测 / 质量监控 / 仓储物流 ========== */
type PageKey = 'cockpit' | 'building' | 'line' | 'station' | 'device' | 'quality' | 'storage'
const currentPage = ref<PageKey>('cockpit')

const handleNavChange = (key: string) => {
  if (key === 'cockpit' || key === 'building' || key === 'line' || key === 'station' || key === 'device' || key === 'quality' || key === 'storage') {
    currentPage.value = key
    console.log(`[页面切换] 切换到: ${key}`)
  } else {
    // 未实现的导航项保留当前页面并打印提示。
    console.log(`[导航] 模块 ${key} 暂未实现，保持当前页面`)
  }
}

/* ========== UE 端反向控制页面 ========== */
const switchPage = (page: string) => {
  if (page === 'cockpit' || page === 'building' || page === 'line' || page === 'station' || page === 'device' || page === 'quality' || page === 'storage') {
    currentPage.value = page
    console.log(`[页面切换] UE 控制切换到: ${page}`)
  }
}
registerUEInterfaceFunction('switchPage',       switchPage)
registerUEInterfaceFunction('switchToPage',     switchPage)
registerUEInterfaceFunction('navigateToPage',   switchPage)

/* ========== 业务处理 ========== */
const handleWeatherChange = (weather: string) => {
  console.log('[天气切换] 切换到:', weather)
}

/* ========== 生命周期 ========== */
onMounted(() => {
  updateTime()
  timer = window.setInterval(updateTime, 1000)
  callUE(UE_EVENTS.KPI_REFRESH, { source: 'mount' })
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div class="dashboard">
    <Header
      :current-time="currentTime"
      :active-page="currentPage"
      @weather-change="handleWeatherChange"
      @nav-change="handleNavChange"
    />

    <!-- 驾驶舱主页 -->
    <div v-if="currentPage === 'cockpit'" class="main-section">
      <!-- 左列：产线效率 + 异常闭环 -->
      <div class="left-column">
        <ProductionPanel />
        <AnomalyPanel />
      </div>

      <!-- 中列：KPI(顶部居中) + 3D 工厂 + SQCDPE -->
      <div class="center-column">
        <!-- KPI 居中显示，宽度自适应内容 -->
        <div class="kpi-section">
          <KPICard
            v-for="kpi in kpiList"
            :key="kpi.id"
            :icon="kpi.icon"
            :label="kpi.label"
            :value="kpi.value"
            :unit="kpi.unit"
            :trend="kpi.trend"
            :trend-up="kpi.trendUp"
          />
        </div>

        <div class="center-factory">
          <FactoryView />
        </div>

        <div class="center-bottom">
          <SQCDPEPanel />
        </div>
      </div>

      <!-- 右列：预警推送 -->
      <div class="right-column">
        <AlarmPanel />
      </div>
    </div>

    <!-- 厂房监测页 -->
    <FactoryMonitor v-else-if="currentPage === 'building'" />

    <!-- 产线监测页 -->
    <LineMonitor v-else-if="currentPage === 'line'" />

    <!-- 工位感知页 -->
    <WorkstationMonitor v-else-if="currentPage === 'station'" />

    <!-- 设备监测页 -->
    <DeviceMonitor v-else-if="currentPage === 'device'" />

    <!-- 质量监控页 -->
    <QualityMonitor v-else-if="currentPage === 'quality'" />

    <!-- 仓储物流页 -->
    <WarehouseMonitor v-else-if="currentPage === 'storage'" />

    <BottomNav />
  </div>
</template>

<style scoped>
.dashboard {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: transparent;
}

/* ===== 主体区：左右列顶到 header 底边 ===== */
.main-section {
  flex: 1;
  display: flex;
  gap: 10px;
  padding: 8px 0 6px;
  min-height: 0;
  overflow: hidden;
  background: transparent;
}

.left-column {
  width: 24%;
  min-width: 280px;
  max-width: 360px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
  min-height: 0;
}

/* 产线面板占大头，异常闭环占小头 */
.left-column > :first-child {
  flex: 1.6 1 0;
  min-height: 0;
}

.left-column > :last-child {
  flex: 1 1 0;
  min-height: 220px;
  max-height: 35%;
}

.center-column {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  background: transparent;
  align-items: center;
}

/* KPI 拉满中列：左右边界与产线/预警面板平齐 */
.kpi-section {
  display: flex;
  gap: 8px;
  padding: 0;
  flex-shrink: 0;
  width: 100%;
}

.kpi-section > * {
  flex: 1 1 0;
  min-width: 0;
}

.center-factory {
  flex: 1;
  min-height: 0;
  display: flex;
  background: transparent;
  width: 100%;
}

.center-factory > * {
  flex: 1;
  min-height: 0;
  background: transparent;
}

.center-bottom {
  flex-shrink: 0;
  width: 100%;
}

.right-column {
  width: 24%;
  min-width: 260px;
  max-width: 340px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
  min-height: 0;
}
</style>
