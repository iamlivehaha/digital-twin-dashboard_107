# 仓储物流需求、数据 JSON 与 UE 交互核对总结

## 1. 核对范围

本总结只针对“仓储物流”模块，核对以下资料和当前实现：

- `D:\Code\newMF-20260820\MF-TurbineMonitor-master\source\107-0613-2.xmind`
- `D:\Code\newMF-20260820\MF-TurbineMonitor-master\source\孪生方案-重要需完全按照.docx`
- `D:\Code\newMF-20260820\MF-TurbineMonitor-master\source\数字孪生数据对接需求清单.xlsx`
- [`前端数据接口设计.md`](./前端数据接口设计.md)
- [`WarehouseMonitor.vue`](../digital-twin-dashboard/src/components/WarehouseMonitor.vue)
- [`WarehouseDetailDialog.vue`](../digital-twin-dashboard/src/components/WarehouseDetailDialog.vue)
- [`warehouse.ts`](../digital-twin-dashboard/src/types/warehouse.ts)
- [`UE_INTEGRATION.md`](../digital-twin-dashboard/UE_INTEGRATION.md)
- [`ue-bridge.ts`](../digital-twin-dashboard/src/utils/ue-bridge.ts)
- [`Header.vue`](../digital-twin-dashboard/src/components/Header.vue)

结论：当前仓储 JSON 能支撑现有页面展示，但还不能完整满足三份需求资料，也不足以覆盖所有 Vue → UE 联动。主要缺口集中在 AGV 准时率依据、报警明细、三座立库和堆垛机、机器人动作、库存预警以及完整物料追溯。

## 2. 源文件完整性

本次核对不修改三份需求源文件。核对时的 SHA-256 如下：

| 文件 | SHA-256 |
|---|---|
| `107-0613-2.xmind` | `AB6ACEB70EC09F4FEA38BF72E6CE6ED266EC12A199509486494D699BE86F4500` |
| `孪生方案-重要需完全按照.docx` | `B46145CBFCEEEF9B70DA1CF9AA16BB1491D44675B4EC7ABB8CA5C98F2D1A273B` |
| `数字孪生数据对接需求清单.xlsx` | `58AF4EB10F39D75A4123376B79D5B208CEE9851BD7309FBE8EEB041A59DE799C` |

Word 因当前环境缺少 LibreOffice，只完成了完整段落和表格的结构化读取，没有完成分页视觉渲染。

## 3. 仓储物流需求基线

### 3.1 XMind 主需求

三维场景由 UE 实现：

- 4 台 AGV 位置同步。
- 具身机器人位姿和状态同步。
- 两座成品立体仓库、一座生产准备立体仓库的出入库同步。
- 料盒和堆垛机同步。
- 重点物料流转航线展示。

Vue 屏幕空间 UI：

- AGV 利用率。
- 任务准时率。
- AGV 编号、电量、速度、任务状态、故障状态。
- AGV 失联、低电量、故障、任务超时预警。
- 机器人位置、电量、任务状态。
- 工位缺料、日出入库、物料追溯。

世界空间交互：

- 点击物料或料盒查看库位详情。
- 查看 AGV 任务详情。
- ICS 触发工位物料呼叫气泡。

### 3.2 Word 补充要求

- 库位详情关联订单和工单。
- 库存缺货和积压预警。
- AGV 平均任务耗时。
- 机器人动作轨迹、当前动作和完成进度。
- 追溯节点记录操作人员和检验结果。
- 支持上游供应商、入库检验和存储环境追溯。
- 支持下游工位、装配产品和关联订单追溯。

### 3.3 AGV 数量冲突

| 来源 | 数量要求 |
|---|---|
| XMind | 4 台 AGV |
| Word | 4 台 AGV |
| Excel `工位及设备!B182` | AGV × 4 ＋ AGV 充电桩 |
| Excel `工位及设备!C192` | AGV 5 台 |

当前应继续按 4 台 AGV 开发。Excel 的“5 台”必须由业务方确认，不能自行增加第五台。

## 4. 当前仓储 JSON 已覆盖的内容

`WarehouseMonitorPayload` 当前包含：

- `summary`
- `agvs`
- `robots`
- `dailyInOut`
- `inOutRecords`
- `shortages`
- `bins`
- `materialCalls`
- `materialTraces`

现有字段已经覆盖基础 AGV 状态、机器人基础状态、日出入库汇总、出入库流水、工位缺料、料盒详情、物料呼叫和简化物料追溯。

## 5. 当前 JSON 主要缺口

