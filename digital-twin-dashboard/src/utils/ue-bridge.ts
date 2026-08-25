/**
 * UE 通信桥接工具
 * 用于前端与 UE5 数字孪生场景的交互
 *
 * 通信协议：
 *   1. JS → UE：通过全局函数 ue5(eventName, data, callback) 发送事件
 *   2. UE → JS：UE 端通过 window.ue.interface[fnName](data) 调用注册的回调
 *
 * C++ 端需实现：
 *   UFUNCTION(BlueprintCallable) void ue5(const FString& EventName, const FString& DataJson, const FString& CallbackId);
 *   或者使用 ue.interface.broadcast(eventName, data) 方式
 */

// 全局类型声明
declare global {
  interface Window {
    ue5?: (eventName: string, data: any, callbackId?: string) => void
    ue?: {
      interface?: {
        broadcast?: (eventName: string, data: string) => void
        [key: string]: any
      }
      [key: string]: any
    }
    __ueCallbacks?: Record<string, (response: any) => void>
    __ueCallbackId?: number
  }
}

// 事件名称常量定义
export const UE_EVENTS = {
  // 天气控制
  WEATHER_CHANGE: 'onWeatherChange',
  // 工厂视图
  FACTORY_ZOOM_IN: 'onFactoryZoomIn',
  FACTORY_ZOOM_OUT: 'onFactoryZoomOut',
  FACTORY_RESET_VIEW: 'onFactoryResetView',
  FACTORY_FOCUS_ZONE: 'onFactoryFocusZone',
  // 设备控制
  DEVICE_CLICK: 'onDeviceClick',
  DEVICE_HIGHLIGHT: 'onDeviceHighlight',
  AGV_FOCUS: 'onAgvFocus',
  // KPI 数据刷新
  KPI_REFRESH: 'onKpiRefresh',
  // 产线面板 - 时间维度切换
  PRODUCTION_TIME_CHANGE: 'onProductionTimeChange',
  // 产线面板 - 数据回填
  PRODUCTION_REFRESH: 'onProductionRefresh',
  // 报警控制
  ALARM_ACK: 'onAlarmAck',
  ALARM_FOCUS: 'onAlarmFocus',
  // 面板切换
  PANEL_SWITCH: 'onPanelSwitch',
  // 通用控制
  FULLSCREEN: 'onFullscreen',
  REFRESH: 'onRefresh',
  SETTINGS: 'onSettings',
  // 产线快速定位 - 通用聚焦事件（传递 lineKey / lineName 即可定位 8 个生产单元）
  LINE_FOCUS: 'onLineFocus',
  // 历史回放面板
  REPLAY_CALENDAR_TOGGLE: 'onReplayCalendarToggle', // 日历打开/关闭
  REPLAY_DATE_SELECT:     'onReplayDateSelect',     // 日期选择（确定起点）
  REPLAY_NODE_CLICK:      'onReplayNodeClick',      // 滑动条节点点击
  REPLAY_NODE_DRAG_START: 'onReplayNodeDragStart',  // 滑动条拖拽开始
  REPLAY_NODE_DRAG_MOVE:  'onReplayNodeDragMove',   // 滑动条拖拽中（节流上报）
  REPLAY_NODE_DRAG_END:   'onReplayNodeDragEnd',    // 滑动条拖拽结束
  REPLAY_REALTIME:        'onReplayRealtime'        // 切回实时
} as const

// 回调 ID 计数器
let callbackIdCounter = 0
if (typeof window !== 'undefined' && !window.__ueCallbacks) {
  window.__ueCallbacks = {}
}

/**
 * 调用 UE 端函数
 * @param eventName 事件名称
 * @param data 传递给 UE 的数据（自动 JSON 序列化）
 * @param callback 可选的回调函数，UE 端可通过 callbackId 返回结果
 */
export function callUE(
  eventName: string,
  data: Record<string, any> = {},
  callback?: (response: any) => void
): void {
  if (typeof window === 'undefined') return

  let callbackId: string | undefined
  if (callback) {
    callbackId = `cb_${++callbackIdCounter}`
    window.__ueCallbacks![callbackId] = callback
  }

  const payload = { ...data, callbackId }

  // 方式 1：使用全局 ue5() 函数
  if (typeof window.ue5 === 'function') {
    try {
      window.ue5(eventName, payload, callbackId)
      return
    } catch (err) {
      console.warn('[UE-Bridge] ue5() 调用失败，回退到 broadcast 方式:', err)
    }
  }

  // 方式 2：使用 ue.interface.broadcast()
  if (window.ue?.interface?.broadcast) {
    try {
      window.ue.interface.broadcast(eventName, JSON.stringify(payload))
      return
    } catch (err) {
      console.warn('[UE-Bridge] broadcast 调用失败:', err)
    }
  }

  // 方式 3：降级处理（UE 未注入时的模拟）
  console.log(`[UE-Bridge] UE 未连接，模拟事件: ${eventName}`, payload)
  if (callback) {
    setTimeout(() => callback({ success: true, mock: true, data: payload }), 100)
  }
}

/**
 * 将一个函数注册到 window.ue.interface 下，供 UE 端直接调用
 * 等价于：ue.interface[fnName] = handler
 *
 * 使用示例（参考 Vue2 Options API 写法）：
 *   mounted() {
 *     ue.interface.setText = this.setText
 *   }
 *
 * 等价于：
 *   registerUEInterfaceFunction('setText', setText)
 *
 * @param fnName 函数名
 * @param handler 处理函数
 */
export function registerUEInterfaceFunction(
  fnName: string,
  handler: (data: any) => void
): void {
  if (typeof window === 'undefined') return

  // 确保 window.ue.interface 存在
  if (!window.ue) {
    window.ue = {}
  }
  if (!window.ue.interface) {
    window.ue.interface = {}
  }

  // 等价于：ue.interface[fnName] = handler
  ;(window.ue.interface as any)[fnName] = (data: any) => {
    console.log(`[UE-Bridge] UE 调用接口函数 ue.interface.${fnName}:`, data)
    try {
      handler(data)
    } catch (err) {
      console.error(`[UE-Bridge] 接口函数 ue.interface.${fnName} 执行出错:`, err)
    }
  }
}

/**
 * 检查 UE 是否已连接
 */
export function isUEConnected(): boolean {
  return typeof window !== 'undefined' && (
    typeof window.ue5 === 'function' ||
    typeof window.ue?.interface?.broadcast === 'function'
  )
}

// 导出便捷方法
export const ue = {
  call: callUE,
  isConnected: isUEConnected
}

export default ue
