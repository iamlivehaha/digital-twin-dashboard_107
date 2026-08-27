<script setup lang="ts">
import { computed, ref } from 'vue'
import DeviceDetailDialog from './DeviceDetailDialog.vue'
import { callUE, registerUEInterfaceFunction, UE_EVENTS } from '../utils/ue-bridge'
import type {
  DeviceAlarm,
  DeviceEfficiency,
  DeviceGanttItem,
  DeviceInspection,
  DeviceLedger,
  DeviceMonitorPayload,
  DeviceParams,
  DeviceRunState,
  DeviceStatus
} from '../types/device'

// 提供设备监测页面的演示快照，真实 UE 推送成功后会整体替换。
const mockPayload: DeviceMonitorPayload = {
  schemaVersion: '1.0',
  pushTime: '2026-07-29T16:00:00+08:00',
  ledgers: [
    { equipCode: 'ASSET-EQ-0105', equipMachineName: 'DDV2精密装配设备-001', model: 'MF-ASSEMBLY-06', vendor: '博世力士乐', workStationName: '功能阀装配工作站2', ip: '10.20.10.61' },
    { equipCode: 'ASSET-EQ-0203', equipMachineName: '胶圈检测设备-001', model: 'MF-INSPECT-02', vendor: '待接入', workStationName: '壳体装配准备工作站', ip: '10.20.20.18' },
    { equipCode: 'ASSET-EQ-0223', equipMachineName: '壳体调试设备1-001', model: 'MF-DEBUG-01', vendor: '待接入', workStationName: '壳体调试工作站', ip: '10.20.20.38' },
    { equipCode: 'ASSET-EQ-0406', equipMachineName: '整形压装设备-001', model: 'MF-PRESS-04', vendor: '待接入', workStationName: '活塞装配工作站', ip: '10.20.40.21' },
    { equipCode: 'ASSET-EQ-0416', equipMachineName: '作动筒调试设备-001', model: 'MF-DEBUG-04', vendor: '待接入', workStationName: '作动筒调试工作站', ip: '10.20.40.36' },
    { equipCode: 'ASSET-EQ-0522', equipMachineName: '作动器调试设备5-001', model: 'MF-DEBUG-05', vendor: '待接入', workStationName: '作动器调试工作站', ip: '10.20.50.42' },
    { equipCode: 'ASSET-EQ-0534', equipMachineName: '智能视觉识别设备-001', model: 'MF-VISION-01', vendor: '待接入', workStationName: '外观检测工作站', ip: '10.20.50.54' }
  ],
  statuses: [
    { equipCode: 'ASSET-EQ-0105', equipMachineName: 'DDV2精密装配设备-001', equipStatus: 'online' },
    { equipCode: 'ASSET-EQ-0203', equipMachineName: '胶圈检测设备-001', equipStatus: 'online' },
    { equipCode: 'ASSET-EQ-0223', equipMachineName: '壳体调试设备1-001', equipStatus: 'online' },
    { equipCode: 'ASSET-EQ-0406', equipMachineName: '整形压装设备-001', equipStatus: 'online' },
    { equipCode: 'ASSET-EQ-0416', equipMachineName: '作动筒调试设备-001', equipStatus: 'offline' },
    { equipCode: 'ASSET-EQ-0522', equipMachineName: '作动器调试设备5-001', equipStatus: 'maintain' },
    { equipCode: 'ASSET-EQ-0534', equipMachineName: '智能视觉识别设备-001', equipStatus: 'fault' }
  ],
  params: [
    { equipCode: 'ASSET-EQ-0105', temperature: 35.6, pressure: null, voltage: 220.3, current: 5, torque: null, speed: 1455, displacement: null, airPressure: null, alarmStatus: 'normal', updateTime: '2026-07-29T16:00:00+08:00' },
    { equipCode: 'ASSET-EQ-0203', temperature: 32.1, pressure: 0.6, voltage: 219.8, current: 4.7, torque: null, speed: null, displacement: 0.02, airPressure: 0.6, alarmStatus: 'normal', updateTime: '2026-07-29T16:00:00+08:00' },
    { equipCode: 'ASSET-EQ-0534', temperature: 48.2, pressure: null, voltage: 218.6, current: 7.9, torque: null, speed: null, displacement: null, airPressure: null, alarmStatus: 'fault', updateTime: '2026-07-29T16:00:00+08:00' }
  ],
  alarms: [
    { equipCode: 'ASSET-EQ-0105', alarmCode: 'EQ-1020', alarmName: '设备节拍超时', alarmLevel: 'P3', occurTime: '2026-07-29T17:35:00+08:00', recoverTime: '2026-07-29T17:43:00+08:00' },
    { equipCode: 'ASSET-EQ-0534', alarmCode: 'EQ-1019', alarmName: '运行参数越限', alarmLevel: 'P1', occurTime: '2026-07-29T17:10:00+08:00', recoverTime: null },
    { equipCode: 'ASSET-EQ-0416', alarmCode: 'EQ-1018', alarmName: '设备连接中断', alarmLevel: 'P2', occurTime: '2026-07-29T16:45:00+08:00', recoverTime: null }
  ],
  inspections: [
    { equipCode: 'ASSET-EQ-0105', planCode: 'INS-001', planName: '下一次日常点检计划', planDate: '2026-07-30T10:00:00+08:00', finishDate: null, status: 'pending', type: 'inspection' },
    { equipCode: 'ASSET-EQ-0105', planCode: 'MNT-001', planName: '下一次周期保养计划', planDate: '2026-08-05T12:00:00+08:00', finishDate: null, status: 'pending', type: 'maintain' },
    { equipCode: 'ASSET-EQ-0203', planCode: 'INS-002', planName: '日常点检', planDate: '2026-07-29T08:00:00+08:00', finishDate: '2026-07-29T08:20:00+08:00', status: 'completed', type: 'inspection' },
    { equipCode: 'ASSET-EQ-0522', planCode: 'MNT-002', planName: '周期保养', planDate: '2026-07-29T09:00:00+08:00', finishDate: '2026-07-29T10:10:00+08:00', status: 'completed', type: 'maintain' }
  ],
  gantt: [
    { equipCode: 'ASSET-EQ-0105', state: 'running', startTime: '2026-07-29T08:00:00+08:00', endTime: '2026-07-29T11:10:00+08:00', fault: null },
    { equipCode: 'ASSET-EQ-0105', state: 'idle', startTime: '2026-07-29T11:10:00+08:00', endTime: '2026-07-29T11:35:00+08:00', fault: null },
    { equipCode: 'ASSET-EQ-0105', state: 'running', startTime: '2026-07-29T11:35:00+08:00', endTime: null, fault: null },
    { equipCode: 'ASSET-EQ-0203', state: 'running', startTime: '2026-07-29T08:00:00+08:00', endTime: '2026-07-29T14:50:00+08:00', fault: null },
    { equipCode: 'ASSET-EQ-0203', state: 'idle', startTime: '2026-07-29T14:50:00+08:00', endTime: null, fault: null },
    { equipCode: 'ASSET-EQ-0223', state: 'running', startTime: '2026-07-29T08:00:00+08:00', endTime: null, fault: null },
    { equipCode: 'ASSET-EQ-0406', state: 'running', startTime: '2026-07-29T08:00:00+08:00', endTime: '2026-07-29T15:10:00+08:00', fault: null },
    { equipCode: 'ASSET-EQ-0406', state: 'running', startTime: '2026-07-29T15:10:00+08:00', endTime: null, fault: null },
    { equipCode: 'ASSET-EQ-0416', state: 'offline', startTime: '2026-07-29T08:00:00+08:00', endTime: null, fault: null },
    { equipCode: 'ASSET-EQ-0522', state: 'maintain', startTime: '2026-07-29T08:00:00+08:00', endTime: null, fault: null },
    { equipCode: 'ASSET-EQ-0534', state: 'fault', startTime: '2026-07-29T08:00:00+08:00', endTime: null, fault: { faultCode: 'EQ-1019', faultDesc: '运行参数越限', relatedOrder: '—', relatedProc: '外观检测', handler: '待接入', result: '未恢复' } }
  ],
  efficiencies: [
    { equipCode: 'ASSET-EQ-0105', availability: 94.0, performance: 87.8, quality: 97.8, oee: 80.7, taktDeviation: { avg: 6.0, unit: '秒' } },
    { equipCode: 'ASSET-EQ-0203', availability: 92.8, performance: 87.8, quality: 97.2, oee: 79.2, taktDeviation: { avg: 3.2, unit: '秒' } },
    { equipCode: 'ASSET-EQ-0223', availability: 94.0, performance: 87.8, quality: 99.0, oee: 81.7, taktDeviation: { avg: 2.4, unit: '秒' } },
    { equipCode: 'ASSET-EQ-0406', availability: 90.4, performance: 93.2, quality: 97.2, oee: 81.9, taktDeviation: { avg: 1.8, unit: '秒' } },
    { equipCode: 'ASSET-EQ-0416', availability: 88.0, performance: 93.2, quality: 98.4, oee: 80.7, taktDeviation: { avg: 4.5, unit: '秒' } },
    { equipCode: 'ASSET-EQ-0522', availability: 92.8, performance: 87.8, quality: 97.2, oee: 79.2, taktDeviation: { avg: 5.1, unit: '秒' } },
    { equipCode: 'ASSET-EQ-0534', availability: 92.8, performance: 91.4, quality: 97.2, oee: 82.4, taktDeviation: { avg: 2.1, unit: '秒' } }
  ]
}

