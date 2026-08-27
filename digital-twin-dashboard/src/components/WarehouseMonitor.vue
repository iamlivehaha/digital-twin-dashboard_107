<script setup lang="ts">
import { computed, ref } from 'vue'
import WarehouseDetailDialog from './WarehouseDetailDialog.vue'
import { callUE, registerUEInterfaceFunction, UE_EVENTS } from '../utils/ue-bridge'
import type {
  AgvStatus,
  BinDetail,
  DailyInOut,
  MaterialCall,
  MaterialShortage,
  MaterialTrace,
  RobotStatus,
  WarehouseDetailState,
  WarehouseInOutRecord,
  WarehouseMonitorPayload,
  WarehouseSceneKey,
  WarehouseSummary
} from '../types/warehouse'

// 标记当前显示的是浏览器 Mock 还是 UE 定时推送数据。
const dataSourceState = ref<'mock' | 'ue' | 'invalid'>('mock')
const lastPushTime = ref('')
const shiftName = ref('当前班次')
const dataSourceLabel = computed(() => {
  if (dataSourceState.value === 'ue') return `UE 定时推送 · ${lastPushTime.value}`
  if (dataSourceState.value === 'invalid') return 'UE 数据格式错误 · 保留上一帧'
  return '浏览器 Mock · 等待 UE 推送'
})

// 提供仓储统计的浏览器演示数据。
const summary = ref<WarehouseSummary>({
  fleetUtilization: 18.6,
  onTimeRate: 83.3,
  onTimeTaskCount: 10,
  totalTaskCount: 12
})

// 提供四台 AGV 的浏览器演示数据。
const agvs = ref<AgvStatus[]>([
  {
    agvCode: 'AGV-01', battery: 86, speed: 1.1, utilization: 18.3, taskStatus: 'executing', faultStatus: 'none',
    position: { x: 18.4, y: 8.2, z: 0, angle: 90 },
    task: { taskCode: 'AGVT-001', startPoint: '清洗间缓存区', endPoint: '壳体总装工作站', taskType: '配送', carrierCode: 'C-001', startTime: '2026-08-25T16:40:00+08:00', endTime: null }
  },
  {
    agvCode: 'AGV-02', battery: 74, speed: 0.9, utilization: 21.7, taskStatus: 'executing', faultStatus: 'none',
    position: { x: 24.1, y: 11.6, z: 0, angle: 0 },
    task: { taskCode: 'AGVT-002', startPoint: '物料暂存区', endPoint: '功能阀装配工作站1', taskType: '配送', carrierCode: 'C-002', startTime: '2026-08-25T16:42:00+08:00', endTime: null }
  },
  {
    agvCode: 'AGV-03', battery: 68, speed: 0, utilization: 15.8, taskStatus: 'idle', faultStatus: 'none',
    position: { x: 9.3, y: 4.6, z: 0, angle: 180 },
    task: { taskCode: '—', startPoint: '—', endPoint: '—', taskType: '—', carrierCode: '—', startTime: '—', endTime: null }
  },
  {
    agvCode: 'AGV-04', battery: 42, speed: 0, utilization: 12.5, taskStatus: 'charging', faultStatus: 'warning',
    position: { x: 3.2, y: 2.1, z: 0, angle: 270 },
    task: { taskCode: '—', startPoint: '—', endPoint: '充电区', taskType: '充电', carrierCode: '—', startTime: '2026-08-25T16:20:00+08:00', endTime: null }
  }
])

// 提供具身机器人的浏览器演示数据。
const robots = ref<RobotStatus[]>([
  { robotCode: 'RB-01', positionName: '清洗间接驳区', position: { x: 5.4, y: 7.1, z: 0, angle: 90 }, battery: 78, taskStatus: 'standby' }
])

// 提供最近五日出入库量的浏览器演示数据。
const dailyInOut = ref<DailyInOut[]>([
  { warehouseCode: 'W-01', date: '2026-08-21', inQty: 5, outQty: 7 },
  { warehouseCode: 'W-01', date: '2026-08-22', inQty: 8, outQty: 6 },
  { warehouseCode: 'W-01', date: '2026-08-23', inQty: 4, outQty: 5 },
  { warehouseCode: 'W-01', date: '2026-08-24', inQty: 7, outQty: 9 },
  { warehouseCode: 'W-01', date: '2026-08-25', inQty: 12, outQty: 15 }
])

// 提供二级界面出入库流水的浏览器演示数据。
const inOutRecords = ref<WarehouseInOutRecord[]>([
  { recordCode: 'IN-0001', direction: 'in', warehouseCode: 'W-01', materialCode: 'M20260002', materialName: '壳体', quantity: 1, unit: '件', binCode: 'LOC-01-01-001', batchNo: 'MB-202607-01', occurTime: '2026-08-25T12:00:00+08:00' },
  { recordCode: 'IN-0002', direction: 'in', warehouseCode: 'W-01', materialCode: 'M20260003', materialName: '堵头', quantity: 6, unit: '件', binCode: 'LOC-01-01-002', batchNo: 'MB-202607-02', occurTime: '2026-08-25T16:21:00+08:00' },
  { recordCode: 'OUT-0001', direction: 'out', warehouseCode: 'W-01', materialCode: 'M20260001', materialName: '阀芯', quantity: 2, unit: '件', binCode: 'LOC-01-02-003', batchNo: 'MB-202607-03', occurTime: '2026-08-25T16:38:00+08:00' },
  { recordCode: 'OUT-0002', direction: 'out', warehouseCode: 'W-02', materialCode: 'M20260005', materialName: '密封圈', quantity: 6, unit: '件', binCode: 'LOC-02-01-006', batchNo: 'MB-202607-04', occurTime: '2026-08-24T14:18:00+08:00' }
])

// 提供工位缺料预警的浏览器演示数据。
const shortages = ref<MaterialShortage[]>([
  { targetStation: '壳体总装工作站', materialCode: 'M20260005', materialName: '密封圈', deliverQty: 6, deliverUnit: '件', shortageStatus: 'responded', deliverTaskCode: 'AGVT-007', deliverStatus: '配送中 · 6分8秒', responseTime: '2026-08-25T16:43:12+08:00' },
  { targetStation: '功能阀装配工作站1', materialCode: 'M20260001', materialName: '阀芯', deliverQty: 2, deliverUnit: '件', shortageStatus: 'pending', deliverTaskCode: 'AGVT-001', deliverStatus: '待响应 · 10分8秒', responseTime: '2026-08-25T16:45:20+08:00' },
  { targetStation: '壳体清洗工作站', materialCode: 'M20260005', materialName: '密封圈', deliverQty: 4, deliverUnit: '件', shortageStatus: 'closed', deliverTaskCode: 'AGVT-003', deliverStatus: '已完成 · 4分8秒', responseTime: '2026-08-25T16:46:30+08:00' }
])

// 提供 UE 场景中可选料盒的浏览器演示数据。
const bins = ref<BinDetail[]>([
  { binCode: 'LOC-01-01-002', rackCode: 'RACK-01-01', occupyStatus: 'occupied', materialCode: 'M20260003', materialName: '堵头', quantity: 6, unit: '件', batchNo: 'MB-202607-02', inTime: '2026-07-29T16:21:00+08:00', expireDate: '2027-02-02' },
  { binCode: 'LOC-01-01-003', rackCode: 'RACK-01-01', occupyStatus: 'empty', materialCode: null, materialName: null, quantity: 0, unit: '件', batchNo: null, inTime: null, expireDate: null }
])