| 功能 | 当前 JSON 状态 | 还缺什么 |
|---|---|---|
| AGV 基础状态 | 已有编号、电量、速度、位置、任务状态、故障状态 | 基础部分已覆盖 |
| AGV 利用率 | 已有 `utilization`、`fleetUtilization` 最终结果 | 缺统计开始/结束时间、任务执行时长、充电时长等计算依据 |
| 任务准时率 | 有 `onTimeRate` 和任务数 | 缺要求送达/计划完成时间；`totalTaskCount` 没有明确表示“已完成任务数” |
| AGV 平均任务耗时 | 没有 | Word 明确要求，需要补充 |
| AGV 报警 | 只有 `faultStatus` | 缺失联、低电量、故障、任务超时的报警类型、时间、级别、状态和说明 |
| AGV 任务 | 只有当前任务 | 缺历史任务、要求送达时间和完整生命周期状态 |
| 三座立库 | 只有部分记录中的 `warehouseCode` | 缺仓库名称、类型和编码映射，无法可靠实现三座立库切换 |
| 料盒/库位 | 已有库位、货架、物料、批次、数量和时间 | 缺所属仓库、三维位置、关联订单和关联工单 |
| 堆垛机 | 完全没有 | 缺编号、所属立库、位置、动作、运行状态和故障状态 |
| 具身机器人 | 已有位置、电量和任务状态 | 缺当前动作、完成进度和动作轨迹 |
| 库存预警 | 没有 | 缺缺货预警、积压预警及阈值/处置状态 |
| 出入库 | 已有日汇总和带 `occurTime` 的流水 | 时间戳已经具备，但缺三座立库基础信息和配送目标信息 |
| 物料呼叫 | 基本完整 | `MaterialShortage.responseTime` 当前强制为字符串，未响应时应允许 `null` |
| 物料追溯 | 已有简化节点 | 缺操作人员、检验结果、供应商、入库检验、存储环境、下游产品 SN、订单和工单 |

以下只作为待确认的字段结构候选，不能在 ICS、UE、前端三方确认前直接作为生产契约：

```json
{
  "summary": {
    "completedTaskCount": 0,
    "averageTaskDurationSeconds": null,
    "statisticsStartTime": "2026-08-26T08:00:00+08:00",
    "statisticsEndTime": "2026-08-26T16:00:00+08:00",
    "taskExecutionSeconds": 0,
    "chargingSeconds": 0
  },
  "warehouses": [],
  "stackers": [],
  "inventoryAlerts": [],
  "agvs": [
    {
      "task": {
        "requiredArrivalTime": null
      },
      "alarms": []
    }
  ],
  "robots": [
    {
      "currentAction": null,
      "progress": null,
      "trajectory": []
    }
  ]
}
```

## 6. 与《前端数据接口设计.md》的差异

当前代码实际上比接口设计文档更完整，文档已经落后：

- 文档缺少顶层 `schemaVersion`、`pushTime`、`shiftName` 和 `summary`。
- 文档没有 `inOutRecords`。
- 文档没有完整的 `MaterialTrace` 结构。
- 文档中的 `BinDetail` 缺少 `rackCode`、`materialName` 和 `unit`。
- 文档中的 `MaterialCall` 缺少 `callCode` 和 `deliverTaskCode`。
- 文档仍写日出入库“缺时间戳”，但当前 `inOutRecords[].occurTime` 已经提供事件时间。
- 文档没有完整枚举、空值、时间格式和单位约束。
- `MaterialShortage.responseTime` 应允许 `null`，以表达尚未响应。

应先确认最终 JSON 契约，再同步更新接口设计文档、TypeScript 类型、运行时校验、代码接口注释和 `UE_INTEGRATION.md`，不能让 UE 按当前旧文档直接对接。

## 7. Vue 与 UE 当前已经实现的交互

### 7.1 顶部进入仓储物流页面

Vue 当前实际发送：

```json
{
  "panel": "storage",
  "source": "top-nav"
}
```

- 事件：`onPanelSwitch`
- 发送位置：`Header.vue` 的顶部导航点击处理函数。
- UE 应切换到仓储物流三维场景。

但 `UE_INTEGRATION.md` 当前写的是：

```json
{
  "panelId": "storage",
  "panelName": "仓储物流"
}
```

代码和文档不一致。最稳妥的方向是保留 Header 七个页面共用的现有发送方式，让 UE 先按实际代码接收 `{panel, source}`；三方确认后再同步修正文档。不要只给仓储页单独改成另一套参数。

### 7.2 点击 AGV 卡片

Vue 当前发送：

```json
{
  "agvId": "AGV-01",
  "status": "executing"
}
```

- 事件：`onAgvFocus`
- Vue 不打开 AGV 二级详情。
- UE 应根据 `agvId` 找到对应 AGV Actor，聚焦镜头并显示其当前位置。
- 此交互已经实现。

### 7.3 UE 点击料盒

UE 调用 Vue：

```json
{
  "binCode": "LOC-01-01-002"
}
```

- 回调：`openWarehouseBinDetail`
- Vue 根据最近一次 `updateWarehouseMonitor` 快照中的 `bins[].binCode` 打开料盒详情。
- 此交互已经实现。

### 7.4 UE 定时推送仓储快照

UE 调用：

```javascript
window.ue.interface.updateWarehouseMonitor(data)
```

