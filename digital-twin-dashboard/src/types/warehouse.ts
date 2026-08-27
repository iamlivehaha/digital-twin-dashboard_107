// 定义仓储物流页面使用的枚举类型。
export type WarehouseSceneKey = 'overview' | 'material' | 'agv-task' | 'material-call'
export type AgvTaskStatus = 'executing' | 'idle' | 'charging' | 'fault'
export type AgvFaultStatus = 'none' | 'warning' | 'fault'
export type MaterialType = 'raw' | 'semi' | 'finished' | 'wip'
export type MaterialShortageStatus = 'pending' | 'responded' | 'closed'

// 定义仓储物流总体指标。
export interface WarehouseSummary {
  fleetUtilization: number
  onTimeRate: number | null
  onTimeTaskCount: number
  totalTaskCount: number
}

// 定义 AGV 状态和当前任务。
export interface AgvStatus {
  agvCode: string
  battery: number
  speed: number
  utilization: number | null
  taskStatus: AgvTaskStatus
  faultStatus: AgvFaultStatus
  position: { x: number; y: number; z: number; angle: number }
  task: {
    taskCode: string
    startPoint: string
    endPoint: string
    taskType: string
    carrierCode: string
    startTime: string
    endTime: string | null
  }
}

// 定义具身机器人运行状态。
export interface RobotStatus {
  robotCode: string
  positionName: string
  position: { x: number; y: number; z: number; angle: number }
  battery: number
  taskStatus: 'standby' | 'executing' | 'abnormal'
}

// 定义按日汇总的出入库数量。
export interface DailyInOut {
  warehouseCode: string
  date: string
  inQty: number
  outQty: number
}

// 定义二级界面使用的出入库流水。
export interface WarehouseInOutRecord {
  recordCode: string
  direction: 'in' | 'out'
  warehouseCode: string
  materialCode: string
  materialName: string
  quantity: number
  unit: string
  binCode: string
  batchNo: string
  occurTime: string
}

// 定义工位缺料与配送状态。
export interface MaterialShortage {
  targetStation: string
  materialCode: string
  materialName: string
  deliverQty: number
  deliverUnit: string
  shortageStatus: MaterialShortageStatus
  deliverTaskCode: string
  deliverStatus: string
  responseTime: string
}

// 定义料盒或库位详情。
export interface BinDetail {
  binCode: string
  rackCode: string
  occupyStatus: 'occupied' | 'empty'
  materialCode: string | null
  materialName: string | null
  quantity: number
  unit: string
  batchNo: string | null
  inTime: string | null
  expireDate: string | null
}

// 定义物料呼叫闭环详情。
export interface MaterialCall {
  callCode: string
  deliverTaskCode: string
  callTime: string
  callStation: string
  callPerson: string
  callType: '正常补料' | '紧急缺料'
  responseTime: string | null
  responder: string | null
  agvCode: string | null
  arriveTime: string | null
  finishStatus: 'onTime' | 'overtime' | 'processing'
  overtimeReason: string | null
}

// 定义物料追溯的单个节点。
export interface MaterialTraceNode {
  stepNo: number
  nodeName: string
  locationName: string | null
  eventTime: string | null
  recordStatus: 'recorded' | 'missing'
}

// 定义物料入库与工位流转追溯详情。
export interface MaterialTrace {
  materialCode: string
  materialType: MaterialType
  batchNo: string
  inboundNodes: MaterialTraceNode[]
  workstationNodes: MaterialTraceNode[]
}

// 定义 UE 定时推送给仓储物流页的完整快照。
export interface WarehouseMonitorPayload {
  schemaVersion: '1.1'
  pushTime: string
  shiftName: string
  summary: WarehouseSummary
  agvs: AgvStatus[]
  robots: RobotStatus[]
  dailyInOut: DailyInOut[]
  inOutRecords: WarehouseInOutRecord[]
  shortages: MaterialShortage[]
  bins: BinDetail[]
  materialCalls: MaterialCall[]
  materialTraces: MaterialTrace[]
}

// 定义仓储物流当前打开的二级界面。
export type WarehouseDetailState =
  | { kind: 'agv'; data: AgvStatus }
  | { kind: 'inout'; mode: 'in' | 'out' }
  | { kind: 'shortages'; selectedTaskCode: string | null }
  | { kind: 'trace'; data: MaterialTrace; mode: 'inbound' | 'flow' }
  | { kind: 'bin'; data: BinDetail }
