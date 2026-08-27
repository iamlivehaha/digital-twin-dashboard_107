<script setup lang="ts">
import { computed, ref } from 'vue'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import QualityDetailDialog from './QualityDetailDialog.vue'
import { callUE, registerUEInterfaceFunction, UE_EVENTS } from '../utils/ue-bridge'
import type {
  DefectDetail,
  InspectionDeviceDetail,
  QualityDetailState,
  QualityMonitorPayload,
  QualityProfileDetail,
  QualityWarningDetail,
  ReworkDetail,
  SpcBatchDetail
} from '../types/quality'

// 注册质量趋势图需要的 ECharts 模块。
use([CanvasRenderer, LineChart, GridComponent, LegendComponent, TooltipComponent])

// 定义质量闭环页签所需的本地类型。
type ClosureMode = 'defect' | 'rework'

// 标记当前页面显示的是浏览器 Mock 还是 UE 定时推送数据。
const dataSourceState = ref<'mock' | 'ue' | 'invalid'>('mock')
const lastPushTime = ref('')
const dataSourceLabel = computed(() => {
  if (dataSourceState.value === 'ue') return `UE 定时推送 · ${lastPushTime.value}`
  if (dataSourceState.value === 'invalid') return 'UE 数据格式错误 · 保留上一帧'
  return '浏览器 Mock · 等待 UE 推送'
})

// 提供符合前端数据契约的 SPC 演示批次。
const spcBatches = ref<SpcBatchDetail[]>([
  {
    batchNo: 'BATCH-02-05', workOrder: 'WO-010', lineName: '壳体组件装调产线', itemCode: 'Q-001', inspectItem: '密封面跳动',
    workStationName: '壳体装配准备工作站', sampleTime: '2026/07/29 21:52:00', partNo: 'HS-A01',
    productSn: [
      { code: 'SN-20260729-0037', result: 'ng' }, { code: 'SN-20260729-0038', result: 'ok' },
      { code: 'SN-20260729-0039', result: 'ok' }, { code: 'SN-20260729-0040', result: 'ok' }
    ],
    measureValues: [10.01, 10.05, 10.02, 9.99, 10.03], usl: 10.1, lsl: 9.9, mean: 10.02, range: 0.09, std: 0.018, cp: 1.48, cpu: 1.11, cpl: 1.85, cpk: 1.11
  },
  {
    batchNo: 'BATCH-02-04', workOrder: 'WO-009', lineName: '功能阀组件产线', itemCode: 'Q-002', inspectItem: '装调综合尺寸',
    workStationName: '功能阀装配工作站1', sampleTime: '2026/07/29 20:48:00', partNo: 'FV-A01',
    productSn: [
      { code: 'SN-20260729-0025', result: 'ok' }, { code: 'SN-20260729-0026', result: 'ok' },
      { code: 'SN-20260729-0027', result: 'ok' }, { code: 'SN-20260729-0028', result: 'ok' }
    ],
    measureValues: [9.99, 10.01, 10.03, 10.00, 10.02], usl: 10.1, lsl: 9.9, mean: 10.01, range: 0.08, std: 0.016, cp: 1.50, cpu: 1.46, cpl: 1.54, cpk: 1.46
  },
  {
    batchNo: 'BATCH-02-03', workOrder: 'WO-008', lineName: '作动筒装调产线', itemCode: 'Q-003', inspectItem: '终检尺寸',
    workStationName: '作动筒总装工作站', sampleTime: '2026/07/29 18:36:00', partNo: 'ACT-A02',
    productSn: [
      { code: 'SN-20260729-0017', result: 'ok' }, { code: 'SN-20260729-0018', result: 'ok' },
      { code: 'SN-20260729-0019', result: 'ok' }, { code: 'SN-20260729-0020', result: 'ok' }
    ],
    measureValues: [10.02, 10.04, 10.01, 10.03, 10.02], usl: 10.1, lsl: 9.9, mean: 10.024, range: 0.06, std: 0.014, cp: 1.58, cpu: 1.41, cpl: 1.75, cpk: 1.41
  },
  {
    batchNo: 'BATCH-02-02', workOrder: 'WO-007', lineName: '门筒分离组件装调产线', itemCode: 'Q-004', inspectItem: '外观终检',
    workStationName: '门筒分离组件装调工作站', sampleTime: '2026/07/29 16:20:00', partNo: 'CY-A03',
    productSn: [
      { code: 'SN-20260729-0009', result: 'ok' }, { code: 'SN-20260729-0010', result: 'ok' },
      { code: 'SN-20260729-0011', result: 'ok' }, { code: 'SN-20260729-0012', result: 'ok' }
    ],
    measureValues: [10.00, 10.02, 10.01, 10.01, 10.03], usl: 10.1, lsl: 9.9, mean: 10.014, range: 0.05, std: 0.013, cp: 1.62, cpu: 1.48, cpl: 1.76, cpk: 1.48
  }
])

// 管理当前选中的 SPC 批次和搜索条件。
const selectedBatchNo = ref(spcBatches.value[0]!.batchNo)
const spcKeyword = ref('')
const selectedBatch = computed(() => spcBatches.value.find(item => item.batchNo === selectedBatchNo.value) || spcBatches.value[0] || null)

// 根据批次数据生成 Cp 与 Cpk 趋势图。
const spcTrendOption = computed(() => ({
  tooltip: {
    trigger: 'axis',
    backgroundColor: 'rgba(5, 28, 52, 0.96)',
    borderColor: 'rgba(0, 212, 255, 0.45)',
    textStyle: { color: '#dff8ff', fontSize: 10 }
  },
  legend: {
    top: 0,
    right: 4,
    itemWidth: 13,
    itemHeight: 6,
    textStyle: { color: '#8cb3c8', fontSize: 9 },
    data: ['Cp', 'Cpk']
  },
  grid: { left: 34, right: 12, top: 30, bottom: 24 },
  xAxis: {
    type: 'category',
    boundaryGap: false,
    data: spcBatches.value.slice().reverse().map(item => item.batchNo.replace('BATCH-', '')),
    axisLine: { lineStyle: { color: 'rgba(0, 212, 255, 0.16)' } },
    axisTick: { show: false },
    axisLabel: { color: '#648da5', fontSize: 9 }
  },
  yAxis: {
    type: 'value', min: 0.8, max: 1.8, interval: 0.2,
    axisLine: { show: false }, axisTick: { show: false },
    axisLabel: { color: '#648da5', fontSize: 9 },
    splitLine: { lineStyle: { color: 'rgba(0, 212, 255, 0.07)' } }
  },
  series: [
    {
      name: 'Cp', type: 'line', smooth: true, symbolSize: 6,
      data: spcBatches.value.slice().reverse().map(item => item.cp),
      lineStyle: { color: '#7c9dff', width: 2 }, itemStyle: { color: '#a5b7ff', borderColor: '#fff', borderWidth: 1 }
    },
    {
      name: 'Cpk', type: 'line', smooth: true, symbolSize: 7,
      data: spcBatches.value.slice().reverse().map(item => item.cpk),
      lineStyle: { color: '#35dcff', width: 2 }, itemStyle: { color: '#ffd060', borderColor: '#fff', borderWidth: 1 }
    }
  ]
}))