// 保存当前设备监测快照和数据来源状态。
const payload = ref<DeviceMonitorPayload>(mockPayload)
const dataSource = ref<'mock' | 'ue'>('mock')
const deviceKeyword = ref('')
const selectedEquipCode = ref(mockPayload.ledgers[0]?.equipCode || '')
const detailVisible = ref(false)
const oeeDialogVisible = ref(false)
const oeeKeyword = ref('')
const oeeStateFilter = ref<'all' | 'poor' | 'attention' | 'normal'>('all')

// 将各设备数据按设备编码建立便于查询的映射。
const statusMap = computed(() => new Map(payload.value.statuses.map(item => [item.equipCode, item])))
const paramsMap = computed(() => new Map(payload.value.params.map(item => [item.equipCode, item])))
const efficiencyMap = computed(() => new Map(payload.value.efficiencies.map(item => [item.equipCode, item])))
const ledgerMap = computed(() => new Map(payload.value.ledgers.map(item => [item.equipCode, item])))

// 取设备最后一段甘特记录作为列表当前状态。
const getDeviceState = (equipCode: string): DeviceRunState => {
  const latest = payload.value.gantt.filter(item => item.equipCode === equipCode).sort((a, b) => b.startTime.localeCompare(a.startTime))[0]
  if (latest) return latest.state
  const status = statusMap.value.get(equipCode)?.equipStatus
  if (status === 'fault') return 'fault'
  if (status === 'offline') return 'offline'
  if (status === 'maintain') return 'maintain'
  return 'running'
}

// 计算顶部设备状态指标和总体 OEE。
const summary = computed(() => {
  const states = payload.value.ledgers.map(item => getDeviceState(item.equipCode))
  const oeeValues = payload.value.efficiencies.map(item => item.oee).filter((value): value is number => value !== null)
  return {
    total: payload.value.ledgers.length,
    running: states.filter(state => state === 'running').length,
    idle: states.filter(state => state === 'idle' || state === 'maintain').length,
    fault: states.filter(state => state === 'fault').length,
    offline: states.filter(state => state === 'offline').length,
    oee: oeeValues.length ? oeeValues.reduce((sum, value) => sum + value, 0) / oeeValues.length : null
  }
})

// 根据搜索词过滤设备列表。
const filteredLedgers = computed(() => {
  const keyword = deviceKeyword.value.trim().toLowerCase()
  if (!keyword) return payload.value.ledgers
  return payload.value.ledgers.filter(item => [item.equipCode, item.equipMachineName, item.workStationName].some(value => value.toLowerCase().includes(keyword)))
})

// 获取当前设备详情所需的数据集合。
const selectedLedger = computed(() => ledgerMap.value.get(selectedEquipCode.value) || null)
const selectedStatus = computed<DeviceStatus | null>(() => statusMap.value.get(selectedEquipCode.value) || null)
const selectedParams = computed<DeviceParams | null>(() => paramsMap.value.get(selectedEquipCode.value) || null)
const selectedEfficiency = computed<DeviceEfficiency | null>(() => efficiencyMap.value.get(selectedEquipCode.value) || null)
const selectedAlarms = computed<DeviceAlarm[]>(() => payload.value.alarms.filter(item => item.equipCode === selectedEquipCode.value))
const selectedInspections = computed<DeviceInspection[]>(() => payload.value.inspections.filter(item => item.equipCode === selectedEquipCode.value))
const selectedGantt = computed<DeviceGanttItem[]>(() => payload.value.gantt.filter(item => item.equipCode === selectedEquipCode.value))

// 计算 OEE 总体分项均值，缺少任何有效值时显示“—”。
const efficiencySummary = computed(() => {
  const average = (key: 'availability' | 'performance' | 'quality' | 'oee') => {
    const values = payload.value.efficiencies.map(item => item[key]).filter((value): value is number => value !== null)
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
  }
  return { availability: average('availability'), performance: average('performance'), quality: average('quality'), oee: average('oee') }
})

// 将 OEE 数值划分为原型中的关注层级。
const getOeeState = (oee: number | null) => oee === null ? 'poor' : oee < 79 ? 'poor' : oee < 82 ? 'attention' : 'normal'
const oeeStateText = (state: ReturnType<typeof getOeeState>) => ({ poor: '较差', attention: '关注', normal: '正常' }[state])