// 提供缺料记录关联的物料呼叫浏览器演示数据。
const materialCalls = ref<MaterialCall[]>([
  { callCode: 'MCALL-021', deliverTaskCode: 'AGVT-001', callTime: '2026-08-25T16:44:30+08:00', callStation: '功能阀装配工作站1', callPerson: 'P-008', callType: '紧急缺料', responseTime: '2026-08-25T16:45:20+08:00', responder: '调度员-01', agvCode: 'AGV-01', arriveTime: null, finishStatus: 'processing', overtimeReason: null },
  { callCode: 'MCALL-020', deliverTaskCode: 'AGVT-007', callTime: '2026-08-25T16:36:10+08:00', callStation: '壳体总装工作站', callPerson: 'P-012', callType: '正常补料', responseTime: '2026-08-25T16:37:02+08:00', responder: '调度员-02', agvCode: 'AGV-02', arriveTime: null, finishStatus: 'processing', overtimeReason: null },
  { callCode: 'MCALL-019', deliverTaskCode: 'AGVT-003', callTime: '2026-08-25T16:38:00+08:00', callStation: '壳体清洗工作站', callPerson: 'P-004', callType: '正常补料', responseTime: '2026-08-25T16:38:45+08:00', responder: 'AGV 自动调度', agvCode: 'AGV-03', arriveTime: '2026-08-25T16:42:08+08:00', finishStatus: 'onTime', overtimeReason: null }
])

// 提供物料追溯的浏览器演示数据。
const materialTraces = ref<MaterialTrace[]>([
  {
    materialCode: 'M20260003', materialType: 'raw', batchNo: 'MB-202607-02',
    inboundNodes: [
      { stepNo: 1, nodeName: '原材料入库', locationName: 'W-01 收货区', eventTime: '2026-07-29T15:42:00+08:00', recordStatus: 'recorded' },
      { stepNo: 2, nodeName: '来料检验', locationName: '来料检验台 01', eventTime: '2026-07-29T16:02:00+08:00', recordStatus: 'recorded' },
      { stepNo: 3, nodeName: '存储库位', locationName: 'LOC-01-01-002', eventTime: '2026-07-29T16:21:00+08:00', recordStatus: 'recorded' }
    ],
    workstationNodes: [
      { stepNo: 4, nodeName: '出库配送', locationName: 'W-01 出库口', eventTime: '2026-08-25T16:38:00+08:00', recordStatus: 'recorded' },
      { stepNo: 5, nodeName: '工位接收', locationName: '壳体总装工作站', eventTime: '2026-08-25T16:43:40+08:00', recordStatus: 'recorded' },
      { stepNo: 6, nodeName: '装配使用', locationName: null, eventTime: null, recordStatus: 'missing' },
      { stepNo: 7, nodeName: '成品入库', locationName: null, eventTime: null, recordStatus: 'missing' }
    ]
  },
  { materialCode: 'M20260001', materialType: 'semi', batchNo: 'MB-202607-03', inboundNodes: [{ stepNo: 1, nodeName: '半成品入库', locationName: '半成品缓存区', eventTime: '2026-08-24T10:20:00+08:00', recordStatus: 'recorded' }], workstationNodes: [{ stepNo: 2, nodeName: '工位接收', locationName: '功能阀装配工作站1', eventTime: '2026-08-25T16:50:00+08:00', recordStatus: 'recorded' }] },
  { materialCode: 'P20260009', materialType: 'finished', batchNo: 'PB-202608-01', inboundNodes: [{ stepNo: 1, nodeName: '成品入库', locationName: '成品库', eventTime: '2026-08-25T14:00:00+08:00', recordStatus: 'recorded' }], workstationNodes: [{ stepNo: 2, nodeName: '成品存储', locationName: 'LOC-03-02-008', eventTime: '2026-08-25T14:06:00+08:00', recordStatus: 'recorded' }] },
  { materialCode: 'WIP20260012', materialType: 'wip', batchNo: 'WIP-202608-12', inboundNodes: [{ stepNo: 1, nodeName: '工序接收', locationName: '壳体清洗工作站', eventTime: '2026-08-25T15:12:00+08:00', recordStatus: 'recorded' }], workstationNodes: [{ stepNo: 2, nodeName: '装配使用', locationName: '壳体总装工作站', eventTime: null, recordStatus: 'missing' }] }
])

// 管理当前打开的仓储物流二级界面。
const activeDetail = ref<WarehouseDetailState | null>(null)

// 记录当前请求 UE 定位的缺料工位，给用户保留清晰的选中反馈。
const focusedShortageTaskCode = ref<string | null>(null)

// 管理中部 UE 场景切换按钮的前端激活状态。
const activeScene = ref<WarehouseSceneKey>('overview')
const sceneTabs: Array<{ key: WarehouseSceneKey; label: string; icon: string }> = [
  { key: 'overview', label: '总览', icon: '▣' },
  { key: 'material', label: '物料 / 料盒', icon: '▤' },
  { key: 'agv-task', label: 'AGV任务', icon: '♨' },
  { key: 'material-call', label: '物料呼叫', icon: '⚑' }
]

// 仅切换按钮激活态，待 UE 确认事件名与 JSON 后再发送场景切换事件。
const handleSceneSwitch = (key: WarehouseSceneKey) => {
  activeScene.value = key
}

// 统计当前 AGV 的各任务状态数量。
const agvStateSummary = computed(() => ({
  executing: agvs.value.filter(item => item.taskStatus === 'executing').length,
  idle: agvs.value.filter(item => item.taskStatus === 'idle').length,
  charging: agvs.value.filter(item => item.taskStatus === 'charging').length,
  fault: agvs.value.filter(item => item.taskStatus === 'fault' || item.faultStatus === 'fault').length
}))

// 生成左上角单车利用率演示条。
const singleAgvUtilization = computed(() => agvs.value.map(item => ({
  code: item.agvCode,
  status: agvTaskStatusText(item.taskStatus),
  value: item.utilization
})))

// 取得最近一日的出入库总量。
const latestDaily = computed(() => dailyInOut.value[dailyInOut.value.length - 1] || null)
const maxDailyQty = computed(() => Math.max(1, ...dailyInOut.value.flatMap(item => [item.inQty, item.outQty])))

// 根据查询词筛选物料追溯记录。
const traceKeyword = ref('M20260003')
const filteredTraces = computed(() => {
  const keyword = traceKeyword.value.trim().toLowerCase()
  if (!keyword) return materialTraces.value
  return materialTraces.value.filter(item => item.materialCode.toLowerCase().includes(keyword))
})

// 统计四类物料追溯数量。
const traceTypeCounts = computed(() => ({
  raw: materialTraces.value.filter(item => item.materialType === 'raw').length,
  semi: materialTraces.value.filter(item => item.materialType === 'semi').length,
  finished: materialTraces.value.filter(item => item.materialType === 'finished').length,
  wip: materialTraces.value.filter(item => item.materialType === 'wip').length
}))

// 将 AGV 任务状态转换为界面文字。
function agvTaskStatusText(status: AgvStatus['taskStatus']) {
  return ({ executing: '执行中', idle: '空闲', charging: '充电中', fault: '故障' } as const)[status]
}