// 提供检测设备监控的演示数据。
const inspectionDevices = ref<InspectionDeviceDetail[]>([
  { inspectCode: 'ASSET-EQ-0106', inspectItem: '装调综合尺寸', inspectStatus: 'running', inspectResult: 'ok', lineName: '功能阀组件产线', workStationName: '功能阀装配工作站3', productSn: 'SN-20260729-0009', measureValue: '10.000 mm', specRange: '9.900–10.100', inspectTime: '2026/07/29 10:02:00' },
  { inspectCode: 'ASSET-EQ-0111', inspectItem: '返修复检·装调综合尺寸', inspectStatus: 'running', inspectResult: 'ok', lineName: '门筒分离组件装调产线', workStationName: '冷冻装配工作站1', productSn: 'SN-20260729-0049', measureValue: '10.020 mm', specRange: '9.900–10.100', inspectTime: '2026/07/29 12:15:00' },
  { inspectCode: 'ASSET-EQ-0101', inspectItem: '返修复检·装调综合尺寸', inspectStatus: 'fault', inspectResult: 'pending', lineName: '壳体组件装调产线', workStationName: '壳体总装工作站', productSn: '—', measureValue: '—', specRange: '9.900–10.100', inspectTime: '—' },
  { inspectCode: 'ASSET-EQ-0220', inspectItem: '装调综合尺寸', inspectStatus: 'standby', inspectResult: 'ok', lineName: '作动筒装调产线', workStationName: '作动筒总装工作站', productSn: 'SN-20260729-0073', measureValue: '9.980 mm', specRange: '9.900–10.100', inspectTime: '2026/07/29 14:18:00' }
])

// 根据 UE 推送的设备列表统计各运行状态数量。
const deviceStats = computed(() => ({
  running: inspectionDevices.value.filter(item => item.inspectStatus === 'running').length,
  standby: inspectionDevices.value.filter(item => item.inspectStatus === 'standby').length,
  fault: inspectionDevices.value.filter(item => item.inspectStatus === 'fault').length,
  offline: inspectionDevices.value.filter(item => item.inspectStatus === 'offline').length
}))

// 根据设备搜索词过滤检测设备列表。
const deviceKeyword = ref('')
const filteredDevices = computed(() => {
  const keyword = deviceKeyword.value.trim().toLowerCase()
  if (!keyword) return inspectionDevices.value
  return inspectionDevices.value.filter(item => [item.inspectCode, item.inspectItem, item.productSn].some(value => value.toLowerCase().includes(keyword)))
})

// 提供质量预警中心的演示数据。
const qualityWarnings = ref<QualityWarningDetail[]>([
  { alarmCode: 'QA-003', alarmName: '连续不良', alarmLevel: 'P1', occurTime: '2026/07/29 21:32:00', lineName: '功能阀组件产线', workStationName: '功能阀装配工作站1', productSn: 'SN-20260729-0025', defectCode: 'D-003', defectDesc: '原型模拟质量趋势/超限预警', responsibleProc: '壳体装配准备工作站工序', disposal: '待确认', status: 'unhandled' },
  { alarmCode: 'QA-006', alarmName: '趋势异常', alarmLevel: 'P2', occurTime: '2026/07/29 21:16:00', lineName: '作动筒装调产线', workStationName: '壳体筒体总装工作站', productSn: 'SN-20260729-0061', defectCode: 'D-006', defectDesc: '检测值连续向规格上限偏移', responsibleProc: '壳体筒体总装工序', disposal: '待分析', status: 'unhandled' },
  { alarmCode: 'QA-005', alarmName: '超限预警', alarmLevel: 'P1', occurTime: '2026/07/29 21:00:00', lineName: '门筒分离组件装调产线', workStationName: '冷冻装配工作站1', productSn: 'SN-20260729-0049', defectCode: 'D-005', defectDesc: '终检尺寸超出规格范围', responsibleProc: '冷冻装配工序', disposal: '返修', status: 'unhandled' },
  { alarmCode: 'QA-007', alarmName: '批次异常', alarmLevel: 'P2', occurTime: '2026/07/29 20:42:00', lineName: '壳体组件装调产线', workStationName: '壳体装配准备工作站', productSn: 'SN-20260729-0037', defectCode: 'D-007', defectDesc: '批次 Cpk 低于过程能力阈值', responsibleProc: '壳体装配准备工作站工序', disposal: '批次复核', status: 'processing' }
])

// 统计质量预警总量与处理状态。
const warningSummary = computed(() => ({
  pending: qualityWarnings.value.filter(item => item.status === 'unhandled').length,
  processing: qualityWarnings.value.filter(item => item.status === 'processing').length,
  closed: qualityWarnings.value.filter(item => item.status === 'closed').length,
  total: qualityWarnings.value.length
}))

// 根据 UE 推送的预警列表统计各预警类型及活动数量。
const warningCategories = computed(() => ['超限预警', '趋势异常', '连续不良', '批次异常'].map(name => {
  const items = qualityWarnings.value.filter(item => item.alarmName === name)
  return { name, total: items.length, active: items.filter(item => item.status !== 'closed').length }
}))

// 提供不良记录和返修记录的演示数据。
const defects = ref<DefectDetail[]>([
  { productSn: 'SN-20260729-0073', lineName: '作动筒装调产线', workStationName: '壳体筒体总装工作站', defectCode: 'D-007', defectDesc: '原型模拟不合格记录', severity: '一般', responsibleProc: '作动筒检查准备工作站工序', disposal: '报废', discoverTime: '2026/07/29 14:18:00', status: 'unhandled' },
  { productSn: 'SN-20260729-0049', lineName: '门筒分离组件装调产线', workStationName: '冷冻装配工作站1', defectCode: 'D-005', defectDesc: '终检尺寸或外观不符合要求', severity: '一般', responsibleProc: '冷冻装配工序', disposal: '返修', discoverTime: '2026/07/29 21:00:00', status: 'processing' },
  { productSn: 'SN-20260729-0037', lineName: '壳体组件装调产线', workStationName: '壳体装配准备工作站', defectCode: 'D-004', defectDesc: '密封面跳动超过控制范围', severity: '严重', responsibleProc: '壳体装配准备工作站工序', disposal: '返修', discoverTime: '2026/07/29 18:22:00', status: 'processing' }
])