// 根据搜索词和状态筛选 OEE 明细。
const filteredEfficiencies = computed(() => {
  const keyword = oeeKeyword.value.trim().toLowerCase()
  return payload.value.efficiencies.filter(item => {
    const ledger = ledgerMap.value.get(item.equipCode)
    const matchesKeyword = !keyword || [ledger?.equipMachineName || '', item.equipCode, ledger?.workStationName || ''].some(value => value.toLowerCase().includes(keyword))
    const matchesState = oeeStateFilter.value === 'all' || getOeeState(item.oee) === oeeStateFilter.value
    return matchesKeyword && matchesState
  })
})

// 计算点检和保养的完成率，空数据时不伪造零值。
const inspectionRates = computed(() => {
  const rate = (type: DeviceInspection['type']) => {
    const items = payload.value.inspections.filter(item => item.type === type)
    return items.length ? items.filter(item => item.status === 'completed').length / items.length * 100 : null
  }
  return { inspection: rate('inspection'), maintain: rate('maintain') }
})

// 将状态与可空数值转换为界面文案。
const stateText = (state: DeviceRunState) => ({ running: '运行', idle: '待机', fault: '故障', offline: '离线', maintain: '维护' }[state])
const formatPercent = (value: number | null | undefined) => value === null || value === undefined ? '—' : `${value.toFixed(1)}%`
const shortTime = (value: string | null) => value ? value.slice(5, 16).replace('T', ' ') : '—'

/**
 * 接口方向：Vue → UE；复用事件 onDeviceClick / onDeviceHighlight。
 * 必填 JSON：
 * onDeviceClick: { "deviceId": "ASSET-EQ-0105", "deviceName": "DDV2精密装配设备-001" }
 * onDeviceHighlight: { "deviceId": "ASSET-EQ-0105", "highlight": true }
 * deviceId、deviceName 为 string；highlight 为 boolean。设备模型、镜头和高亮变化由 UE 负责。
 */
const selectDevice = (ledger: DeviceLedger, openDetail = true) => {
  if (selectedEquipCode.value && selectedEquipCode.value !== ledger.equipCode) {
    callUE(UE_EVENTS.DEVICE_HIGHLIGHT, { deviceId: selectedEquipCode.value, highlight: false })
  }
  selectedEquipCode.value = ledger.equipCode
  callUE(UE_EVENTS.DEVICE_CLICK, { deviceId: ledger.equipCode, deviceName: ledger.equipMachineName })
  callUE(UE_EVENTS.DEVICE_HIGHLIGHT, { deviceId: ledger.equipCode, highlight: true })
  detailVisible.value = openDetail
}

// 从 OEE 明细打开对应设备详情。
const openEfficiencyDetail = (item: DeviceEfficiency) => {
  const ledger = ledgerMap.value.get(item.equipCode)
  if (!ledger) return
  oeeDialogVisible.value = false
  selectDevice(ledger)
}

// 计算甘特条在 08:00—16:00 时间轴上的位置与宽度。
const ganttStyle = (item: DeviceGanttItem) => {
  const dayStart = new Date(`${item.startTime.slice(0, 10)}T08:00:00+08:00`).getTime()
  const dayEnd = new Date(`${item.startTime.slice(0, 10)}T16:00:00+08:00`).getTime()
  const start = Math.max(dayStart, new Date(item.startTime).getTime())
  const end = Math.min(dayEnd, item.endTime ? new Date(item.endTime).getTime() : dayEnd)
  const total = Math.max(1, dayEnd - dayStart)
  return { left: `${Math.max(0, (start - dayStart) / total * 100)}%`, width: `${Math.max(1.2, (end - start) / total * 100)}%` }
}

// 校验基础对象和字段类型，拒绝不符合契约的 UE 快照。
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isString = (value: unknown): value is string => typeof value === 'string'
const isNumberOrNull = (value: unknown): value is number | null => value === null || (typeof value === 'number' && Number.isFinite(value))
const hasStringFields = (value: Record<string, unknown>, fields: string[]) => fields.every(field => isString(value[field]))
const isLedger = (value: unknown): value is DeviceLedger => isRecord(value) && hasStringFields(value, ['equipCode', 'equipMachineName', 'model', 'vendor', 'workStationName', 'ip'])
const isStatus = (value: unknown): value is DeviceStatus => isRecord(value) && hasStringFields(value, ['equipCode', 'equipMachineName', 'equipStatus']) && ['online', 'offline', 'fault', 'maintain'].includes(value.equipStatus as string)
const isParams = (value: unknown): value is DeviceParams => isRecord(value) && hasStringFields(value, ['equipCode', 'alarmStatus', 'updateTime']) && ['temperature', 'pressure', 'voltage', 'current', 'torque', 'speed', 'displacement', 'airPressure'].every(field => isNumberOrNull(value[field])) && ['normal', 'warning', 'fault'].includes(value.alarmStatus as string)
const isAlarm = (value: unknown): value is DeviceAlarm => isRecord(value) && hasStringFields(value, ['equipCode', 'alarmCode', 'alarmName', 'alarmLevel', 'occurTime']) && (value.recoverTime === null || isString(value.recoverTime)) && ['P1', 'P2', 'P3'].includes(value.alarmLevel as string)
const isInspection = (value: unknown): value is DeviceInspection => isRecord(value) && hasStringFields(value, ['equipCode', 'planCode', 'planName', 'planDate', 'status', 'type']) && (value.finishDate === null || isString(value.finishDate)) && ['pending', 'completed', 'overdue'].includes(value.status as string) && ['inspection', 'maintain'].includes(value.type as string)
const isGantt = (value: unknown): value is DeviceGanttItem => isRecord(value) && hasStringFields(value, ['equipCode', 'state', 'startTime']) && (value.endTime === null || isString(value.endTime)) && ['running', 'idle', 'fault', 'offline', 'maintain'].includes(value.state as string) && (value.fault === null || (isRecord(value.fault) && hasStringFields(value.fault, ['faultCode', 'faultDesc', 'relatedOrder', 'relatedProc', 'handler', 'result'])))
const isEfficiency = (value: unknown): value is DeviceEfficiency => isRecord(value) && isString(value.equipCode) && ['availability', 'performance', 'quality', 'oee'].every(field => isNumberOrNull(value[field])) && isRecord(value.taktDeviation) && isNumberOrNull(value.taktDeviation.avg) && value.taktDeviation.unit === '秒'