// 根据充电状态和剩余电量选择电量颜色，充电状态优先于电量阈值。
const agvBatteryTone = (agv: AgvStatus) => {
  if (agv.taskStatus === 'charging') return 'charging'
  if (agv.battery <= 20) return 'danger'
  if (agv.battery <= 50) return 'warning'
  return 'normal'
}

// 将机器人任务状态转换为界面文字。
const robotTaskStatusText = (status: RobotStatus['taskStatus']) => ({ standby: '待命', executing: '执行中', abnormal: '异常' }[status])

// 将缺料预警状态转换为界面文字。
const shortageStatusText = (status: MaterialShortage['shortageStatus']) => ({ pending: '未解除', responded: '配送中', closed: '已解除' }[status])

// 统计追溯链路中真正有记录的节点数量。
const traceRecordedCount = (nodes: MaterialTrace['inboundNodes']) => nodes.filter(node => node.recordStatus === 'recorded').length

/**
 * 接口方向：Vue → UE；事件名：onAgvFocus。
 * 点击 AGV 卡片发送 JSON：{ "agvId": "AGV-01", "status": "executing" }。
 * agvId、status 均为必填字符串；status=executing|idle|charging|fault。
 */
const focusAgvInUE = (agv: AgvStatus) => {
  callUE(UE_EVENTS.AGV_FOCUS, { agvId: agv.agvCode, status: agv.taskStatus })
}

// 打开出入库、缺料预警或物料追溯二级界面。
const openInOutDetail = (mode: 'in' | 'out') => { activeDetail.value = { kind: 'inout', mode } }
const openShortageDetail = (selectedTaskCode: string | null = null) => { activeDetail.value = { kind: 'shortages', selectedTaskCode } }
const openTraceDetail = (data: MaterialTrace, mode: 'inbound' | 'flow') => { activeDetail.value = { kind: 'trace', data, mode } }

/**
 * 接口方向：Vue → UE；事件名：onFactoryFocusZone。
 * 点击缺料预警发送 JSON：{ "zoneId": "功能阀装配工作站1", "zoneName": "功能阀装配工作站1" }。
 * zoneId、zoneName 均为必填字符串；当前仓储数据缺少工位编码，暂时都使用唯一工位名称。
 */
const focusShortageStationInUE = (item: MaterialShortage) => {
  focusedShortageTaskCode.value = item.deliverTaskCode
  callUE(UE_EVENTS.FACTORY_FOCUS_ZONE, {
    zoneId: item.targetStation,
    zoneName: item.targetStation
  })
}

// 定义 UE 推送 JSON 校验使用的通用对象类型。
type UnknownRecord = Record<string, unknown>
const isRecord = (value: unknown): value is UnknownRecord => typeof value === 'object' && value !== null && !Array.isArray(value)
const hasStringFields = (value: UnknownRecord, fields: string[]) => fields.every(field => typeof value[field] === 'string')
const hasNumberFields = (value: UnknownRecord, fields: string[]) => fields.every(field => typeof value[field] === 'number' && Number.isFinite(value[field]))
const isNullableString = (value: unknown) => typeof value === 'string' || value === null
const isPosition = (value: unknown) => isRecord(value) && hasNumberFields(value, ['x', 'y', 'z', 'angle'])
const isTraceNode = (value: unknown) => isRecord(value)
  && typeof value.stepNo === 'number' && Number.isFinite(value.stepNo)
  && typeof value.nodeName === 'string'
  && isNullableString(value.locationName)
  && isNullableString(value.eventTime)
  && ['recorded', 'missing'].includes(String(value.recordStatus))

// 校验 UE 推送的仓储物流完整快照。
const parseWarehouseMonitorPayload = (data: unknown): WarehouseMonitorPayload => {
  const payload: unknown = typeof data === 'string' ? JSON.parse(data) : data
  if (!isRecord(payload) || payload.schemaVersion !== '1.1' || typeof payload.pushTime !== 'string' || typeof payload.shiftName !== 'string') throw new Error('基础字段不符合约定')
  if (!isRecord(payload.summary)
    || !hasNumberFields(payload.summary, ['fleetUtilization', 'onTimeTaskCount', 'totalTaskCount'])
    || !(payload.summary.onTimeRate === null || (typeof payload.summary.onTimeRate === 'number' && Number.isFinite(payload.summary.onTimeRate)))) throw new Error('summary 不符合约定')
  if (!Array.isArray(payload.agvs) || !payload.agvs.every(item => isRecord(item)
    && hasStringFields(item, ['agvCode', 'taskStatus', 'faultStatus'])
    && hasNumberFields(item, ['battery', 'speed'])
    && (item.utilization === null || (typeof item.utilization === 'number' && Number.isFinite(item.utilization)))
    && ['executing', 'idle', 'charging', 'fault'].includes(String(item.taskStatus))
    && ['none', 'warning', 'fault'].includes(String(item.faultStatus))
    && isPosition(item.position)
    && isRecord(item.task) && hasStringFields(item.task, ['taskCode', 'startPoint', 'endPoint', 'taskType', 'carrierCode', 'startTime'])
    && (typeof item.task.endTime === 'string' || item.task.endTime === null))) throw new Error('agvs 不符合约定')
  if (!Array.isArray(payload.robots) || !payload.robots.every(item => isRecord(item)
    && hasStringFields(item, ['robotCode', 'positionName', 'taskStatus'])
    && hasNumberFields(item, ['battery'])
    && ['standby', 'executing', 'abnormal'].includes(String(item.taskStatus))
    && isPosition(item.position))) throw new Error('robots 不符合约定')
  if (!Array.isArray(payload.dailyInOut) || !payload.dailyInOut.every(item => isRecord(item)
    && hasStringFields(item, ['warehouseCode', 'date']) && hasNumberFields(item, ['inQty', 'outQty']))) throw new Error('dailyInOut 不符合约定')
  if (!Array.isArray(payload.inOutRecords) || !payload.inOutRecords.every(item => isRecord(item)
    && hasStringFields(item, ['recordCode', 'direction', 'warehouseCode', 'materialCode', 'materialName', 'unit', 'binCode', 'batchNo', 'occurTime'])
    && ['in', 'out'].includes(String(item.direction))
    && hasNumberFields(item, ['quantity']))) throw new Error('inOutRecords 不符合约定')
  if (!Array.isArray(payload.shortages) || !payload.shortages.every(item => isRecord(item)
    && hasStringFields(item, ['targetStation', 'materialCode', 'materialName', 'deliverUnit', 'shortageStatus', 'deliverTaskCode', 'deliverStatus', 'responseTime'])
    && ['pending', 'responded', 'closed'].includes(String(item.shortageStatus))
    && hasNumberFields(item, ['deliverQty']))) throw new Error('shortages 不符合约定')
  if (!Array.isArray(payload.bins) || !payload.bins.every(item => isRecord(item)
    && hasStringFields(item, ['binCode', 'rackCode', 'occupyStatus', 'unit'])
    && ['occupied', 'empty'].includes(String(item.occupyStatus))
    && hasNumberFields(item, ['quantity'])
    && isNullableString(item.materialCode) && isNullableString(item.materialName)
    && isNullableString(item.batchNo) && isNullableString(item.inTime) && isNullableString(item.expireDate))) throw new Error('bins 不符合约定')
  if (!Array.isArray(payload.materialCalls) || !payload.materialCalls.every(item => isRecord(item)
    && hasStringFields(item, ['callCode', 'deliverTaskCode', 'callTime', 'callStation', 'callPerson', 'callType', 'finishStatus'])
    && ['正常补料', '紧急缺料'].includes(String(item.callType))
    && ['onTime', 'overtime', 'processing'].includes(String(item.finishStatus))
    && isNullableString(item.responseTime) && isNullableString(item.responder) && isNullableString(item.agvCode)
    && isNullableString(item.arriveTime) && isNullableString(item.overtimeReason))) throw new Error('materialCalls 不符合约定')
  if (!Array.isArray(payload.materialTraces) || !payload.materialTraces.every(item => isRecord(item)
    && hasStringFields(item, ['materialCode', 'materialType', 'batchNo'])
    && ['raw', 'semi', 'finished', 'wip'].includes(String(item.materialType))
    && Array.isArray(item.inboundNodes) && item.inboundNodes.every(isTraceNode)
    && Array.isArray(item.workstationNodes) && item.workstationNodes.every(isTraceNode))) throw new Error('materialTraces 不符合约定')
  return payload as unknown as WarehouseMonitorPayload
}