const reworks = ref<ReworkDetail[]>([
  { productSn: 'SN-20260729-0049', lineName: '门筒分离组件装调产线', workStationName: '油嘴安装工作站', defectCode: 'D-005', reworkCount: 1, reworkReason: '终检尺寸或外观不符合要求', reworkPerson: 'P-013', reworkStation: 'ST-0304', startTime: '2026/07/29 21:00:00', endTime: null, reworkPath: ['油嘴安装工作站', '冷冻装配工作站1', '冷冻装配工作站2'], reworkResult: 'processing' },
  { productSn: 'SN-20260729-0037', lineName: '壳体组件装调产线', workStationName: '壳体装配准备工作站', defectCode: 'D-004', reworkCount: 1, reworkReason: '密封面跳动超过控制范围', reworkPerson: 'P-008', reworkStation: 'ST-0201', startTime: '2026/07/29 18:30:00', endTime: '2026/07/29 19:12:00', reworkPath: ['壳体装配准备工作站', '壳体总装工作站'], reworkResult: 'qualified' },
  { productSn: 'SN-20260729-0025', lineName: '功能阀组件产线', workStationName: '功能阀装配工作站1', defectCode: 'D-003', reworkCount: 1, reworkReason: '装调综合尺寸偏离目标值', reworkPerson: 'P-006', reworkStation: 'ST-0101', startTime: '2026/07/29 16:40:00', endTime: '2026/07/29 17:22:00', reworkPath: ['功能阀装配工作站1', '功能阀装配工作站2'], reworkResult: 'qualified' }
])

// 生成质量闭环状态分布。
const closureMode = ref<ClosureMode>('rework')
const reworkStats = computed(() => ({
  qualified: reworks.value.filter(item => item.reworkResult === 'qualified').length,
  processing: reworks.value.filter(item => item.reworkResult === 'processing').length,
  failed: reworks.value.filter(item => item.reworkResult === 'failed').length
}))

// 提供产品质量全景的演示数据。
const qualityProfiles = ref<QualityProfileDetail[]>([{
  productSn: 'SN-20260729-0009', partNo: 'FV-A01', qualityNo: 'QL-20260729-0009', batchNo: 'BATCH-02-05', produceDate: '2026/07/29', lineName: '功能阀组件产线',
  processInspects: [
    { procNo: '功能阀装配工序', equipCode: 'ASSET-EQ-0106', operatorNo: 'P-003', inspectorNo: 'I-002', inspectValue: 10, passRate: 100, inspectTime: '2026/07/29 10:02:00' },
    { procNo: '功能测试工序', equipCode: 'ASSET-EQ-0111', operatorNo: 'P-006', inspectorNo: 'I-004', inspectValue: 9.98, passRate: 100, inspectTime: '2026/07/29 12:15:00' }
  ],
  finalInspect: { appearance: '合格', sizeDataStatus: '待接入', physicochemStatus: '待接入', ndtStatus: '待接入', functionTestStatus: '待接入' },
  statistics: { passRate: 98.8, reworkRate: 1.2, batchPassRate: 97, cpk: 1.33 }
}])

// 管理详情弹窗的打开、关闭和内容切换。
const activeDetail = ref<QualityDetailState | null>(null)
const openSpcDetail = () => {
  if (selectedBatch.value) activeDetail.value = { kind: 'spc', data: selectedBatch.value }
}
const openDeviceDetail = (device: InspectionDeviceDetail) => { activeDetail.value = { kind: 'device', data: device } }
const openWarningDetail = (warning: QualityWarningDetail) => { activeDetail.value = { kind: 'warning', data: warning } }
const openDefectDetail = (defect: DefectDetail) => { activeDetail.value = { kind: 'defect', data: defect } }
const openReworkDetail = (rework: ReworkDetail) => { activeDetail.value = { kind: 'rework', data: rework } }
const closeDetail = () => { activeDetail.value = null }

// 打开 UE 已推送的指定产品质量全景，不复制其他产品数据。
const openQualityProfile = (productSn: string) => {
  const profile = qualityProfiles.value.find(item => item.productSn === productSn)
  if (profile) activeDetail.value = { kind: 'profile', data: profile }
}

// 定义 UE 推送 JSON 校验使用的通用对象类型。
type UnknownRecord = Record<string, unknown>

// 判断未知值是否为普通 JSON 对象。
const isRecord = (value: unknown): value is UnknownRecord => typeof value === 'object' && value !== null && !Array.isArray(value)

// 校验一组必填字段是否都是字符串。
const hasStringFields = (value: UnknownRecord, fields: string[]) => fields.every(field => typeof value[field] === 'string')

// 校验一组必填字段是否都是有限数字。
const hasNumberFields = (value: UnknownRecord, fields: string[]) => fields.every(field => typeof value[field] === 'number' && Number.isFinite(value[field]))

// 校验 SPC 批次对象的全部必填字段。
const isSpcBatchDetail = (value: unknown): value is SpcBatchDetail => {
  if (!isRecord(value)) return false
  const productSn = value.productSn
  const measureValues = value.measureValues
  return hasStringFields(value, ['batchNo', 'workOrder', 'lineName', 'itemCode', 'inspectItem', 'workStationName', 'sampleTime', 'partNo'])
    && hasNumberFields(value, ['usl', 'lsl', 'mean', 'range', 'std', 'cp', 'cpu', 'cpl', 'cpk'])
    && Array.isArray(measureValues) && measureValues.every(item => typeof item === 'number' && Number.isFinite(item))
    && Array.isArray(productSn) && productSn.every(item => isRecord(item) && typeof item.code === 'string' && (item.result === 'ok' || item.result === 'ng'))
}

// 校验检测设备对象的全部必填字段和枚举值。
const isInspectionDeviceDetail = (value: unknown): value is InspectionDeviceDetail => isRecord(value)
  && hasStringFields(value, ['inspectCode', 'inspectItem', 'lineName', 'workStationName', 'productSn', 'measureValue', 'specRange', 'inspectTime'])
  && ['running', 'standby', 'fault', 'offline'].includes(String(value.inspectStatus))
  && ['ok', 'ng', 'pending'].includes(String(value.inspectResult))

// 校验质量预警对象的全部必填字段和枚举值。
const isQualityWarningDetail = (value: unknown): value is QualityWarningDetail => isRecord(value)
  && hasStringFields(value, ['alarmCode', 'alarmName', 'occurTime', 'lineName', 'workStationName', 'productSn', 'defectCode', 'defectDesc', 'responsibleProc', 'disposal'])
  && ['P1', 'P2', 'P3'].includes(String(value.alarmLevel))
  && ['unhandled', 'processing', 'closed'].includes(String(value.status))

// 校验不良记录对象的全部必填字段和枚举值。
const isDefectDetail = (value: unknown): value is DefectDetail => isRecord(value)
  && hasStringFields(value, ['productSn', 'lineName', 'workStationName', 'defectCode', 'defectDesc', 'responsibleProc', 'disposal', 'discoverTime'])
  && ['一般', '严重'].includes(String(value.severity))
  && ['unhandled', 'processing', 'closed'].includes(String(value.status))