// 解析字符串或对象形式的 UE 数据，并校验完整快照。
const parsePayload = (data: unknown): DeviceMonitorPayload => {
  const value: unknown = typeof data === 'string' ? JSON.parse(data) : data
  if (!isRecord(value) || value.schemaVersion !== '1.0' || !isString(value.pushTime)) throw new Error('schemaVersion 或 pushTime 不符合约定')
  const arrays = ['ledgers', 'statuses', 'params', 'alarms', 'inspections', 'gantt', 'efficiencies'] as const
  if (!arrays.every(field => Array.isArray(value[field]))) throw new Error('设备快照数组字段不完整')
  if (!(value.ledgers as unknown[]).every(isLedger)) throw new Error('ledgers 不符合约定')
  if (!(value.statuses as unknown[]).every(isStatus)) throw new Error('statuses 不符合约定')
  if (!(value.params as unknown[]).every(isParams)) throw new Error('params 不符合约定')
  if (!(value.alarms as unknown[]).every(isAlarm)) throw new Error('alarms 不符合约定')
  if (!(value.inspections as unknown[]).every(isInspection)) throw new Error('inspections 不符合约定')
  if (!(value.gantt as unknown[]).every(isGantt)) throw new Error('gantt 不符合约定')
  if (!(value.efficiencies as unknown[]).every(isEfficiency)) throw new Error('efficiencies 不符合约定')
  return value as unknown as DeviceMonitorPayload
}

/**
 * 接口方向：UE → Vue；函数名：window.ue.interface.updateDeviceMonitor(data)。
 * UE 按约定周期推送完整快照；所有数组必填但允许为 []；时间为带时区 ISO 8601；数值不带单位，缺失传 null。
 * 完整 JSON 最小示例：
 * {
 *   "schemaVersion": "1.0",
 *   "pushTime": "2026-08-25T16:00:00+08:00",
 *   "ledgers": [{"equipCode":"ASSET-EQ-0105","equipMachineName":"DDV2精密装配设备-001","model":"MF-ASSEMBLY-06","vendor":"博世力士乐","workStationName":"功能阀装配工作站2","ip":"10.20.10.61"}],
 *   "statuses": [{"equipCode":"ASSET-EQ-0105","equipMachineName":"DDV2精密装配设备-001","equipStatus":"online"}],
 *   "params": [{"equipCode":"ASSET-EQ-0105","temperature":35.6,"pressure":null,"voltage":220.3,"current":5,"torque":null,"speed":1455,"displacement":null,"airPressure":null,"alarmStatus":"normal","updateTime":"2026-08-25T16:00:00+08:00"}],
 *   "alarms": [{"equipCode":"ASSET-EQ-0105","alarmCode":"EQ-1020","alarmName":"设备节拍超时","alarmLevel":"P3","occurTime":"2026-08-25T15:35:00+08:00","recoverTime":null}],
 *   "inspections": [{"equipCode":"ASSET-EQ-0105","planCode":"INS-001","planName":"日常点检","planDate":"2026-08-26T10:00:00+08:00","finishDate":null,"status":"pending","type":"inspection"}],
 *   "gantt": [
 *     {"equipCode":"ASSET-EQ-0105","state":"running","startTime":"2026-08-25T08:00:00+08:00","endTime":null,"fault":null},
 *     {"equipCode":"ASSET-EQ-0534","state":"fault","startTime":"2026-08-25T15:10:00+08:00","endTime":null,"fault":{"faultCode":"EQ-1019","faultDesc":"运行参数越限","relatedOrder":"WO-001","relatedProc":"外观检测","handler":"P-006","result":"未恢复"}}
 *   ],
 *   "efficiencies": [{"equipCode":"ASSET-EQ-0105","availability":94.0,"performance":87.8,"quality":97.8,"oee":80.7,"taktDeviation":{"avg":6.0,"unit":"秒"}}]
 * }
 * 顶层字段和七个数组均必填，数组允许传 []；当前状态段 endTime、未恢复报警 recoverTime、未完成计划 finishDate 和无故障的 fault 传 null。
 * 枚举：equipStatus=online|offline|fault|maintain；state=running|idle|fault|offline|maintain；alarmLevel=P1|P2|P3；status=pending|completed|overdue；type=inspection|maintain。
 * temperature=°C、pressure/airPressure=MPa、voltage=V、current=A、torque=N·m、speed=rpm、displacement=mm；数值字段本身不带单位，缺失传 null。
 * availability/performance/quality/oee 为百分比数值；taktDeviation.avg 单位固定为秒；所有时间使用带时区 ISO 8601。
 */
const updateDeviceMonitor = (data: unknown) => {
  try {
    const nextPayload = parsePayload(data)
    payload.value = nextPayload
    dataSource.value = 'ue'
    if (!nextPayload.ledgers.some(item => item.equipCode === selectedEquipCode.value)) {
      selectedEquipCode.value = nextPayload.ledgers[0]?.equipCode || ''
      detailVisible.value = false
    }
  } catch (error) {
    console.error('[设备监测] 拒绝不符合契约的 UE 快照，保留上一帧数据:', error)
  }
}

// 按智能驾驶舱既有方式注册 UE 主动推送函数。
registerUEInterfaceFunction('updateDeviceMonitor', updateDeviceMonitor)
</script>

