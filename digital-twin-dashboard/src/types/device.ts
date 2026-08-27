// 定义设备监测页面使用的设备状态枚举。
export type DeviceStatusCode = 'online' | 'offline' | 'fault' | 'maintain'
export type DeviceRunState = 'running' | 'idle' | 'fault' | 'offline' | 'maintain'
export type DeviceAlarmLevel = 'P1' | 'P2' | 'P3'
export type InspectionStatus = 'pending' | 'completed' | 'overdue'
export type InspectionType = 'inspection' | 'maintain'

// 定义设备基础台账的数据结构。
export interface DeviceLedger {
  equipCode: string
  equipMachineName: string
  model: string
  vendor: string
  workStationName: string
  ip: string
}

// 定义设备在线状态的数据结构。
export interface DeviceStatus {
  equipCode: string
  equipMachineName: string
  equipStatus: DeviceStatusCode
}

// 定义设备运行参数的数据结构，null 表示数据源尚未提供。
export interface DeviceParams {
  equipCode: string
  temperature: number | null
  pressure: number | null
  voltage: number | null
  current: number | null
  torque: number | null
  speed: number | null
  displacement: number | null
  airPressure: number | null
  alarmStatus: 'normal' | 'warning' | 'fault'
  updateTime: string
}

// 定义设备报警记录的数据结构。
export interface DeviceAlarm {
  equipCode: string
  alarmCode: string
  alarmName: string
  alarmLevel: DeviceAlarmLevel
  occurTime: string
  recoverTime: string | null
}

// 定义点检与保养计划的数据结构。
export interface DeviceInspection {
  equipCode: string
  planCode: string
  planName: string
  planDate: string
  finishDate: string | null
  status: InspectionStatus
  type: InspectionType
}

// 定义设备甘特图中的故障关联信息。
export interface DeviceFaultDetail {
  faultCode: string
  faultDesc: string
  relatedOrder: string
  relatedProc: string
  handler: string
  result: string
}

// 定义设备运行状态时间段的数据结构。
export interface DeviceGanttItem {
  equipCode: string
  state: DeviceRunState
  startTime: string
  endTime: string | null
  fault: DeviceFaultDetail | null
}

// 定义设备效率分析的数据结构。
export interface DeviceEfficiency {
  equipCode: string
  availability: number | null
  performance: number | null
  quality: number | null
  oee: number | null
  taktDeviation: {
    avg: number | null
    unit: '秒'
  }
}

// 定义 UE 定时推送给设备监测页的完整数据快照。
export interface DeviceMonitorPayload {
  schemaVersion: '1.0'
  pushTime: string
  ledgers: DeviceLedger[]
  statuses: DeviceStatus[]
  params: DeviceParams[]
  alarms: DeviceAlarm[]
  inspections: DeviceInspection[]
  gantt: DeviceGanttItem[]
  efficiencies: DeviceEfficiency[]
}