/**
 * 接口方向：UE → Vue；函数名：window.ue.interface.updateWarehouseMonitor(data)。
 * UE 按固定周期推送完整快照，data 可直接传 JSON 对象，也可传 JSON.stringify 后的字符串。
 * 接口所需完整 JSON 指令示例：
 * {
 *   "schemaVersion": "1.1", "pushTime": "2026-08-25T16:51:21+08:00", "shiftName": "当前班次",
 *   "summary": { "fleetUtilization": 18.6, "onTimeRate": null, "onTimeTaskCount": 0, "totalTaskCount": 0 },
 *   "agvs": [{
 *     "agvCode": "AGV-01", "battery": 86, "speed": 1.1, "utilization": null,
 *     "taskStatus": "executing", "faultStatus": "none",
 *     "position": { "x": 18.4, "y": 8.2, "z": 0, "angle": 90 },
 *     "task": { "taskCode": "AGVT-001", "startPoint": "清洗间缓存区", "endPoint": "壳体总装工作站",
 *       "taskType": "配送", "carrierCode": "C-001", "startTime": "2026-08-25T16:40:00+08:00", "endTime": null }
 *   }],
 *   "robots": [{
 *     "robotCode": "RB-01", "positionName": "清洗间接驳区", "battery": 78, "taskStatus": "standby",
 *     "position": { "x": 5.4, "y": 7.1, "z": 0, "angle": 90 }
 *   }],
 *   "dailyInOut": [{ "warehouseCode": "W-01", "date": "2026-08-25", "inQty": 12, "outQty": 15 }],
 *   "inOutRecords": [{
 *     "recordCode": "IN-0001", "direction": "in", "warehouseCode": "W-01",
 *     "materialCode": "M20260002", "materialName": "壳体", "quantity": 1, "unit": "件",
 *     "binCode": "LOC-01-01-001", "batchNo": "MB-202607-01", "occurTime": "2026-08-25T12:00:00+08:00"
 *   }],
 *   "shortages": [{
 *     "targetStation": "功能阀装配工作站1", "materialCode": "M20260001", "materialName": "阀芯",
 *     "deliverQty": 2, "deliverUnit": "件", "shortageStatus": "pending", "deliverTaskCode": "AGVT-001",
 *     "deliverStatus": "配送中", "responseTime": "2026-08-25T16:45:20+08:00"
 *   }],
 *   "bins": [{
 *     "binCode": "LOC-01-01-002", "rackCode": "RACK-01-01", "occupyStatus": "occupied",
 *     "materialCode": "M20260003", "materialName": "堵头", "quantity": 6, "unit": "件",
 *     "batchNo": "MB-202607-02", "inTime": "2026-07-29T16:21:00+08:00", "expireDate": "2027-02-02"
 *   }],
 *   "materialCalls": [{
 *     "callCode": "MCALL-021", "deliverTaskCode": "AGVT-001", "callTime": "2026-08-25T16:44:30+08:00",
 *     "callStation": "功能阀装配工作站1", "callPerson": "P-008", "callType": "紧急缺料",
 *     "responseTime": "2026-08-25T16:45:20+08:00", "responder": "调度员-01", "agvCode": "AGV-01",
 *     "arriveTime": null, "finishStatus": "processing", "overtimeReason": null
 *   }],
 *   "materialTraces": [{
 *     "materialCode": "M20260003", "materialType": "raw", "batchNo": "MB-202607-02",
 *     "inboundNodes": [{ "stepNo": 1, "nodeName": "原材料入库", "locationName": "W-01 收货区", "eventTime": "2026-07-29T15:42:00+08:00", "recordStatus": "recorded" }],
 *     "workstationNodes": [{ "stepNo": 4, "nodeName": "出库配送", "locationName": null, "eventTime": null, "recordStatus": "missing" }]
 *   }]
 * }
 * 所有顶层字段必填，八个数组允许传 []；task.endTime 和明细中标注为 null 的字段可为空。
 * onTimeRate 缺少计划完成时间时必须传 null，前端显示“待接入”，不得传伪造准时率。
 * 枚举：taskStatus=executing|idle|charging|fault；faultStatus=none|warning|fault；
 * robot.taskStatus=standby|executing|abnormal；shortageStatus=pending|responded|closed；
 * direction=in|out；occupyStatus=occupied|empty；callType=正常补料|紧急缺料；
 * finishStatus=onTime|overtime|processing；materialType=raw|semi|finished|wip；recordStatus=recorded|missing。
 * 时间统一使用带时区 ISO 8601；日期为 YYYY-MM-DD；速度 m/s、比例 %，数值字段本身不带单位。
 */
const updateWarehouseMonitor = (data: unknown) => {
  try {
    const payload = parseWarehouseMonitorPayload(data)
    summary.value = payload.summary
    agvs.value = payload.agvs
    robots.value = payload.robots
    dailyInOut.value = payload.dailyInOut
    inOutRecords.value = payload.inOutRecords
    shortages.value = payload.shortages
    bins.value = payload.bins
    materialCalls.value = payload.materialCalls
    materialTraces.value = payload.materialTraces
    shiftName.value = payload.shiftName
    lastPushTime.value = payload.pushTime
    dataSourceState.value = 'ue'
  } catch (error) {
    dataSourceState.value = 'invalid'
    console.warn('[WarehouseMonitor] 忽略不符合接口约定的 UE 推送，继续显示上一帧数据:', error)
  }
}

// 复用现有 UE → Vue 注册方式接收仓储物流快照。
registerUEInterfaceFunction('updateWarehouseMonitor', updateWarehouseMonitor)

/**
 * 接口方向：UE → Vue；函数名：window.ue.interface.openWarehouseBinDetail(data)。
 * UE 点击中央场景料盒时调用，所需 JSON：{ "binCode": "LOC-01-01-002" }。
 * binCode 为必填字符串，必须对应最近一帧 updateWarehouseMonitor.bins[].binCode。
 */