Vue 注册：

```typescript
registerUEInterfaceFunction('updateWarehouseMonitor', updateWarehouseMonitor)
```

UE 定时推送完整仓储快照；Vue 只负责解析、校验和更新屏幕 UI。快照结构不符合约定时，Vue 拒绝该帧并保留上一帧数据。

## 8. 需要补充或确认的 Vue → UE 交互

| Vue/UE 操作位置 | UE 应执行的动作 | 事件及 JSON | 当前状态 |
|---|---|---|---|
| 顶部“仓储物流” | 切换到仓储三维场景 | `onPanelSwitch`：`{"panel":"storage","source":"top-nav"}` | 已发送，但文档需统一 |
| 中央“总览” | 显示仓储总览 | 候选：`{"panel":"storage","viewMode":"overview","source":"scene-toolbar"}` | UE 接口待确认 |
| 中央“物料/料盒” | 显示物料、料盒和立库 | 候选：`viewMode="material"` | UE 接口待确认 |
| 中央“AGV任务” | 显示 AGV 和任务航线 | 候选：`viewMode="agv-task"` | UE 接口待确认 |
| 中央“物料呼叫” | 显示呼叫工位气泡 | 候选：`viewMode="material-call"` | UE 接口待确认 |
| AGV 卡片 | 聚焦对应 AGV 的三维位置，Vue 不弹出二级详情 | `onAgvFocus`：`{"agvId":"AGV-01","status":"executing"}` | 已实现 |
| 后续三座立库选择器 | 聚焦指定立库 | 可复用 `onFactoryFocusZone`：`{"zoneId":"W-01","zoneName":"生产准备立体库"}` | 事件已有，但页面和仓库基础数据未补 |
| UE 点击料盒 | Vue 打开料盒详情 | `openWarehouseBinDetail`：`{"binCode":"LOC-01-01-002"}` | 已实现 |
| 点击机器人 | 聚焦机器人并显示动作 | 暂无已确认事件 | 不能编造 |
| 点击单条缺料预警 | 复用 `onFactoryFocusZone` 聚焦目标工位，Vue 高亮选中记录且不弹出二级详情 | `{"zoneId":"功能阀装配工作站1","zoneName":"功能阀装配工作站1"}` | Vue 已实现；当前暂按工位名称定位，待 UE 映射确认 |
| 点击物料追溯 | 高亮物料流转航线 | 暂无已确认事件 | 不能编造 |
| 点击出入库记录 | 聚焦立库或播放出入库动画 | 暂无已确认事件 | 不能编造 |
| ICS 触发物料呼叫 | UE 显示工位气泡，并可通知 Vue 打开指定呼叫详情 | 缺少用 `callCode` 定位详情的回调 | 需 UE 确认 |

中央“总览 / 物料·料盒 / AGV任务 / 物料呼叫”四个按钮目前只改变 Vue 激活状态，没有向 UE 发送事件。

候选复用方式是在 UE 确认后扩展已有 `onPanelSwitch`：

```json
{
  "panel": "storage",
  "viewMode": "overview",
  "source": "scene-toolbar"
}
```

`viewMode` 候选值：

- `overview`
- `material`
- `agv-task`
- `material-call`

该载荷当前尚未写入正式接口文档，必须先取得 UE 确认，不能直接实现。

## 9. Vue 和 UE 的职责边界

- Vue 只负责屏幕 UI、筛选、详情弹窗、状态反馈和用户操作入口。
- 三座立库、AGV、机器人、料盒、堆垛机、航线、镜头、高亮和动画都由 UE 实现。
- Vue 点击时只需给 UE 发送唯一标识和动作上下文，例如 `agvId`、`zoneId`、`viewMode`。
- Vue 不需要把完整仓储快照重新发回 UE。
- 完整业务数据由 UE 通过 `updateWarehouseMonitor` 定时推送给 Vue。
- ICS 触发的物料呼叫气泡、AGV 轨迹、立库出入库和机器人动作应由 UE 根据其业务数据执行。
- `ue-bridge.ts` 继续作为全仓共用通信基础设施，仓储页不能新增第二套桥接层。

## 10. 推荐确认顺序

1. 确认 AGV 最终数量是 4 台还是 5 台；当前继续按 4 台。
2. 统一 `onPanelSwitch` 的正式 JSON，优先保持 Header 七个页面同一写法。
3. 确认中央四种仓储视图是否允许复用 `onPanelSwitch + viewMode`。
4. 确认三座立库的编码、名称和类型，以便复用 `onFactoryFocusZone`。
5. 确认 AGV 要求送达时间、已完成任务数和平均任务耗时的数据字段。
6. 确认 AGV 报警、堆垛机、机器人动作、库存预警和完整追溯字段。
7. 最后再统一修改 `warehouse.ts`、页面校验、接口 JSON 注释、`UE_INTEGRATION.md` 和《前端数据接口设计.md》并进行 UE 联调。