<template>
  <!-- 设备监测主页面复用前面页面的半透明面板和透明中部规则。 -->
  <main class="device-monitor">
    <!-- 顶部展示设备总体状态和 OEE。 -->
    <section class="summary-row" aria-label="设备监测总体指标">
      <!-- 使用统一线性图标展示设备总量。 -->
      <article><span class="metric-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 9h8M8 13h3M14 13h2M8 16h8"/></svg></span><div><strong>设备总数</strong><small>当前快照</small></div><b>{{ summary.total }}</b></article>
      <!-- 使用统一线性图标展示运行设备。 -->
      <article class="running"><span class="metric-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="m10 8 6 4-6 4z"/></svg></span><div><strong>运行设备</strong><small>当前状态</small></div><b>{{ summary.running }}</b></article>
      <!-- 使用统一线性图标展示待机和维护设备。 -->
      <article class="idle"><span class="metric-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M9.5 8.5v7M14.5 8.5v7"/></svg></span><div><strong>待机/维护</strong><small>黄色标识</small></div><b>{{ summary.idle }}</b></article>
      <!-- 使用统一线性图标展示故障设备。 -->
      <article class="fault"><span class="metric-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 21 19H3L12 4Z"/><path d="M12 9v4M12 16h.01"/></svg></span><div><strong>故障设备</strong><small>{{ payload.alarms.filter(item => !item.recoverTime).length }} 条未恢复报警</small></div><b>{{ summary.fault }}</b></article>
      <!-- 使用统一线性图标展示离线设备。 -->
      <article class="offline"><span class="metric-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8a7 7 0 0 1 10 0M9.5 11a3.5 3.5 0 0 1 5 0M12 15h.01M4 4l16 16"/></svg></span><div><strong>离线设备</strong><small>灰色标识</small></div><b>{{ summary.offline }}</b></article>
      <!-- 使用统一线性图标展示平均 OEE。 -->
      <button class="oee-summary" @click="oeeDialogVisible = true"><span class="metric-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 17a8 8 0 1 1 14 0"/><path d="m12 12 4-3M8 17h8"/><circle cx="12" cy="12" r="1"/></svg></span><div><strong>平均 OEE</strong><small>点击查看效率明细</small></div><b>{{ formatPercent(summary.oee) }}</b></button>
    </section>

    <!-- 按左侧、透明中央、右侧和底部三栏组织页面。 -->
    <section class="device-workspace">
      <!-- 左侧展示设备列表与状态搜索。 -->
      <section class="panel device-list-panel">
        <header class="panel-header"><span class="panel-title">设备列表 · 运行状态</span><small>{{ filteredLedgers.length }}/{{ payload.ledgers.length }} 台</small></header>
        <label class="device-search"><span>⌕</span><input v-model="deviceKeyword" placeholder="设备名称 / 编码 / 工位" /></label>
        <div class="device-list">
          <button v-for="ledger in filteredLedgers" :key="ledger.equipCode" :class="{ active: selectedEquipCode === ledger.equipCode }" @click="selectDevice(ledger)">
            <span class="device-symbol"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M8 4v3M16 4v3M8 17v3M16 17v3M4 8h3M17 8h3M4 16h3M17 16h3"/></svg></span><div><strong>{{ ledger.equipMachineName }}</strong><small>{{ ledger.equipCode }} · {{ ledger.workStationName }}</small></div><em :class="getDeviceState(ledger.equipCode)">{{ stateText(getDeviceState(ledger.equipCode)) }}</em>
          </button>
          <div v-if="filteredLedgers.length === 0" class="empty-state">UE 本次推送无匹配设备</div>
        </div>
        <footer><span :class="dataSource">{{ dataSource === 'mock' ? '演示 Mock 数据' : 'UE 推送数据' }}</span><time>更新 {{ shortTime(payload.pushTime) }}</time></footer>
      </section>

      <!-- 中间完全透明，由 UE 显示厂房和设备空间状态。 -->
      <div class="device-center-transparent" aria-label="UE 设备三维场景透明区域"></div>

      <!-- 右侧展示总体 OEE 和 A/P/Q 分项。 -->
      <section class="panel oee-panel">
        <header class="panel-header"><span class="panel-title">设备综合效率 · OEE</span><button @click="oeeDialogVisible = true">效率明细 ›</button></header>
        <button class="oee-hero" @click="oeeDialogVisible = true"><div class="oee-ring"><strong>{{ formatPercent(efficiencySummary.oee) }}</strong><span>OEE</span></div><div><b>设备综合效率</b><small>纳入 {{ payload.efficiencies.length }} 台有效设备</small></div></button>
        <div class="oee-factors">
          <article><span>A</span><div><strong>稼动率</strong><small>实际运行时间 ÷ 计划生产时间</small></div><b>{{ formatPercent(efficiencySummary.availability) }}</b><i :style="{ width: `${efficiencySummary.availability || 0}%` }"></i></article>
          <article><span>P</span><div><strong>性能效率</strong><small>标准节拍 × 总产量 ÷ 运行时间</small></div><b>{{ formatPercent(efficiencySummary.performance) }}</b><i :style="{ width: `${efficiencySummary.performance || 0}%` }"></i></article>
          <article><span>Q</span><div><strong>良品率</strong><small>良品数量 ÷ 总产量</small></div><b>{{ formatPercent(efficiencySummary.quality) }}</b><i :style="{ width: `${efficiencySummary.quality || 0}%` }"></i></article>
        </div>
        <div class="oee-formula"><span>综合计算</span><strong>{{ formatPercent(efficiencySummary.availability) }} × {{ formatPercent(efficiencySummary.performance) }} × {{ formatPercent(efficiencySummary.quality) }} = {{ formatPercent(efficiencySummary.oee) }}</strong></div>
      </section>

      <!-- 左下展示点检与保养执行情况。 -->
      <section class="panel maintenance-panel">
        <header class="panel-header"><span class="panel-title">点检 / 保养 / 维修</span><small>{{ payload.inspections.length }} 条计划</small></header>
        <div class="rate-grid"><article><span>点检完成率</span><strong>{{ formatPercent(inspectionRates.inspection) }}</strong></article><article><span>保养执行率</span><strong>{{ formatPercent(inspectionRates.maintain) }}</strong></article></div>
        <div class="maintenance-list">
          <button v-for="item in payload.inspections.slice(0, 3)" :key="item.planCode" @click="selectedEquipCode = item.equipCode; detailVisible = true"><b>{{ item.type === 'inspection' ? '点检' : '保养' }}</b><div><strong>{{ ledgerMap.get(item.equipCode)?.equipMachineName || item.equipCode }}</strong><small>{{ item.planName }} · {{ shortTime(item.planDate) }}</small></div><em :class="item.status">{{ item.status === 'completed' ? '已完成' : item.status === 'overdue' ? '已逾期' : '计划中' }}</em></button>
          <div v-if="payload.inspections.length === 0" class="empty-state">UE 本次推送无点检保养计划</div>
        </div>
      </section>

      <!-- 中下展示设备运行甘特图。 -->
      <section class="panel gantt-panel">
        <header class="panel-header"><span class="panel-title">设备运行甘特图</span><div class="gantt-legend"><i class="running"></i>运行<i class="idle"></i>待机<i class="fault"></i>故障<i class="offline"></i>离线/维护</div></header>
        <div class="gantt-time"><span></span><b>08:00</b><b>10:00</b><b>12:00</b><b>14:00</b><b>16:00</b></div>
        <div class="gantt-list">
          <button v-for="ledger in payload.ledgers.slice(0, 7)" :key="ledger.equipCode" @click="selectDevice(ledger)"><strong>{{ ledger.equipMachineName }}</strong><span class="gantt-track"><i v-for="item in payload.gantt.filter(segment => segment.equipCode === ledger.equipCode)" :key="item.startTime" :class="item.state" :style="ganttStyle(item)" :title="`${stateText(item.state)} ${shortTime(item.startTime)} - ${shortTime(item.endTime)}`"></i></span></button>
          <div v-if="payload.gantt.length === 0" class="empty-state">UE 本次推送无甘特记录</div>
        </div>
      </section>

      <!-- 右下展示设备报警履历。 -->
      <section class="panel alarm-history-panel">
        <header class="panel-header"><span class="panel-title">报警履历</span><small class="alarm-count">{{ payload.alarms.filter(item => !item.recoverTime).length }} 条未恢复</small></header>
        <div class="alarm-list">
          <button v-for="alarm in payload.alarms" :key="alarm.alarmCode + alarm.occurTime" @click="selectedEquipCode = alarm.equipCode; detailVisible = true"><div><strong>{{ alarm.alarmName }}</strong><span>{{ ledgerMap.get(alarm.equipCode)?.equipMachineName || alarm.equipCode }}</span><small>{{ alarm.alarmCode }} · {{ shortTime(alarm.occurTime) }}</small></div><em :class="alarm.alarmLevel">{{ alarm.alarmLevel }}</em><b :class="{ recovered: alarm.recoverTime }">{{ alarm.recoverTime ? '已恢复' : '未恢复' }}</b></button>
          <div v-if="payload.alarms.length === 0" class="empty-state">UE 本次推送无报警记录</div>
        </div>
      </section>
    </section>

    <!-- 在当前驾驶舱内打开设备全生命周期详情。 -->
    <DeviceDetailDialog v-if="detailVisible && selectedLedger" :ledger="selectedLedger" :status="selectedStatus" :params="selectedParams" :alarms="selectedAlarms" :inspections="selectedInspections" :gantt="selectedGantt" :efficiency="selectedEfficiency" @close="detailVisible = false" />

    <!-- 在当前驾驶舱内打开 OEE 二级明细。 -->
    <div v-if="oeeDialogVisible" class="oee-dialog-mask" data-testid="device-oee-dialog" @click.self="oeeDialogVisible = false">
      <section class="oee-dialog" role="dialog" aria-modal="true" aria-label="总体效率 OEE 节拍明细">
        <header><div><small>设备监测二级详情</small><h2>总体效率 / OEE / 节拍明细</h2></div><button data-testid="device-oee-close" title="关闭" @click="oeeDialogVisible = false">×</button></header>
        <div class="oee-filters"><label><span>⌕</span><input v-model="oeeKeyword" placeholder="搜索设备名称 / 编码 / 工位" /></label><select v-model="oeeStateFilter" aria-label="按状态筛选"><option value="all">全部状态</option><option value="poor">较差</option><option value="attention">关注</option><option value="normal">正常</option></select><button @click="oeeKeyword = ''; oeeStateFilter = 'all'">↻ 重置</button></div>
        <div class="oee-dialog-summary"><article><span>稼动率</span><strong>{{ formatPercent(efficiencySummary.availability) }}</strong></article><article><span>性能效率</span><strong>{{ formatPercent(efficiencySummary.performance) }}</strong></article><article><span>良品率</span><strong>{{ formatPercent(efficiencySummary.quality) }}</strong></article><article><span>OEE</span><strong>{{ formatPercent(efficiencySummary.oee) }}</strong></article></div>
        <div class="oee-table-head"><span>设备</span><span>状态</span><span>稼动率</span><span>性能效率</span><span>良品率</span><span>OEE</span><span>节拍偏差</span><span>操作</span></div>
        <div class="oee-table-body"><button v-for="item in filteredEfficiencies" :key="item.equipCode" @click="openEfficiencyDetail(item)"><strong>{{ ledgerMap.get(item.equipCode)?.equipMachineName || item.equipCode }}</strong><em :class="getOeeState(item.oee)">{{ oeeStateText(getOeeState(item.oee)) }}</em><span>{{ formatPercent(item.availability) }}</span><span>{{ formatPercent(item.performance) }}</span><span>{{ formatPercent(item.quality) }}</span><b>{{ formatPercent(item.oee) }}</b><span>{{ item.taktDeviation.avg === null ? '—' : `${item.taktDeviation.avg} ${item.taktDeviation.unit}` }}</span><i>查看详情</i></button><div v-if="filteredEfficiencies.length === 0" class="empty-state">无匹配设备效率数据</div></div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.device-monitor { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; overflow: hidden; background: transparent; }