const openWarehouseBinDetail = (data: unknown) => {
  try {
    const payload: unknown = typeof data === 'string' ? JSON.parse(data) : data
    if (!isRecord(payload) || typeof payload.binCode !== 'string') throw new Error('binCode 不符合约定')
    const bin = bins.value.find(item => item.binCode === payload.binCode)
    if (!bin) throw new Error(`未找到料盒 ${payload.binCode}`)
    activeDetail.value = { kind: 'bin', data: bin }
  } catch (error) {
    console.warn('[WarehouseMonitor] 忽略不符合接口约定的料盒详情指令:', error)
  }
}

// 复用现有 UE → Vue 注册方式接收料盒详情打开指令。
registerUEInterfaceFunction('openWarehouseBinDetail', openWarehouseBinDetail)
</script>

<template>
  <!-- 构建仓储物流页面的左侧、透明中部和右侧布局。 -->
  <main class="warehouse-monitor" data-testid="warehouse-monitor">
    <!-- 左侧展示 AGV 利用率、运行状态和具身机器人。 -->
    <aside class="warehouse-left">
      <section class="panel agv-stat-panel">
        <header class="panel-header">
          <span class="panel-title">AGV 数据统计</span>
          <span class="panel-meta">{{ shiftName }} · {{ dataSourceState === 'mock' ? 'Mock' : 'UE' }}</span>
        </header>

        <!-- 展示车队利用率和任务准时率。 -->
        <div class="agv-stat-content">
          <div class="fleet-stat">
            <span class="section-label">▌ 车队利用率</span>
            <strong>{{ summary.fleetUtilization.toFixed(1) }}<small>%</small></strong>
            <div class="metric-progress"><i :style="{ width: `${Math.min(100, summary.fleetUtilization)}%` }"></i></div>
            <p><b>{{ agvStateSummary.executing }}</b> 台计入　<em>{{ agvStateSummary.charging }}</em> 台充电</p>
            <div class="ontime-card">
              <span>● 任务准时率</span>
              <strong v-if="summary.onTimeRate !== null">{{ summary.onTimeRate.toFixed(1) }}<small>%</small></strong>
              <strong v-else class="pending-value">待接入</strong>
              <div class="metric-progress"><i :style="{ width: `${summary.onTimeRate === null ? 0 : Math.min(100, summary.onTimeRate)}%` }"></i></div>
              <small>按时任务 {{ summary.onTimeTaskCount }} / {{ summary.totalTaskCount }} · {{ dataSourceState === 'mock' ? 'Mock' : 'UE' }}</small>
            </div>
          </div>

          <!-- 展示单车利用率。 -->
          <div class="single-utilization">
            <div class="single-title"><span>单车利用率</span><small>{{ agvs.length }} 台</small></div>
            <div v-for="item in singleAgvUtilization" :key="item.code" class="single-row">
              <div><strong>{{ item.code }}</strong><small>{{ item.status }}</small></div>
              <i><b :style="{ width: `${item.value === null ? 0 : Math.min(100, item.value)}%` }"></b></i>
              <em>{{ item.value === null ? '—' : `${item.value.toFixed(1)}%` }}</em>
            </div>
          </div>
        </div>
      </section>

      <section class="panel mobile-panel">
        <header class="panel-header">
          <span class="panel-title">移动执行设备</span>
          <span class="panel-meta">{{ agvs.length }} 台 AGV · {{ robots.length }} 台机器人</span>
        </header>

        <!-- 展示 AGV 运行状态卡片。 -->
        <div class="subsection-head"><strong>♨ AGV 运行状态</strong><small>{{ agvs.length }} 台</small></div>
        <div class="agv-card-grid">
          <button v-for="agv in agvs" :key="agv.agvCode" class="agv-card" :class="agv.taskStatus" @click="focusAgvInUE(agv)">
            <div class="agv-card-head"><strong>{{ agv.agvCode }}</strong><span :class="agv.taskStatus">● {{ agvTaskStatusText(agv.taskStatus) }}</span></div>
            <!-- 电量标志参考 Lucide BatteryMedium 线性图标，内联使用以避免增加依赖。 -->
            <div class="battery-row" :class="agvBatteryTone(agv)"><span><svg class="battery-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 10v4"/><rect x="2" y="6" width="16" height="12" rx="2"/><path v-if="agv.taskStatus === 'charging'" class="battery-lightning" d="M10.8 7.5 7.6 12h2.5L9 16.5l4.2-5.8h-2.5l1.8-3.2z"/><template v-else><path d="M10 14v-4"/><path d="M6 14v-4"/></template></svg>电量</span><b>{{ agv.battery }}%</b></div>
            <div class="battery-track" :class="agvBatteryTone(agv)"><i :style="{ width: `${Math.min(100, agv.battery)}%` }"></i></div>
            <div class="agv-card-foot"><span>运行速度<strong>{{ agv.speed.toFixed(1) }}<small> m/s</small></strong></span><span>故障状态<strong :class="agv.faultStatus">{{ agv.faultStatus === 'none' ? '正常' : agv.faultStatus === 'warning' ? '提示' : '故障' }}</strong></span><i>›</i></div>
          </button>
        </div>

        <!-- 提示 AGV 异常状态入口。 -->
        <div class="agv-alert-hint">▲ 失联 / 低电量 / 故障 / 任务超时</div>

        <!-- 展示具身机器人状态。 -->
        <div class="subsection-head robot-head"><strong>♟ 具身机器人运行状态</strong></div>
        <article v-for="robot in robots" :key="robot.robotCode" class="robot-card">
          <div class="robot-avatar">♙</div>
          <div class="robot-position"><span>当前位置</span><strong>{{ robot.positionName }}</strong></div>
          <div class="robot-battery"><span>剩余电量</span><strong>{{ robot.battery }}%</strong><i><b :style="{ width: `${robot.battery}%` }"></b></i></div>
          <div class="robot-task"><span>任务状态</span><b :class="robot.taskStatus">● {{ robotTaskStatusText(robot.taskStatus) }}</b></div>
        </article>
      </section>
    </aside>

    <!-- 中部完全透明，仅保留 UE 场景切换按钮。 -->
    <section class="warehouse-center-transparent" data-testid="warehouse-center-transparent">
      <nav class="warehouse-scene-tabs" data-testid="warehouse-scene-tabs" aria-label="仓储场景切换">
        <button
          v-for="tab in sceneTabs"
          :key="tab.key"
          :class="{ active: activeScene === tab.key }"
          :aria-pressed="activeScene === tab.key"
          @click="handleSceneSwitch(tab.key)"
        >
          <span>{{ tab.icon }}</span>{{ tab.label }}
        </button>
      </nav>
    </section>

    <!-- 右侧展示出入库量、缺料预警和物料追溯。 -->
    <aside class="warehouse-right">
      <section class="panel daily-panel">
        <header class="panel-header">
          <span class="panel-title">日出入库量统计</span>
          <button class="panel-link" data-testid="open-inout-detail" @click="openInOutDetail('in')">查看明细 ›</button>
        </header>

        <!-- 展示最近日期和当日出入库总量。 -->
        <div class="daily-toolbar"><span>▣ {{ latestDaily?.date || '—' }}</span><small>{{ dataSourceState === 'mock' ? '演示数据' : '定时推送' }}</small></div>
        <div class="daily-totals">
          <button @click="openInOutDetail('in')"><span>↪ 日入库量</span><strong>{{ latestDaily?.inQty ?? 0 }}<small> 件</small></strong></button>
          <button @click="openInOutDetail('out')"><span>↩ 日出库量</span><strong>{{ latestDaily?.outQty ?? 0 }}<small> 件</small></strong></button>
        </div>

        <!-- 使用 CSS 柱图展示最近五日出入库趋势。 -->
        <div class="daily-chart" aria-label="最近五日出入库趋势">
          <div v-for="item in dailyInOut.slice(-5)" :key="item.date" class="day-column">
            <div class="bar-pair"><i class="in" :style="{ height: `${item.inQty / maxDailyQty * 100}%` }"></i><i class="out" :style="{ height: `${item.outQty / maxDailyQty * 100}%` }"></i></div>
            <small>{{ item.date.slice(5) }}</small>
          </div>
        </div>
        <div class="chart-legend"><span><i class="in"></i> 入库</span><span><i class="out"></i> 出库</span></div>
      </section>

      <section class="panel shortage-panel">
        <header class="panel-header">
          <span class="panel-title">工位缺料预警</span>
          <button class="panel-link" data-testid="open-shortage-detail" @click="openShortageDetail()">查看全部 ›</button>
        </header>

        <!-- 展示缺料工位、物料和配送状态。 -->
        <div class="shortage-list">
          <button
            v-for="item in shortages"
            :key="`${item.targetStation}-${item.materialCode}`"
            :class="[item.shortageStatus, { focused: focusedShortageTaskCode === item.deliverTaskCode }]"
            :aria-label="`定位缺料工位 ${item.targetStation}`"
            @click="focusShortageStationInUE(item)"
          >
            <div><span>目标工位</span><strong>{{ item.targetStation }}</strong><small :class="item.shortageStatus">{{ shortageStatusText(item.shortageStatus) }}</small></div>
            <div><span>缺料物料</span><strong>{{ item.materialCode }} <small>{{ item.materialName }}</small></strong><span>配送任务号</span><b>{{ item.deliverTaskCode }}</b></div>
            <div><span>配送数量</span><strong class="qty">{{ item.deliverQty }} {{ item.deliverUnit }}</strong><span>配送状态 / 响应时间</span><b>{{ item.deliverStatus }}</b></div>
            <i>›</i>
          </button>
          <div v-if="shortages.length === 0" class="warehouse-empty">UE 本次推送无缺料预警</div>
        </div>
      </section>

      <section class="panel trace-panel">
        <header class="panel-header">
          <span class="panel-title">物料全链路追溯</span>
          <span class="panel-meta">按物料编码查询</span>
        </header>

        <!-- 展示物料类型数量。 -->
        <div class="trace-counts">
          <div><span>原材料</span><strong>{{ traceTypeCounts.raw }}</strong></div>
          <div><span>半成品</span><strong>{{ traceTypeCounts.semi }}</strong></div>
          <div><span>成品</span><strong>{{ traceTypeCounts.finished }}</strong></div>
          <div><span>在制品</span><strong>{{ traceTypeCounts.wip }}</strong></div>
        </div>

        <!-- 提供物料编码的前端筛选。 -->
        <label class="trace-search"><span>⌕</span><input v-model="traceKeyword" placeholder="输入物料编码" /><button>查询</button></label>

        <!-- 展示入库过程和工位流转动线的节点覆盖情况。 -->
        <div class="trace-cards">
          <article v-for="trace in filteredTraces" :key="trace.materialCode">
            <div class="trace-icon">↪</div>
            <div><span>01 · 物料入库过程</span><strong>{{ traceRecordedCount(trace.inboundNodes) }}/{{ trace.inboundNodes.length }} 个节点有记录</strong></div>
            <button @click="openTraceDetail(trace, 'inbound')">查看详情 ›</button>
          </article>
          <article v-for="trace in filteredTraces" :key="`${trace.materialCode}-route`">
            <div class="trace-icon">➤</div>
            <div><span>02 · 物料工位流转动线</span><strong>{{ traceRecordedCount(trace.workstationNodes) }}/{{ trace.workstationNodes.length }} 个节点有记录</strong></div>
            <button @click="openTraceDetail(trace, 'flow')">查看详情 ›</button>
          </article>
          <div v-if="filteredTraces.length === 0" class="warehouse-empty">未找到对应物料追溯记录</div>
        </div>
        <div class="source-note">{{ dataSourceLabel }}</div>
      </section>
    </aside>
  </main>

  <!-- 在当前驾驶舱内显示仓储物流二级界面。 -->
  <WarehouseDetailDialog
    v-if="activeDetail"
    :detail="activeDetail"
    :in-out-records="inOutRecords"
    :shortages="shortages"
    :material-calls="materialCalls"
    @close="activeDetail = null"
  />