// 校验返修记录对象的全部必填字段和枚举值。
const isReworkDetail = (value: unknown): value is ReworkDetail => isRecord(value)
  && hasStringFields(value, ['productSn', 'lineName', 'workStationName', 'defectCode', 'reworkReason', 'reworkPerson', 'reworkStation', 'startTime'])
  && typeof value.reworkCount === 'number' && Number.isInteger(value.reworkCount) && value.reworkCount >= 0
  && (typeof value.endTime === 'string' || value.endTime === null)
  && Array.isArray(value.reworkPath) && value.reworkPath.every(item => typeof item === 'string')
  && ['qualified', 'processing', 'failed'].includes(String(value.reworkResult))

// 校验产品质量全景对象的全部必填字段。
const isQualityProfileDetail = (value: unknown): value is QualityProfileDetail => {
  if (!isRecord(value) || !hasStringFields(value, ['productSn', 'partNo', 'qualityNo', 'batchNo', 'produceDate', 'lineName'])) return false
  const processInspects = value.processInspects
  const finalInspect = value.finalInspect
  const statistics = value.statistics
  return Array.isArray(processInspects) && processInspects.every(item => isRecord(item)
      && hasStringFields(item, ['procNo', 'equipCode', 'operatorNo', 'inspectorNo', 'inspectTime'])
      && hasNumberFields(item, ['inspectValue', 'passRate']))
    && isRecord(finalInspect) && hasStringFields(finalInspect, ['appearance', 'sizeDataStatus', 'physicochemStatus', 'ndtStatus', 'functionTestStatus'])
    && isRecord(statistics) && hasNumberFields(statistics, ['passRate', 'reworkRate', 'batchPassRate', 'cpk'])
}

// 将 UE 传入的 JSON 字符串或对象解析为质量监控快照。
const parseQualityMonitorPayload = (data: unknown): QualityMonitorPayload => {
  const payload: unknown = typeof data === 'string' ? JSON.parse(data) : data
  if (!isRecord(payload) || payload.schemaVersion !== '1.0' || typeof payload.pushTime !== 'string') throw new Error('schemaVersion 或 pushTime 不符合约定')
  if (!Array.isArray(payload.spcData) || !payload.spcData.every(isSpcBatchDetail)) throw new Error('spcData 不符合约定')
  if (!Array.isArray(payload.inspectDevices) || !payload.inspectDevices.every(isInspectionDeviceDetail)) throw new Error('inspectDevices 不符合约定')
  if (!Array.isArray(payload.qualityWarnings) || !payload.qualityWarnings.every(isQualityWarningDetail)) throw new Error('qualityWarnings 不符合约定')
  if (!Array.isArray(payload.defects) || !payload.defects.every(isDefectDetail)) throw new Error('defects 不符合约定')
  if (!Array.isArray(payload.reworks) || !payload.reworks.every(isReworkDetail)) throw new Error('reworks 不符合约定')
  if (!Array.isArray(payload.qualityProfiles) || !payload.qualityProfiles.every(isQualityProfileDetail)) throw new Error('qualityProfiles 不符合约定')
  return payload as unknown as QualityMonitorPayload
}

/**
 * 接口方向：UE → Vue；函数名：window.ue.interface.updateQualityMonitor(data)。
 * UE 按固定周期推送完整快照，data 可直接传 JSON 对象，也可传 JSON.stringify 后的字符串。
 * 接口所需完整 JSON 指令示例：
 * {
 *   "schemaVersion": "1.0",
 *   "pushTime": "2026-08-25T14:30:00+08:00",
 *   "spcData": [{
 *     "batchNo": "BATCH-02-05", "workOrder": "WO-010", "lineName": "壳体组件装调产线",
 *     "itemCode": "Q-001", "inspectItem": "密封面跳动", "workStationName": "壳体装配准备工作站",
 *     "sampleTime": "2026-08-25T14:29:56+08:00", "partNo": "HS-A01",
 *     "productSn": [{ "code": "SN-20260825-0037", "result": "ng" }],
 *     "measureValues": [10.01, 10.05, 10.02], "usl": 10.1, "lsl": 9.9,
 *     "mean": 10.0267, "range": 0.04, "std": 0.0163, "cp": 1.48, "cpu": 1.11, "cpl": 1.85, "cpk": 1.11
 *   }],
 *   "inspectDevices": [{
 *     "inspectCode": "ASSET-EQ-0106", "inspectItem": "装调综合尺寸", "inspectStatus": "running",
 *     "inspectResult": "ok", "lineName": "功能阀组件产线", "workStationName": "功能阀装配工作站3",
 *     "productSn": "SN-20260825-0009", "measureValue": "10.000 mm", "specRange": "9.900-10.100 mm",
 *     "inspectTime": "2026-08-25T14:29:58+08:00"
 *   }],
 *   "qualityWarnings": [{
 *     "alarmCode": "QA-003", "alarmName": "连续不良", "alarmLevel": "P1",
 *     "occurTime": "2026-08-25T14:28:00+08:00", "lineName": "功能阀组件产线",
 *     "workStationName": "功能阀装配工作站1", "productSn": "SN-20260825-0025",
 *     "defectCode": "D-003", "defectDesc": "检测值连续超出控制规则", "responsibleProc": "功能阀装配工序",
 *     "disposal": "待确认", "status": "unhandled"
 *   }],
 *   "defects": [{
 *     "productSn": "SN-20260825-0073", "lineName": "作动筒装调产线", "workStationName": "作动筒总装工作站",
 *     "defectCode": "D-007", "defectDesc": "终检尺寸超差", "severity": "一般",
 *     "responsibleProc": "作动筒总装工序", "disposal": "返修",
 *     "discoverTime": "2026-08-25T14:18:00+08:00", "status": "unhandled"
 *   }],
 *   "reworks": [{
 *     "productSn": "SN-20260825-0049", "lineName": "门筒分离组件装调产线", "workStationName": "油嘴安装工作站",
 *     "defectCode": "D-005", "reworkCount": 1, "reworkReason": "终检尺寸超差", "reworkPerson": "P-013",
 *     "reworkStation": "ST-0304", "startTime": "2026-08-25T14:20:00+08:00", "endTime": null,
 *     "reworkPath": ["油嘴安装工作站", "冷冻装配工作站1"], "reworkResult": "processing"
 *   }],
 *   "qualityProfiles": [{
 *     "productSn": "SN-20260825-0009", "partNo": "FV-A01", "qualityNo": "QL-20260825-0009",
 *     "batchNo": "BATCH-02-05", "produceDate": "2026-08-25", "lineName": "功能阀组件产线",
 *     "processInspects": [{
 *       "procNo": "功能阀装配工序", "equipCode": "ASSET-EQ-0106", "operatorNo": "P-003",
 *       "inspectorNo": "I-002", "inspectValue": 10.0, "passRate": 100,
 *       "inspectTime": "2026-08-25T14:29:58+08:00"
 *     }],
 *     "finalInspect": {
 *       "appearance": "合格", "sizeDataStatus": "待接入", "physicochemStatus": "待接入",
 *       "ndtStatus": "待接入", "functionTestStatus": "待接入"
 *     },
 *     "statistics": { "passRate": 98.8, "reworkRate": 1.2, "batchPassRate": 97.0, "cpk": 1.33 }
 *   }]
 * }
 * 所有顶层字段及对象内字段均必填；六个数组允许传 []；reworks[].endTime 可为 null。
 * 枚举：result=ok|ng；inspectStatus=running|standby|fault|offline；inspectResult=ok|ng|pending；
 * alarmLevel=P1|P2|P3；status=unhandled|processing|closed；severity=一般|严重；
 * reworkResult=qualified|processing|failed。时间统一使用带时区 ISO 8601；数值不带单位，measureValue/specRange 自带显示单位。
 */
