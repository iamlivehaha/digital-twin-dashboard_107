// 定义质量监控页面共用的状态枚举。
export type QualityStatus = 'normal' | 'warning' | 'danger' | 'offline'
export type WarningStatus = 'unhandled' | 'processing' | 'closed'
export type ReworkStatus = 'qualified' | 'processing' | 'failed'
export type QualityDetailKind = 'spc' | 'device' | 'warning' | 'defect' | 'rework' | 'profile'

// 定义 SPC 批次详情的数据结构。
export interface SpcBatchDetail {
  batchNo: string
  workOrder: string
  lineName: string
  itemCode: string
  inspectItem: string
  workStationName: string
  sampleTime: string
  partNo: string
  productSn: Array<{ code: string; result: 'ok' | 'ng' }>
  measureValues: number[]
  usl: number
  lsl: number
  mean: number
  range: number
  std: number
  cp: number
  cpu: number
  cpl: number
  cpk: number
}

// 定义检测设备详情的数据结构。
export interface InspectionDeviceDetail {
  inspectCode: string
  inspectItem: string
  inspectStatus: 'running' | 'standby' | 'fault' | 'offline'
  inspectResult: 'ok' | 'ng' | 'pending'
  lineName: string
  workStationName: string
  productSn: string
  measureValue: string
  specRange: string
  inspectTime: string
}

// 定义质量预警详情的数据结构。
export interface QualityWarningDetail {
  alarmCode: string
  alarmName: string
  alarmLevel: 'P1' | 'P2' | 'P3'
  occurTime: string
  lineName: string
  workStationName: string
  productSn: string
  defectCode: string
  defectDesc: string
  responsibleProc: string
  disposal: string
  status: WarningStatus
}

// 定义不良记录详情的数据结构。
export interface DefectDetail {
  productSn: string
  lineName: string
  workStationName: string
  defectCode: string
  defectDesc: string
  severity: '一般' | '严重'
  responsibleProc: string
  disposal: string
  discoverTime: string
  status: WarningStatus
}

// 定义返修记录详情的数据结构。
export interface ReworkDetail {
  productSn: string
  lineName: string
  workStationName: string
  defectCode: string
  reworkCount: number
  reworkReason: string
  reworkPerson: string
  reworkStation: string
  startTime: string
  endTime: string | null
  reworkPath: string[]
  reworkResult: ReworkStatus
}

// 定义产品质量全景的数据结构。
export interface QualityProfileDetail {
  productSn: string
  partNo: string
  qualityNo: string
  batchNo: string
  produceDate: string
  lineName: string
  processInspects: Array<{
    procNo: string
    equipCode: string
    operatorNo: string
    inspectorNo: string
    inspectValue: number
    passRate: number
    inspectTime: string
  }>
  finalInspect: {
    appearance: string
    sizeDataStatus: string
    physicochemStatus: string
    ndtStatus: string
    functionTestStatus: string
  }
  statistics: {
    passRate: number
    reworkRate: number
    batchPassRate: number
    cpk: number
  }
}

// 定义 UE 定时推送给质量监控页的完整数据快照。
export interface QualityMonitorPayload {
  schemaVersion: '1.0'
  pushTime: string
  spcData: SpcBatchDetail[]
  inspectDevices: InspectionDeviceDetail[]
  qualityWarnings: QualityWarningDetail[]
  defects: DefectDetail[]
  reworks: ReworkDetail[]
  qualityProfiles: QualityProfileDetail[]
}

// 定义弹窗当前展示内容的联合类型。
export type QualityDetailState =
  | { kind: 'spc'; data: SpcBatchDetail }
  | { kind: 'device'; data: InspectionDeviceDetail }
  | { kind: 'warning'; data: QualityWarningDetail }
  | { kind: 'defect'; data: DefectDetail }
  | { kind: 'rework'; data: ReworkDetail }
  | { kind: 'profile'; data: QualityProfileDetail }