</template>

<style scoped>
.warehouse-monitor {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 8px;
  overflow: hidden;
  background: transparent;
}

.warehouse-monitor button, .warehouse-monitor input, .warehouse-monitor select { font-family: inherit; }

.warehouse-left, .warehouse-right { min-height: 0; display: grid; gap: 8px; flex-shrink: 0; }
.warehouse-left { width: 350px; grid-template-rows: minmax(0, .72fr) minmax(0, 1.65fr); }
.warehouse-right { width: 390px; grid-template-rows: minmax(0, .86fr) minmax(0, .9fr) minmax(0, 1fr); }
.warehouse-left > .panel, .warehouse-right > .panel { min-height: 0; display: flex; flex-direction: column; background: linear-gradient(180deg, rgba(0, 30, 60, .85), rgba(0, 20, 45, .72)); border-color: var(--panel-border); backdrop-filter: blur(6px); box-shadow: inset 0 1px 0 rgba(0, 212, 255, .06); }
.warehouse-center-transparent { position: relative; flex: 1; min-width: 0; min-height: 0; background: transparent; pointer-events: none; }
.warehouse-empty { min-height: 48px; display: grid; place-items: center; color: #5f879c; font-size: 9px; }

.panel-header { gap: 8px; }
.panel-title { flex: 1; color: var(--primary-blue); font-size: 12px; font-weight: 600; }
.panel-meta { color: var(--text-secondary); font-size: 9px; font-weight: 400; opacity: .72; }
.panel-link { border: 0; background: transparent; color: #48ddf6; font-size: 9px; cursor: pointer; }.panel-link:hover { color: #effcff; }

.agv-stat-content { min-height: 0; flex: 1; display: grid; grid-template-columns: 46% 54%; padding: 9px 10px; }
.fleet-stat { min-width: 0; padding-right: 12px; border-right: 1px solid rgba(0, 212, 255, .12); }
.section-label { display: block; color: #9ac4d7; font-size: 9px; }
.fleet-stat > strong { display: block; margin: 7px 0 5px; color: #28e3ff; font: 700 32px/1 Consolas, monospace; text-shadow: 0 0 10px rgba(0, 212, 255, .45); }
.fleet-stat strong small { font-size: 10px; }
.metric-progress { height: 5px; overflow: hidden; border-radius: 5px; background: rgba(0, 212, 255, .12); }
.metric-progress i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #25dcb2, #44e9ff); box-shadow: 0 0 7px rgba(45, 226, 223, .58); }
.fleet-stat > p { margin-top: 5px; color: #6e98ab; font-size: 7px; }.fleet-stat > p b { color: #30e3b4; }.fleet-stat > p em { color: #c884ff; font-style: normal; }
.ontime-card { margin-top: 7px; padding: 8px; border: 1px solid rgba(0, 212, 255, .13); border-radius: 5px; background: rgba(0, 75, 95, .12); }
.ontime-card > span { color: #75aabf; font-size: 8px; }.ontime-card > strong { float: right; margin-top: -2px; color: #2fe4b9; font: 700 19px Consolas, monospace; }.ontime-card > strong.pending-value { color: #ffbd42; font: 700 12px sans-serif; }.ontime-card .metric-progress { clear: both; margin: 8px 0 5px; }.ontime-card > small { color: #537a8e; font-size: 7px; }

.single-utilization { min-width: 0; padding-left: 12px; }
.single-title { display: flex; justify-content: space-between; margin-bottom: 6px; color: #b8dce9; font-size: 9px; }.single-title small { color: #5e8ba1; font-size: 8px; }
.single-row { display: grid; grid-template-columns: 1fr 38px 42px; align-items: center; gap: 6px; min-height: 36px; border-bottom: 1px solid rgba(0, 212, 255, .08); }
.single-row div strong, .single-row div small { display: block; }.single-row div strong { color: #e2f6fc; font: 700 9px Consolas, monospace; }.single-row div small { margin-top: 2px; color: #5e91a8; font-size: 7px; }
.single-row > i { height: 4px; overflow: hidden; border-radius: 3px; background: rgba(0, 212, 255, .13); }.single-row > i b { display: block; height: 100%; background: #36dff6; }.single-row > em { color: #32e2ff; font: 700 10px Consolas, monospace; font-style: normal; text-align: right; }

.subsection-head { min-height: 33px; display: flex; align-items: center; justify-content: space-between; padding: 0 11px; border-bottom: 1px solid rgba(0, 212, 255, .12); color: #ccecf5; font-size: 10px; }.subsection-head strong { color: #50dfff; }.subsection-head small { color: #6c9cb2; font-size: 8px; }
.agv-card-grid { min-height: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; padding: 8px 10px; }
.agv-card { min-width: 0; min-height: 108px; padding: 9px 10px; border: 1px solid rgba(0, 212, 255, .16); border-radius: 5px; background: linear-gradient(145deg, rgba(0, 71, 109, .32), rgba(0, 31, 57, .32)); color: inherit; text-align: left; cursor: pointer; }.agv-card:hover { border-color: rgba(0, 212, 255, .5); background: linear-gradient(145deg, rgba(0, 92, 132, .42), rgba(0, 42, 72, .4)); }
.agv-card-head { display: flex; align-items: center; justify-content: space-between; }.agv-card-head strong { color: #e7f8ff; font: 700 13px Consolas, monospace; }.agv-card-head span { padding: 3px 6px; border-radius: 10px; background: rgba(0, 212, 255, .1); color: #40e3ff; font-size: 7px; }.agv-card-head span.idle { color: #8ba5b3; }.agv-card-head span.charging { color: #d884ff; }.agv-card-head span.fault { color: #ff5477; }
.battery-row { display: flex; justify-content: space-between; margin-top: 17px; color: #77a4b8; font-size: 8px; }.battery-row > span { display: inline-flex; align-items: center; gap: 4px; }.battery-icon { width: 12px; height: 12px; flex: 0 0 12px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; shape-rendering: geometricPrecision; }.battery-lightning { fill: currentColor; stroke: none; }.battery-row b { font: 700 19px Consolas, monospace; }.battery-track { height: 5px; margin: 5px 0 13px; overflow: hidden; border-radius: 4px; background: rgba(0, 212, 255, .1); }.battery-track i { display: block; height: 100%; border-radius: inherit; }
.battery-row.normal, .battery-row.normal b { color: #42e6ad; }.battery-track.normal i { background: linear-gradient(90deg, #28d79f, #50efc4); box-shadow: 0 0 7px rgba(66, 230, 173, .42); }
.battery-row.warning, .battery-row.warning b { color: #ffbd42; }.battery-track.warning i { background: linear-gradient(90deg, #f29f35, #ffd15c); box-shadow: 0 0 7px rgba(255, 189, 66, .42); }
.battery-row.danger, .battery-row.danger b { color: #ff5477; }.battery-track.danger i { background: linear-gradient(90deg, #f43f64, #ff718b); box-shadow: 0 0 7px rgba(255, 84, 119, .5); }
.battery-row.charging, .battery-row.charging b { color: #d884ff; }.battery-track.charging i { background: linear-gradient(90deg, #9b63ff, #e08bff, #9b63ff); background-size: 200% 100%; box-shadow: 0 0 8px rgba(216, 132, 255, .52); animation: battery-charging-flow 1.4s linear infinite; }
@keyframes battery-charging-flow { to { background-position: -200% 0; } }
@media (prefers-reduced-motion: reduce) { .battery-track.charging i { animation: none; } }
.agv-card-foot { display: grid; grid-template-columns: 1fr 1fr 8px; gap: 5px; }.agv-card-foot > span { color: #698fa3; font-size: 7px; }.agv-card-foot > span strong { display: block; margin-top: 3px; color: #dff6fc; font: 700 10px Consolas, monospace; }.agv-card-foot strong.none { color: #dff6fc; }.agv-card-foot strong.warning { color: #ffbd42; }.agv-card-foot strong.fault { color: #ff5477; }.agv-card-foot > i { align-self: end; color: #33e1ff; font-style: normal; }
.agv-alert-hint { padding: 5px 11px 7px; color: #ffb836; font-size: 8px; }
.robot-head { border-top: 1px solid rgba(0, 212, 255, .1); }
.robot-card { display: grid; grid-template-columns: 58px 1.3fr 1fr; grid-template-rows: 1fr 29px; gap: 6px; margin: 8px 10px 10px; padding: 8px; border: 1px solid rgba(0, 212, 255, .15); border-radius: 5px; background: rgba(0, 68, 102, .18); }
.robot-avatar { grid-row: 1 / 3; display: grid; place-items: center; border-radius: 5px; background: rgba(236, 248, 250, .9); color: #274d61; font-size: 31px; }.robot-position, .robot-battery { padding: 4px 7px; border: 1px solid rgba(0, 212, 255, .1); }.robot-position span, .robot-battery span, .robot-task span { display: block; color: #6c97aa; font-size: 7px; }.robot-position strong { display: block; margin-top: 4px; color: #e0f5fb; font-size: 10px; }.robot-battery strong { float: right; margin-top: -10px; color: #38e1ff; font: 700 14px Consolas, monospace; }.robot-battery i { display: block; clear: both; height: 4px; margin-top: 6px; border-radius: 3px; background: rgba(0, 212, 255, .12); }.robot-battery i b { display: block; height: 100%; background: #3ce0d3; }.robot-task { grid-column: 2 / 4; display: flex; align-items: center; justify-content: space-between; padding: 4px 8px; border: 1px solid rgba(0, 212, 255, .1); }.robot-task b { color: #36e4a9; font-size: 8px; }

.warehouse-scene-tabs { position: absolute; left: 50%; bottom: 8px; transform: translateX(-50%); display: flex; z-index: 5; padding: 3px; border: 1px solid rgba(0, 212, 255, .34); border-radius: 3px; background: rgba(0, 25, 48, .88); box-shadow: 0 0 14px rgba(0, 212, 255, .12); pointer-events: auto; }
.warehouse-scene-tabs button { display: flex; align-items: center; gap: 5px; min-height: 31px; padding: 0 11px; border: 0; border-right: 1px solid rgba(0, 212, 255, .14); background: transparent; color: #80a9bb; font-size: 9px; white-space: nowrap; cursor: pointer; }.warehouse-scene-tabs button:last-child { border-right: 0; }.warehouse-scene-tabs button:hover { color: #d7f8ff; background: rgba(0, 212, 255, .08); }.warehouse-scene-tabs button.active { color: #4ce8ff; background: rgba(0, 212, 255, .13); box-shadow: inset 0 -2px 0 #30e6ff; }.warehouse-scene-tabs button span { color: #32dbf5; font-size: 12px; }

.daily-toolbar { display: flex; justify-content: space-between; padding: 8px 10px 4px; color: #6f9caf; font-size: 8px; }.daily-toolbar small { color: #547e91; }
.daily-totals { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 0 10px 5px; }.daily-totals button { display: flex; align-items: center; justify-content: space-between; padding: 6px 8px; border: 1px solid rgba(0, 212, 255, .11); background: rgba(0, 65, 101, .14); text-align: left; cursor: pointer; }.daily-totals button:hover { border-color: rgba(0, 212, 255, .38); background: rgba(0, 96, 132, .22); }.daily-totals span { color: #a6c8d5; font-size: 9px; }.daily-totals strong { color: #def8ff; font: 700 15px Consolas, monospace; }.daily-totals button:first-child span { color: #37e4ff; }.daily-totals button:last-child span { color: #42e7b2; }.daily-totals strong small { color: #6a9aaf; font-size: 7px; }
.daily-chart { min-height: 86px; flex: 1; display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; align-items: end; margin: 2px 12px 0; padding: 7px 12px 3px; border-left: 1px solid rgba(0, 212, 255, .08); border-bottom: 1px solid rgba(0, 212, 255, .12); background: repeating-linear-gradient(to top, rgba(0, 212, 255, .06) 0 1px, transparent 1px 22px); }.day-column { height: 100%; display: grid; grid-template-rows: 1fr 14px; align-items: end; }.bar-pair { height: 100%; display: flex; align-items: end; justify-content: center; gap: 4px; }.bar-pair i { width: 9px; min-height: 2px; border-radius: 2px 2px 0 0; }.bar-pair i.in { background: #35dff5; box-shadow: 0 0 6px rgba(53, 223, 245, .35); }.bar-pair i.out { background: #43dfad; box-shadow: 0 0 6px rgba(67, 223, 173, .35); }.day-column small { color: #5e8498; font: 7px Consolas, monospace; text-align: center; }.chart-legend { display: flex; justify-content: center; gap: 15px; padding: 4px 0 7px; color: #6d98aa; font-size: 7px; }.chart-legend i { display: inline-block; width: 7px; height: 4px; margin-right: 3px; }.chart-legend i.in { background: #35dff5; }.chart-legend i.out { background: #43dfad; }

.shortage-list { min-height: 0; flex: 1; display: flex; flex-direction: column; gap: 6px; overflow-y: auto; padding: 8px 10px; }.shortage-list > button { display: grid; grid-template-columns: 1.2fr 1fr .86fr 8px; align-items: center; gap: 7px; min-height: 61px; padding: 7px 8px; border: 1px solid rgba(0, 212, 255, .1); border-left: 3px solid #43e1ad; border-radius: 3px; background: rgba(0, 61, 92, .18); color: inherit; text-align: left; cursor: pointer; }.shortage-list > button:hover { border-color: rgba(0, 212, 255, .38); background: rgba(0, 82, 116, .25); }.shortage-list > button.focused { border-color: rgba(51, 225, 255, .68); background: rgba(0, 115, 150, .3); box-shadow: inset 0 0 14px rgba(0, 212, 255, .12), 0 0 8px rgba(0, 212, 255, .12); }.shortage-list > button.pending { border-left-color: #ff5578; }.shortage-list > button > div { min-width: 0; }.shortage-list span { display: block; color: #5c879b; font-size: 7px; }.shortage-list strong { display: block; margin: 2px 0 4px; overflow: hidden; color: #dff6fc; font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }.shortage-list strong small { color: #6b95a8; font-size: 7px; }.shortage-list small.pending { color: #ff5578; }.shortage-list small.responded, .shortage-list small.closed { color: #43e1ad; }.shortage-list b { display: block; margin-top: 2px; overflow: hidden; color: #bcdce7; font-size: 7px; text-overflow: ellipsis; white-space: nowrap; }.shortage-list strong.qty { color: #36e2ff; font: 700 13px Consolas, monospace; }.shortage-list > button > i { color: #33e0ff; font-style: normal; }

.trace-counts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding: 8px 9px 6px; }.trace-counts div { display: flex; align-items: center; justify-content: space-between; min-width: 0; padding: 7px; border: 1px solid rgba(0, 212, 255, .11); background: rgba(0, 68, 102, .14); }.trace-counts span { color: #81aabc; font-size: 8px; }.trace-counts strong { color: #36e1ff; font: 700 13px Consolas, monospace; }
.trace-search { display: flex; align-items: center; height: 30px; margin: 0 9px 7px; border: 1px solid rgba(0, 212, 255, .17); background: rgba(0, 56, 89, .16); }.trace-search > span { padding-left: 8px; color: #3bdfff; }.trace-search input { min-width: 0; flex: 1; padding: 0 7px; border: 0; outline: 0; background: transparent; color: #d4f4fb; font: 9px Consolas, monospace; }.trace-search button { align-self: stretch; padding: 0 13px; border: 0; border-left: 1px solid rgba(0, 212, 255, .18); background: rgba(0, 160, 205, .35); color: #e7fbff; font-size: 10px; cursor: pointer; }
.trace-cards { min-height: 0; flex: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; overflow-y: auto; padding: 0 9px 7px; }.trace-cards article { min-width: 0; display: grid; grid-template-columns: 32px 1fr; gap: 7px; align-items: center; padding: 7px; border: 1px solid rgba(0, 212, 255, .11); background: rgba(0, 55, 88, .15); }.trace-icon { grid-row: 1 / 3; width: 29px; height: 29px; display: grid; place-items: center; border: 1px solid rgba(0, 212, 255, .3); border-radius: 50%; color: #3de2ff; background: rgba(0, 212, 255, .08); }.trace-cards article > div:nth-child(2) { min-width: 0; }.trace-cards span, .trace-cards strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.trace-cards span { color: #709bad; font-size: 7px; }.trace-cards strong { margin-top: 3px; color: #e1f6fc; font-size: 8px; }.trace-cards button { grid-column: 2; justify-self: end; border: 0; background: transparent; color: #42dcf6; font-size: 7px; cursor: pointer; }.source-note { padding: 0 10px 7px; color: #577f92; font-size: 7px; text-align: right; }

@media (max-width: 1450px) {
  .warehouse-left { width: 315px; }
  .warehouse-right { width: 350px; }
  .agv-card { min-height: 102px; }
  .warehouse-scene-tabs button { padding: 0 8px; }
}
</style>