const updateQualityMonitor = (data: unknown) => {
  try {
    const payload = parseQualityMonitorPayload(data)
    spcBatches.value = payload.spcData
    inspectionDevices.value = payload.inspectDevices
    qualityWarnings.value = payload.qualityWarnings
    defects.value = payload.defects
    reworks.value = payload.reworks
    qualityProfiles.value = payload.qualityProfiles
    selectedBatchNo.value = payload.spcData.some(item => item.batchNo === selectedBatchNo.value) ? selectedBatchNo.value : (payload.spcData[0]?.batchNo || '')
    activeDetail.value = null
    lastPushTime.value = payload.pushTime
    dataSourceState.value = 'ue'
  } catch (error) {
    dataSourceState.value = 'invalid'
    console.warn('[QualityMonitor] 忽略不符合接口约定的 UE 推送，继续显示上一帧数据:', error)
  }
}

// 复用智能驾驶舱现有的 UE → Vue 注册方式接收质量快照。
registerUEInterfaceFunction('updateQualityMonitor', updateQualityMonitor)

/**
 * 将质量异常工位定位请求发送给 UE。
 * JS → UE: onFactoryFocusZone
 * JSON: { "zoneId": "功能阀装配工作站1", "zoneName": "功能阀组件产线" }
 * zoneId/zoneName 均为必填 string，取自当前质量预警已有的工位与产线字段。
 */
const focusZoneInUE = (payload: { zoneId: string; zoneName: string }) => {
  callUE(UE_EVENTS.FACTORY_FOCUS_ZONE, payload)
  closeDetail()
}

// 将设备状态转换为界面文案。
const deviceStatusText = (status: InspectionDeviceDetail['inspectStatus']) => ({ running: '运行', standby: '待机', fault: '故障', offline: '离线' }[status])

// 将预警状态转换为界面文案。
const warningStatusText = (status: QualityWarningDetail['status']) => ({ unhandled: '未处理', processing: '处理中', closed: '已关闭' }[status])
</script>