.device-monitor button, .device-monitor input, .device-monitor select { font-family: inherit; }
.summary-row { height: 76px; flex-shrink: 0; display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; }.summary-row > article, .summary-row > button { min-width: 0; display: flex; align-items: center; gap: 12px; padding: 10px 16px; border: 1px solid rgba(0, 212, 255, .3); border-bottom: 2px solid #338cff; border-radius: 6px; background: linear-gradient(135deg, rgba(0, 30, 60, .85), rgba(0, 20, 45, .65)); box-shadow: inset 0 1px 0 rgba(0, 212, 255, .08); color: var(--text-primary); text-align: left; }.summary-row > button { cursor: pointer; }.summary-row > button:hover { border-color: rgba(0, 212, 255, .5); background: linear-gradient(135deg, rgba(0, 44, 78, .9), rgba(0, 24, 50, .72)); }.summary-row .metric-icon { width: 40px; height: 40px; flex-shrink: 0; display: grid; place-items: center; border: 1px solid rgba(0, 212, 255, .3); border-radius: 6px; color: var(--primary-blue); background: rgba(0, 20, 45, .7); }.summary-row .metric-icon svg { width: 21px; height: 21px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }.summary-row div { min-width: 0; flex: 1; }.summary-row strong, .summary-row small { display: block; }.summary-row strong { color: var(--text-secondary); font-size: 11px; font-weight: 600; }.summary-row small { margin-top: 4px; overflow: hidden; color: var(--text-secondary); font-size: 8px; opacity: .62; text-overflow: ellipsis; white-space: nowrap; }.summary-row b { color: #52a2ff; font: 700 22px Consolas, monospace; white-space: nowrap; text-shadow: 0 0 8px rgba(0, 212, 255, .3); }.summary-row .running { border-bottom-color: var(--accent-green); }.summary-row .running b { color: var(--accent-green); }.summary-row .idle { border-bottom-color: var(--accent-yellow); }.summary-row .idle b { color: var(--accent-yellow); }.summary-row .fault { border-bottom-color: var(--accent-red); }.summary-row .fault b { color: var(--accent-red); }.summary-row .offline { border-bottom-color: #6f8290; }.summary-row .offline b { color: #8095a4; }
.device-workspace { min-height: 0; flex: 1; display: grid; grid-template-columns: 340px minmax(0, 1fr) 320px; grid-template-rows: minmax(0, 1fr) 245px; gap: 8px; }.device-workspace > .panel { background: linear-gradient(180deg, rgba(0, 30, 60, .85), rgba(0, 20, 45, .72)); border-color: var(--panel-border); backdrop-filter: blur(6px); box-shadow: inset 0 1px 0 rgba(0, 212, 255, .06); }.device-list-panel, .oee-panel, .maintenance-panel, .gantt-panel, .alarm-history-panel { min-height: 0; display: flex; flex-direction: column; }.panel-title { flex: 1; font-size: 12px; font-weight: 600; }.panel-header small, .panel-header button { color: var(--text-secondary); font-size: 9px; opacity: .72; }.panel-header button { border: 0; background: transparent; cursor: pointer; }.device-center-transparent { min-width: 0; min-height: 0; background: transparent; pointer-events: none; }
.device-search { height: 38px; flex-shrink: 0; display: flex; align-items: center; gap: 8px; margin: 8px; padding: 0 10px; border: 1px solid rgba(0, 212, 255, .14); border-radius: 3px; background: rgba(0, 60, 105, .12); color: var(--primary-blue); }.device-search input { min-width: 0; flex: 1; border: 0; outline: none; background: transparent; color: #d8f3fa; font-size: 10px; }.device-list { min-height: 0; flex: 1; overflow-y: auto; padding: 0 8px 6px; display: flex; flex-direction: column; gap: 5px; }.device-list button { width: 100%; min-height: 54px; display: grid; grid-template-columns: 32px 1fr 44px; align-items: center; gap: 8px; padding: 7px 8px; border: 1px solid rgba(0, 212, 255, .1); border-left: 3px solid rgba(0, 212, 255, .4); border-radius: 3px; background: rgba(0, 52, 88, .16); color: #d9f3f9; text-align: left; cursor: pointer; }.device-list button:hover, .device-list button.active { border-color: rgba(0, 212, 255, .42); background: rgba(0, 126, 172, .15); }.device-symbol { width: 30px; height: 30px; display: grid; place-items: center; border: 1px solid rgba(0, 212, 255, .22); border-radius: 4px; color: #65dfff; background: rgba(0, 20, 45, .48); }.device-symbol svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }.device-list div { min-width: 0; }.device-list strong, .device-list small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.device-list strong { font-size: 9px; }.device-list small { margin-top: 5px; color: #5c8396; font: 7px Consolas, monospace; }.device-list em { justify-self: end; padding: 3px 6px; border: 1px solid currentColor; border-radius: 9px; font-size: 7px; font-style: normal; }.device-list em.running { color: var(--accent-green); }.device-list em.idle, .device-list em.maintain { color: var(--accent-yellow); }.device-list em.fault { color: var(--accent-red); }.device-list em.offline { color: #718897; }.device-list-panel footer { min-height: 26px; display: flex; justify-content: space-between; align-items: center; padding: 0 9px; border-top: 1px solid rgba(0, 212, 255, .1); font-size: 7px; }.device-list-panel footer span.mock { color: #ffbd42; }.device-list-panel footer span.ue { color: var(--accent-green); }.device-list-panel footer time { color: #587f92; }
.oee-hero { min-height: 112px; display: flex; align-items: center; gap: 18px; margin: 10px; padding: 12px; border: 1px solid rgba(0, 160, 255, .22); background: linear-gradient(135deg, rgba(0, 109, 180, .25), rgba(0, 36, 69, .25)); color: #dff7ff; text-align: left; cursor: pointer; }.oee-ring { width: 82px; height: 82px; flex-shrink: 0; display: grid; place-content: center; text-align: center; border: 8px solid #5196ff; border-radius: 50%; box-shadow: inset 0 0 20px rgba(0, 121, 255, .32), 0 0 18px rgba(0, 121, 255, .2); }.oee-ring strong { color: #71b0ff; font: 700 19px Consolas, monospace; }.oee-ring span { color: #7da0b0; font-size: 8px; }.oee-hero div:last-child b, .oee-hero div:last-child small { display: block; }.oee-hero div:last-child b { font-size: 13px; }.oee-hero div:last-child small { margin-top: 7px; color: #63889a; font-size: 8px; }.oee-factors { display: flex; flex-direction: column; gap: 7px; padding: 0 10px; }.oee-factors article { position: relative; min-height: 62px; display: grid; grid-template-columns: 30px 1fr 56px; align-items: center; gap: 8px; padding: 8px 9px 10px; overflow: hidden; border: 1px solid rgba(0, 212, 255, .1); background: rgba(0, 52, 88, .12); }.oee-factors article > span { width: 26px; height: 26px; display: grid; place-items: center; border: 1px solid rgba(0, 212, 255, .25); border-radius: 50%; color: #54dfff; font: 700 10px Consolas, monospace; }.oee-factors strong, .oee-factors small { display: block; }.oee-factors strong { color: #d5f0f7; font-size: 9px; }.oee-factors small { margin-top: 3px; color: #587e90; font-size: 7px; }.oee-factors b { color: #54dfff; font: 700 16px Consolas, monospace; text-align: right; }.oee-factors i { position: absolute; left: 47px; bottom: 5px; height: 2px; max-width: calc(100% - 58px); background: #52e5ff; box-shadow: 0 0 5px #52e5ff; }.oee-factors article:nth-child(2) > span, .oee-factors article:nth-child(2) b { color: #ffbd42; }.oee-factors article:nth-child(2) i { background: #ffbd42; box-shadow: 0 0 5px #ffbd42; }.oee-factors article:nth-child(3) > span, .oee-factors article:nth-child(3) b { color: var(--accent-green); }.oee-factors article:nth-child(3) i { background: var(--accent-green); box-shadow: 0 0 5px var(--accent-green); }.oee-formula { margin: 8px 10px 10px; padding: 9px; border: 1px solid rgba(0, 212, 255, .1); background: rgba(0, 52, 88, .12); }.oee-formula span { color: #567c8f; font-size: 7px; }.oee-formula strong { display: block; margin-top: 4px; color: #a8cbd7; font: 700 9px Consolas, monospace; }
.rate-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 8px; }.rate-grid article { padding: 9px; border: 1px solid rgba(0, 212, 255, .1); background: rgba(0, 52, 88, .12); }.rate-grid span { color: #63889a; font-size: 7px; }.rate-grid strong { float: right; color: #ff5477; font: 700 14px Consolas, monospace; }.maintenance-list, .alarm-list { min-height: 0; flex: 1; overflow-y: auto; padding: 0 8px 7px; display: flex; flex-direction: column; gap: 4px; }.maintenance-list button { min-height: 43px; display: grid; grid-template-columns: 38px 1fr 42px; align-items: center; gap: 6px; padding: 6px 7px; border: 1px solid rgba(0, 212, 255, .1); border-left: 2px solid #53dfff; background: rgba(0, 52, 88, .12); color: #d9f2f8; text-align: left; cursor: pointer; }.maintenance-list button > b { color: #53dfff; font-size: 8px; }.maintenance-list div { min-width: 0; }.maintenance-list strong, .maintenance-list small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.maintenance-list strong { font-size: 8px; }.maintenance-list small { margin-top: 3px; color: #5b8193; font-size: 7px; }.maintenance-list em { color: #ffbd42; font-size: 7px; font-style: normal; }.maintenance-list em.completed { color: var(--accent-green); }.maintenance-list em.overdue { color: var(--accent-red); }
.gantt-panel { grid-column: 2; }.gantt-legend { display: flex; align-items: center; gap: 5px; color: #62899c; font-size: 7px; }.gantt-legend i { width: 7px; height: 7px; margin-left: 4px; border-radius: 50%; }.gantt-legend i.running { background: var(--accent-green); }.gantt-legend i.idle { background: var(--accent-yellow); }.gantt-legend i.fault { background: var(--accent-red); }.gantt-legend i.offline { background: #718699; }.gantt-time { display: grid; grid-template-columns: 132px repeat(5, 1fr); padding: 8px 10px 3px; color: #577d90; font: 7px Consolas, monospace; }.gantt-time b { text-align: center; font-weight: 400; }.gantt-list { min-height: 0; flex: 1; overflow-y: auto; padding: 0 9px 7px; }.gantt-list button { width: 100%; height: 23px; display: grid; grid-template-columns: 132px 1fr; align-items: center; border: 0; border-bottom: 1px solid rgba(0, 212, 255, .06); background: transparent; color: #89aab8; text-align: left; cursor: pointer; }.gantt-list button strong { overflow: hidden; font-size: 7px; font-weight: 400; text-overflow: ellipsis; white-space: nowrap; }.gantt-track { position: relative; height: 9px; border-radius: 5px; background: rgba(56, 79, 96, .46); }.gantt-track i { position: absolute; top: 0; bottom: 0; border-right: 1px solid rgba(0, 12, 24, .4); }.gantt-track i.running { background: var(--accent-green); }.gantt-track i.idle, .gantt-track i.maintain { background: var(--accent-yellow); }.gantt-track i.fault { background: var(--accent-red); }.gantt-track i.offline { background: #6e8295; }
.alarm-count { color: #ff5477 !important; }.alarm-list button { min-height: 52px; display: grid; grid-template-columns: 1fr 28px 42px; align-items: center; gap: 6px; padding: 7px 8px; border: 1px solid rgba(255, 76, 112, .1); border-left: 2px solid #ff5477; background: rgba(0, 52, 88, .12); color: #d8f1f7; text-align: left; cursor: pointer; }.alarm-list div { min-width: 0; }.alarm-list strong, .alarm-list span, .alarm-list small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.alarm-list strong { font-size: 8px; }.alarm-list span { margin-top: 2px; color: #6b91a2; font-size: 7px; }.alarm-list small { margin-top: 2px; color: #52788b; font: 7px Consolas, monospace; }.alarm-list em { padding: 3px; border: 1px solid currentColor; color: #ffbd42; font-size: 7px; font-style: normal; text-align: center; }.alarm-list em.P1 { color: #ff5477; }.alarm-list em.P3 { color: #53dfff; }.alarm-list b { color: #ff5477; font-size: 7px; }.alarm-list b.recovered { color: var(--accent-green); }
.empty-state { min-height: 44px; flex: 1; display: grid; place-items: center; color: #5d8294; font-size: 8px; text-align: center; }
.oee-dialog-mask { position: fixed; inset: 0; z-index: 1100; display: grid; place-items: center; padding: 46px; background: rgba(0, 8, 20, .78); backdrop-filter: blur(7px); }.oee-dialog { width: min(1380px, 88vw); height: min(780px, 80vh); display: flex; flex-direction: column; overflow: hidden; border: 1px solid rgba(0, 212, 255, .42); border-radius: 8px; background: linear-gradient(145deg, rgba(4, 38, 68, .99), rgba(1, 18, 36, .99)); box-shadow: 0 22px 80px rgba(0, 0, 0, .7); }.oee-dialog > header { min-height: 78px; display: flex; align-items: center; padding: 12px 20px; border-bottom: 1px solid rgba(0, 212, 255, .22); background: linear-gradient(90deg, rgba(0, 113, 178, .25), transparent); }.oee-dialog header div { flex: 1; }.oee-dialog header small { color: #6991a4; font-size: 9px; }.oee-dialog h2 { margin-top: 5px; color: #dff7ff; font-size: 20px; }.oee-dialog header button { width: 38px; height: 38px; border: 1px solid rgba(0, 212, 255, .22); border-radius: 5px; background: rgba(0, 25, 50, .55); color: #7daabd; font-size: 24px; cursor: pointer; }.oee-filters { display: grid; grid-template-columns: 1fr 190px 90px; gap: 8px; padding: 9px 18px; border-bottom: 1px solid rgba(0, 212, 255, .1); }.oee-filters label { height: 34px; display: flex; align-items: center; gap: 8px; padding: 0 9px; border: 1px solid rgba(0, 212, 255, .14); background: rgba(0, 50, 86, .16); color: var(--primary-blue); }.oee-filters input, .oee-filters select { min-width: 0; width: 100%; border: 0; outline: 0; background: transparent; color: #d8f2f8; font-size: 9px; }.oee-filters select, .oee-filters > button { height: 34px; padding: 0 10px; border: 1px solid rgba(0, 212, 255, .14); background: rgba(0, 50, 86, .34); color: #a2c3cf; font-size: 9px; }.oee-dialog-summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 9px; padding: 14px 18px 10px; }.oee-dialog-summary article { padding: 16px; border: 1px solid rgba(0, 212, 255, .15); border-top: 2px solid #53dfff; background: rgba(0, 67, 111, .2); }.oee-dialog-summary span { color: #7194a4; font-size: 9px; }.oee-dialog-summary strong { float: right; color: #dff7ff; font: 700 20px Consolas, monospace; }.oee-table-head, .oee-table-body button { display: grid; grid-template-columns: 1.8fr .55fr repeat(4, .8fr) .8fr .65fr; align-items: center; gap: 8px; }.oee-table-head { min-height: 38px; margin: 0 18px; padding: 0 13px; color: #688fa1; font-size: 8px; background: rgba(0, 75, 118, .18); }.oee-table-body { min-height: 0; flex: 1; overflow-y: auto; padding: 6px 18px 16px; }.oee-table-body button { width: 100%; min-height: 48px; padding: 0 13px; border: 1px solid rgba(0, 212, 255, .09); border-left: 2px solid #53dfff; border-radius: 4px; background: rgba(0, 55, 91, .18); color: #8fb0bc; text-align: left; cursor: pointer; }.oee-table-body button:hover { background: rgba(0, 130, 172, .16); }.oee-table-body strong { overflow: hidden; color: #cceaf2; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }.oee-table-body em { justify-self: start; padding: 3px 6px; border: 1px solid currentColor; font-size: 8px; font-style: normal; }.oee-table-body em.poor { color: #ff5477; }.oee-table-body em.attention { color: #ffbd42; }.oee-table-body em.normal { color: var(--accent-green); }.oee-table-body span, .oee-table-body b { font: 700 10px Consolas, monospace; }.oee-table-body b { color: #a8cdda; }.oee-table-body i { color: var(--primary-blue); font-size: 8px; font-style: normal; }
@media (max-width: 1450px) { .device-workspace { grid-template-columns: 300px minmax(0, 1fr) 290px; grid-template-rows: minmax(0, 1fr) 225px; }.summary-row small { display: none; }.summary-row { height: 68px; }.oee-hero { min-height: 96px; }.oee-factors article { min-height: 55px; }.gantt-time, .gantt-list button { grid-template-columns: 105px repeat(5, 1fr); }.gantt-list button { grid-template-columns: 105px 1fr; } }
</style>