<template>
  <!-- 构建质量监控页面的左中右三栏布局。 -->
  <main class="quality-monitor" data-testid="quality-monitor">
    <!-- 左侧展示 SPC 与检测设备状态。 -->
    <aside class="quality-left">
      <section class="panel spc-panel">
        <header class="panel-header">
          <span class="panel-title">SPC 监控</span>
          <span class="panel-meta">{{ dataSourceLabel }}</span>
        </header>

        <div class="spc-controls">
          <label><span>抽检批次</span><select v-model="selectedBatchNo"><option v-for="batch in spcBatches" :key="batch.batchNo" :value="batch.batchNo">{{ batch.batchNo }}</option></select></label>
          <label class="spc-search"><span>批次号 / 产品编号 / 工单号</span><div><b>⌕</b><input v-model="spcKeyword" placeholder="输入查询条件" /><button>查询</button></div></label>
        </div>

        <template v-if="selectedBatch">
          <div class="spc-meta">
            <span>生产线 <b>{{ selectedBatch.lineName }}</b></span>
            <span>检测项目 <b>{{ selectedBatch.inspectItem }}</b></span>
            <span>关联产品 <b>{{ selectedBatch.productSn.length }} 件</b></span>
          </div>

          <div class="spc-summary">
            <button class="cpk-card" data-testid="open-spc-detail" @click="openSpcDetail">
              <span>本批次过程能力　<small>批次详情 ›</small></span>
              <strong><i>Cpk</i>{{ selectedBatch.cpk.toFixed(2) }}</strong>
              <em>● {{ selectedBatch.cpk < 1.33 ? '过程能力临界' : '过程能力稳定' }}　目标 ≥ 1.33</em>
              <b><i :style="{ width: `${Math.min(100, selectedBatch.cpk / 1.33 * 100)}%` }"></i></b>
            </button>
            <div class="spc-metrics">
              <div><span>Cp</span><strong>{{ selectedBatch.cp.toFixed(2) }}</strong></div>
              <div><span>Cpu 上侧</span><strong>{{ selectedBatch.cpu.toFixed(2) }}</strong></div>
              <div><span>Cpl 下侧</span><strong>{{ selectedBatch.cpl.toFixed(2) }}</strong></div>
              <div><span>X̄ 均值</span><strong>{{ selectedBatch.mean.toFixed(3) }}</strong></div>
              <div><span>R 极差</span><strong>{{ selectedBatch.range.toFixed(3) }}</strong></div>
              <div><span>s 标准差</span><strong>{{ selectedBatch.std.toFixed(3) }}</strong></div>
            </div>
          </div>

          <div class="spc-chart-title"><span>同检测项 · 近期批次对比</span><small>悬浮查看 · 点击批次详情</small></div>
          <VChart class="spc-chart" :option="spcTrendOption" autoresize @click="openSpcDetail" />
        </template>
        <div v-else class="quality-empty">UE 本次推送无 SPC 数据</div>
      </section>

      <section class="panel device-panel">
        <header class="panel-header">
          <span class="panel-title">检测设备监控</span>
          <span class="panel-meta">总体 · {{ inspectionDevices.length }} 台</span>
        </header>

        <div class="device-stats">
          <div class="running"><span>● 运行</span><strong>{{ deviceStats.running }}</strong><small>{{ deviceStats.running }}台</small></div>
          <div class="standby"><span>● 待机</span><strong>{{ deviceStats.standby }}</strong><small>{{ deviceStats.standby }}台</small></div>
          <div class="fault"><span>● 故障</span><strong>{{ deviceStats.fault }}</strong><small>{{ deviceStats.fault }}台</small></div>
          <div class="offline"><span>● 离线</span><strong>{{ deviceStats.offline }}</strong><small>{{ deviceStats.offline }}台</small></div>
        </div>

        <div class="device-search"><span>⌕</span><input v-model="deviceKeyword" placeholder="设备编号 / 检测项目 / 产品 SN" /><b>全部设备 {{ filteredDevices.length }} / {{ inspectionDevices.length }} 台</b></div>
        <div class="device-table-head"><span>设备编号</span><span>检测项目</span><span>检测状态</span><span>检测结果</span></div>
        <div class="device-list">
          <button v-for="device in filteredDevices" :key="device.inspectCode" @click="openDeviceDetail(device)">
            <strong>{{ device.inspectCode }}</strong><span>{{ device.inspectItem }}</span><i :class="device.inspectStatus">{{ deviceStatusText(device.inspectStatus) }}</i><b :class="device.inspectResult">{{ device.inspectResult === 'ok' ? '合格 ›' : device.inspectResult === 'ng' ? '不合格 ›' : '待检测 ›' }}</b>
          </button>
          <div v-if="filteredDevices.length === 0" class="quality-empty">UE 本次推送无检测设备数据</div>
        </div>
      </section>
    </aside>

    <!-- 中间保持完全透明，由 UE 显示厂房三维场景。 -->
    <div class="quality-center-transparent" aria-hidden="true"></div>

    <!-- 右侧展示质量预警和不良返修闭环。 -->
    <aside class="quality-right">
      <section class="panel warning-panel">
        <header class="panel-header">
          <span class="panel-title">质量预警中心</span>
          <span class="panel-meta">{{ warningSummary.pending > 0 ? '存在待处置预警' : '当前无待处置预警' }}</span>
        </header>

        <div class="warning-total">
          <div><span>待处置</span><strong>▲ {{ warningSummary.pending }}</strong></div>
          <p>{{ qualityWarnings[0] ? `${qualityWarnings[0].alarmName} · ${qualityWarnings[0].workStationName}` : '暂无预警事件' }}</p>
          <div><span>处理中</span><b>{{ warningSummary.processing }}</b></div>
          <div><span>已关闭</span><b>{{ warningSummary.closed }}</b></div>
        </div>

        <div class="warning-categories">
          <div><span>全部预警</span><strong>{{ warningSummary.total }}</strong><small>{{ warningSummary.pending + warningSummary.processing }} 活动</small></div>
          <div v-for="category in warningCategories" :key="category.name"><span>{{ category.name }}</span><strong>{{ category.total }}</strong><small>{{ category.active }} 活动</small></div>
        </div>

        <div class="warning-list-title"><strong>预警事件</strong><small>活动优先 · 点击查看详情</small></div>
        <div class="warning-list">
          <button v-for="warning in qualityWarnings" :key="warning.alarmCode" :class="warning.status" @click="openWarningDetail(warning)">
            <span class="warning-symbol">▲</span>
            <div><strong>{{ warning.alarmName }}</strong><small>⌖ {{ warning.workStationName }}</small><em>▦ {{ warning.defectDesc }}</em></div>
            <time>{{ warning.occurTime.slice(5) }}</time>
            <b>{{ warningStatusText(warning.status) }}</b>
            <i>›</i>
          </button>
          <div v-if="qualityWarnings.length === 0" class="quality-empty">UE 本次推送无质量预警</div>
        </div>
      </section>

      <section class="panel closure-panel">
        <header class="panel-header">
          <span class="panel-title">质量闭环</span>
          <span class="panel-meta">不良 {{ defects.length }} · 返修 {{ reworks.length }}</span>
        </header>

        <div class="closure-tabs">
          <button :class="{ active: closureMode === 'defect' }" @click="closureMode = 'defect'"><span>⚒</span><div><strong>不良分析</strong><small>代码 · 工位 · 处置</small></div><b>{{ defects.length }}</b></button>
          <button :class="{ active: closureMode === 'rework' }" @click="closureMode = 'rework'"><span>⟳</span><div><strong>返修记录</strong><small>原因 · 路径 · 结果</small></div><b>{{ reworks.length }}</b></button>
        </div>

        <div class="closure-bar"><i class="qualified" :style="{ width: `${Math.max(0, reworkStats.qualified / Math.max(1, reworks.length) * 100)}%` }"></i><i class="processing" :style="{ width: `${Math.max(0, reworkStats.processing / Math.max(1, reworks.length) * 100)}%` }"></i><i class="failed" :style="{ width: `${Math.max(0, reworkStats.failed / Math.max(1, reworks.length) * 100)}%` }"></i></div>
        <div class="closure-stats">
          <div class="qualified"><span>● 返修合格</span><strong>{{ reworkStats.qualified }}</strong></div>
          <div class="processing"><span>● 返修中</span><strong>{{ reworkStats.processing }}</strong></div>
          <div class="failed"><span>● 返修失败</span><strong>{{ reworkStats.failed }}</strong></div>
        </div>

        <div class="closure-list-title"><strong>{{ closureMode === 'defect' ? '不良明细' : '返修明细' }}</strong><small>{{ dataSourceLabel }}</small></div>
        <div class="closure-list">
          <template v-if="closureMode === 'defect'">
            <button v-for="item in defects" :key="item.defectCode + item.productSn" @click="openDefectDetail(item)">
              <div><strong>{{ item.defectDesc }}</strong><span>▥ {{ item.productSn }}</span></div><p>🏭 {{ item.lineName }}<br>⌁ {{ item.responsibleProc }}</p><b :class="item.disposal === '报废' ? 'danger' : 'warning'">{{ item.disposal }}</b><i>›</i>
            </button>
          </template>
          <template v-else>
            <button v-for="item in reworks" :key="item.productSn" @click="openReworkDetail(item)">
              <div><strong>{{ item.reworkReason }}</strong><span>▥ {{ item.productSn }}</span></div><p>🏭 {{ item.lineName }}<br>⌁ {{ item.reworkPath.join(' → ') }}</p><b :class="item.reworkResult">{{ item.reworkResult === 'qualified' ? '返修合格' : item.reworkResult === 'processing' ? '返修中' : '返修失败' }}</b><i>›</i>
            </button>
          </template>
          <div v-if="closureMode === 'defect' ? defects.length === 0 : reworks.length === 0" class="quality-empty">UE 本次推送无{{ closureMode === 'defect' ? '不良' : '返修' }}数据</div>
        </div>
      </section>
    </aside>

    <!-- 在当前驾驶舱内展示质量详情弹窗。 -->
    <QualityDetailDialog
      v-if="activeDetail"
      :detail="activeDetail"
      @close="closeDetail"
      @focus-zone="focusZoneInUE"
      @view-profile="openQualityProfile"
    />
  </main>
</template>

<style scoped>
.quality-monitor {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 8px;
  padding: 0;
  overflow: hidden;
  background: transparent;
}

.quality-monitor button, .quality-monitor input, .quality-monitor select { font-family: inherit; }

.quality-left, .quality-right { min-height: 0; display: grid; gap: 8px; flex-shrink: 0; }
.quality-left { width: 380px; }
.quality-right { width: 420px; }
.quality-left { grid-template-rows: minmax(0, 1.08fr) minmax(0, .92fr); }
.quality-right { grid-template-rows: minmax(0, 1.08fr) minmax(0, .92fr); }
.quality-left > .panel, .quality-right > .panel { min-height: 0; display: flex; flex-direction: column; background: linear-gradient(180deg, rgba(0, 30, 60, .85), rgba(0, 20, 45, .72)); border-color: var(--panel-border); backdrop-filter: blur(6px); box-shadow: inset 0 1px 0 rgba(0, 212, 255, .06); }
.quality-center-transparent { flex: 1; min-width: 0; min-height: 0; background: transparent; pointer-events: none; }
.quality-empty { min-height: 54px; flex: 1; display: grid; place-items: center; color: #5f879c; font-size: 9px; text-align: center; }

.panel-header { gap: 8px; }
.panel-title { flex: 1; color: var(--primary-blue); font-size: 12px; font-weight: 600; }
.panel-meta { color: var(--text-secondary); font-size: 9px; font-weight: 400; opacity: .72; }

.spc-controls { display: grid; grid-template-columns: 42% 58%; gap: 7px; padding: 8px 9px 6px; }
.spc-controls label > span { display: block; margin-bottom: 4px; color: #608ca6; font-size: 9px; }
.spc-controls select, .spc-search > div { width: 100%; height: 31px; border: 1px solid rgba(0, 212, 255, .18); border-radius: 3px; background: rgba(0, 60, 120, .08); color: var(--text-primary); font: 600 10px Consolas, monospace; }
.spc-controls select { padding: 0 8px; outline: none; }
.spc-search > div { display: flex; align-items: center; }
.spc-search b { padding-left: 8px; color: #52dfff; }
.spc-search input { min-width: 0; flex: 1; padding: 0 7px; border: 0; outline: 0; background: transparent; color: #c9edf8; font-size: 9px; }
.spc-search button { align-self: stretch; padding: 0 10px; border: 0; border-left: 1px solid rgba(0, 212, 255, .18); background: rgba(0, 212, 255, .1); color: var(--primary-blue); font-size: 9px; cursor: pointer; }
.spc-meta { display: grid; grid-template-columns: 1.3fr 1fr .8fr; margin: 0 9px 7px; border: 1px solid rgba(0, 212, 255, .12); }
.spc-meta span { min-width: 0; padding: 7px 8px; color: #5f89a0; font-size: 8px; border-right: 1px solid rgba(0, 212, 255, .1); }
.spc-meta span:last-child { border: 0; }
.spc-meta b { display: block; margin-top: 3px; overflow: hidden; color: #c8eef8; font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }
.spc-summary { display: grid; grid-template-columns: 40% 60%; gap: 8px; padding: 0 9px; }
.cpk-card { min-width: 0; padding: 10px 9px; text-align: left; border: 1px solid rgba(0, 212, 255, .22); border-left: 3px solid #ffbd3e; background: linear-gradient(135deg, rgba(0, 92, 130, .34), rgba(2, 34, 59, .48)); color: #d9f6ff; cursor: pointer; }
.cpk-card > span { display: flex; justify-content: space-between; color: #75a5ba; font-size: 9px; }
.cpk-card > span small { color: #58dfff; }
.cpk-card > strong { display: flex; align-items: baseline; gap: 8px; margin: 6px 0; color: #ffbd3e; font: 700 26px Consolas, monospace; text-shadow: 0 0 10px rgba(255, 189, 62, .55); }
.cpk-card > strong i { color: #6d9db3; font: normal 10px sans-serif; }
.cpk-card > em { display: block; color: #ffbd3e; font-size: 8px; font-style: normal; }
.cpk-card > b { display: block; height: 5px; margin-top: 8px; overflow: hidden; border-radius: 4px; background: rgba(0, 212, 255, .14); }
.cpk-card > b i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #ff9f1a, #ffd65d); box-shadow: 0 0 8px #ffbd3e; }
.spc-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border-top: 1px solid rgba(0, 212, 255, .25); border-bottom: 1px solid rgba(0, 212, 255, .25); }
.spc-metrics div { min-width: 0; padding: 8px 6px; border-right: 1px solid rgba(0, 212, 255, .12); }
.spc-metrics div:nth-child(3n) { border-right: 0; }
.spc-metrics span { display: block; color: #608ba2; font-size: 8px; }
.spc-metrics strong { display: block; margin-top: 3px; color: #d8f6ff; font: 700 13px Consolas, monospace; }
.spc-chart-title, .warning-list-title, .closure-list-title { display: flex; align-items: center; justify-content: space-between; margin: 8px 10px 0; color: #c9eff8; font-size: 10px; }
.spc-chart-title small, .warning-list-title small, .closure-list-title small { color: #56839b; font-size: 8px; }
.spc-chart { min-height: 120px; flex: 1; margin: 0 6px 4px; cursor: pointer; }

.device-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding: 8px 8px 6px; }
.device-stats div { min-width: 0; padding: 7px 8px; border: 1px solid rgba(0, 212, 255, .12); background: rgba(0, 60, 120, .08); }
.device-stats span { display: block; overflow: hidden; color: #7da9bd; font-size: 8px; white-space: nowrap; }
.device-stats strong { float: right; margin-top: -12px; font: 700 16px Consolas, monospace; }
.device-stats small { display: block; margin-top: 4px; color: #50788c; font-size: 7px; }
.device-stats .running strong { color: var(--accent-green); }.device-stats .standby strong { color: var(--accent-yellow); }.device-stats .fault strong { color: #ff5477; }.device-stats .offline strong { color: #657b8a; }
.device-search { display: flex; align-items: center; gap: 7px; margin: 0 8px 6px; height: 29px; padding: 0 8px; border: 1px solid rgba(0, 212, 255, .12); background: rgba(0, 60, 120, .08); color: var(--primary-blue); }
.device-search input { min-width: 0; flex: 1; border: 0; outline: 0; background: transparent; color: #cbeef8; font-size: 9px; }
.device-search b { color: #68a1b9; font-size: 8px; }
.device-table-head, .device-list button { display: grid; grid-template-columns: 1.25fr 1.4fr .72fr .72fr; align-items: center; gap: 6px; padding: 0 9px; }
.device-table-head { min-height: 25px; margin: 0 8px; color: #527d93; font-size: 8px; background: rgba(0, 91, 124, .12); }
.device-list { min-height: 0; flex: 1; overflow-y: auto; margin: 0 8px 7px; }
.device-list button { width: 100%; min-height: 42px; border: 0; border-bottom: 1px solid rgba(0, 212, 255, .1); background: rgba(0, 60, 120, .08); color: var(--text-secondary); text-align: left; cursor: pointer; }
.device-list button:hover { background: rgba(0, 212, 255, .08); }
.device-list strong { color: #d9f4fb; font: 700 9px Consolas, monospace; }
.device-list span { overflow: hidden; font-size: 8px; text-overflow: ellipsis; white-space: nowrap; }
.device-list i, .device-list b { justify-self: start; min-width: 44px; padding: 3px 6px; border: 1px solid currentColor; border-radius: 10px; font-size: 8px; font-style: normal; text-align: center; }
.device-list i.running, .device-list b.ok { color: var(--accent-green); }.device-list i.standby { color: var(--accent-yellow); }.device-list i.fault, .device-list b.ng { color: #ff5477; }.device-list i.offline { color: #6c8190; }.device-list b.pending { color: var(--accent-yellow); }

.warning-panel { border-color: rgba(255, 72, 110, .34); }
.warning-total { display: grid; grid-template-columns: 82px 1fr 58px 58px; min-height: 67px; margin: 8px 9px 6px; border: 1px solid rgba(255, 72, 110, .34); border-left: 3px solid #ff4d71; background: linear-gradient(90deg, rgba(121, 24, 56, .55), rgba(17, 33, 58, .48)); }
.warning-total > * { display: flex; flex-direction: column; justify-content: center; padding: 7px 9px; border-right: 1px solid rgba(255, 72, 110, .12); }
.warning-total > *:last-child { border: 0; }
.warning-total span { color: #a47b90; font-size: 8px; }.warning-total strong { margin-top: 3px; color: #ff5477; font: 700 25px Consolas, monospace; }.warning-total p { color: #dab5c5; font-size: 9px; }.warning-total b { color: #ffbf42; font: 700 16px Consolas, monospace; }
.warning-categories { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; padding: 0 9px 6px; }
.warning-categories div { padding: 7px 5px; border: 1px solid rgba(0, 212, 255, .1); background: rgba(0, 60, 120, .08); }
.warning-categories span { display: block; overflow: hidden; color: #7fa7bb; font-size: 7px; white-space: nowrap; }.warning-categories strong { display: block; margin-top: 3px; color: #d8f6ff; font: 700 14px Consolas, monospace; }.warning-categories small { color: #4e7488; font-size: 7px; }
.warning-list { min-height: 0; flex: 1; overflow-y: auto; margin: 6px 9px 8px; display: flex; flex-direction: column; gap: 5px; }
.warning-list button { display: grid; grid-template-columns: 28px 1fr 76px 48px 10px; align-items: center; gap: 5px; min-height: 52px; padding: 6px 8px; border: 1px solid rgba(255, 76, 112, .16); border-left: 3px solid #ff4d71; background: rgba(0, 60, 120, .08); color: var(--text-secondary); text-align: left; cursor: pointer; }
.warning-list button.processing { border-left-color: #ffb832; }.warning-symbol { width: 25px; height: 25px; display: grid; place-items: center; border-radius: 50%; background: rgba(255, 68, 99, .12); color: #ff5477; }
.warning-list button div { min-width: 0; }.warning-list button div strong { display: block; color: #e8f7fb; font-size: 9px; }.warning-list button div small, .warning-list button div em { display: block; overflow: hidden; color: #688fa3; font-size: 7px; font-style: normal; text-overflow: ellipsis; white-space: nowrap; }.warning-list time { color: #657e90; font: 7px Consolas, monospace; }.warning-list button > b { justify-self: start; padding: 3px 6px; border: 1px solid #ff5477; border-radius: 9px; color: #ff5477; font-size: 7px; }.warning-list button.processing > b { border-color: #ffb832; color: #ffb832; }.warning-list button > i { color: #5a8ba0; font-style: normal; }

.closure-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 9px; }
.closure-tabs button { min-width: 0; display: flex; align-items: center; gap: 8px; min-height: 54px; padding: 8px 10px; border: 1px solid rgba(0, 212, 255, .12); border-radius: 3px; background: rgba(0, 60, 120, .08); color: var(--text-secondary); text-align: left; cursor: pointer; }.closure-tabs button.active { border-color: rgba(0, 212, 255, .3); background: rgba(0, 212, 255, .1); color: var(--text-primary); }.closure-tabs button > span { color: var(--primary-blue); font-size: 19px; }.closure-tabs button div { min-width: 0; flex: 1; }.closure-tabs button strong, .closure-tabs button small { display: block; }.closure-tabs button strong { font-size: 10px; }.closure-tabs button small { margin-top: 2px; color: var(--text-secondary); opacity: .7; font-size: 7px; }.closure-tabs button b { color: var(--text-primary); font: 700 18px Consolas, monospace; }
.closure-bar { display: flex; height: 9px; margin: 0 10px; overflow: hidden; border-radius: 5px; background: rgba(52, 76, 93, .5); }.closure-bar i.qualified { background: #40e0b4; }.closure-bar i.processing { background: #ffbd42; }.closure-bar i.failed { background: #ff4d71; }
.closure-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 7px 10px 5px; }.closure-stats div { padding: 7px 8px; border-left: 2px solid currentColor; background: rgba(0, 60, 120, .08); }.closure-stats span { color: var(--text-secondary); font-size: 7px; }.closure-stats strong { float: right; color: currentColor; font: 700 16px Consolas, monospace; }.closure-stats .qualified { color: #40e0b4; }.closure-stats .processing { color: #ffbd42; }.closure-stats .failed { color: #ff4d71; }
.closure-list { min-height: 0; flex: 1; overflow-y: auto; margin: 6px 9px 8px; display: flex; flex-direction: column; gap: 5px; }.closure-list button { display: grid; grid-template-columns: 1.1fr 1.25fr 58px 10px; align-items: center; gap: 7px; min-height: 58px; padding: 7px 8px; border: 1px solid rgba(0, 212, 255, .08); border-left: 3px solid #ffbd42; background: rgba(0, 60, 120, .08); color: var(--text-secondary); text-align: left; cursor: pointer; }.closure-list button:hover { background: rgba(0, 212, 255, .1); border-color: rgba(0, 212, 255, .3); }.closure-list div { min-width: 0; }.closure-list div strong { display: block; overflow: hidden; color: var(--text-primary); font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }.closure-list div span, .closure-list p { color: var(--text-secondary); opacity: .8; font-size: 7px; line-height: 1.45; }.closure-list button > b { justify-self: start; padding: 3px 7px; border: 1px solid currentColor; border-radius: 10px; font-size: 7px; }.closure-list button > b.qualified { color: #40e0b4; }.closure-list button > b.processing, .closure-list button > b.warning { color: #ffbd42; }.closure-list button > b.failed, .closure-list button > b.danger { color: #ff4d71; }.closure-list button > i { color: #5891aa; font-style: normal; }

@media (max-width: 1450px) {
  .quality-left { width: 330px; }
  .quality-right { width: 370px; }
}
</style>
