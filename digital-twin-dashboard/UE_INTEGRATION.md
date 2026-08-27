# UE5 通信接口文档

本项目通过 `ue-bridge.ts` 与 UE5 数字孪生场景进行双向通信。

## 通信协议

### 方式 1：全局函数 `ue5(eventName, data, callbackId)`
```javascript
// JS 端
ue5('onWeatherChange', { weather: 'rainy', intensity: 0.6 }, 'cb_1')
```

```cpp
// UE5 C++ 端（UFUNCTION 暴露给蓝图或 Web Browser）
UFUNCTION(BlueprintCallable, Category = "UEBridge")
void ue5(const FString& EventName, const FString& DataJson, const FString& CallbackId)
{
    // 解析 DataJson 获取事件数据
    TSharedPtr<FJsonObject> JsonObject;
    auto Reader = TJsonReaderFactory<>::Create(DataJson);
    FJsonSerializer::Deserialize(Reader, JsonObject);

    FString Weather = JsonObject->GetStringField("weather");
    float Intensity = JsonObject->GetNumberField("intensity");

    // 根据事件分发处理
    if (EventName == "onWeatherChange") {
        HandleWeatherChange(Weather, Intensity);
    }

    // 如果需要回调，使用 ExecuteJavascript 返回
    if (!CallbackId.IsEmpty()) {
        FString JsCallback = FString::Printf(
            TEXT("window.__ueCallbacks['%s']({success: true, data: 'OK'});"),
            *CallbackId
        );
        WebBrowserWidget->ExecuteJavascript(JsCallback);
    }
}
```

### 方式 2：`ue.interface.broadcast(eventName, data)`
```javascript
ue.interface.broadcast('onWeatherChange', JSON.stringify({weather: 'rainy'}))
```

## 已注册事件列表

### 天气控制
| 事件名 | 数据结构 | 触发场景 |
|--------|----------|----------|
| `onWeatherChange` | `{weather, label, event, intensity, windDirection, windLevel}` | 切换晴天/雨天/下雪 |

天气枚举值：`sunny` / `rainy` / `snowy`

### 时间控制
| 事件名 | 数据结构 | 触发场景 |
|--------|----------|----------|
| `onTimeChange` | `{hour, minute, totalMinutes, timeString, percent, pause}` | 拖动时间轴 |
| `onTimePlay` | `{isPlaying: true}` | 点击播放按钮 |
| `onTimePause` | `{isPlaying: false}` | 点击暂停按钮 |
| `onTimeReset` | `{}` | 重置时间 |

### 工厂视图
| 事件名 | 数据结构 | 触发场景 |
|--------|----------|----------|
| `onFactoryZoomIn` | `{}` | 工厂视图放大 |
| `onFactoryZoomOut` | `{}` | 工厂视图缩小 |
| `onFactoryResetView` | `{}` | 重置视角 |
| `onFactoryFocusZone` | `{zoneId, zoneName}` | 聚焦产线/仓库 |

### 设备控制
| 事件名 | 数据结构 | 触发场景 |
|--------|----------|----------|
| `onDeviceClick` | `{deviceId, deviceName}` | 点击设备 |
| `onDeviceHighlight` | `{deviceId, highlight: boolean}` | 高亮设备 |
| `onAgvFocus` | `{agvId, status}` | 聚焦 AGV |

### KPI 数据
| 事件名 | 数据结构 | 触发场景 |
|--------|----------|----------|
| `onKpiRefresh` | `{timestamp}` | 刷新 KPI 数据 |

### 报警控制
| 事件名 | 数据结构 | 触发场景 |
|--------|----------|----------|
| `onAlarmAck` | `{alarmId, level}` | 确认报警 |
| `onAlarmFocus` | `{alarmId}` | 聚焦报警 |

### 通用控制
| 事件名 | 数据结构 | 触发场景 |
|--------|----------|----------|
| `onFullscreen` | `{timestamp}` | 全屏切换 |
| `onRefresh` | `{timestamp}` | 数据刷新 |
| `onSettings` | `{timestamp}` | 打开设置 |
| `onPanelSwitch` | `{panelId, panelName}` | 切换面板 |

## UE → JS 通信

UE 主动推送统一调用 `window.ue.interface` 下由 Vue 注册的函数。前端直接复用智能驾驶舱现有的 `registerUEInterfaceFunction` 注册方式。

### 设备监测定时推送

| 函数名 | 方向 | 推送方式 | 数据结构 |
|--------|------|----------|----------|
| `updateDeviceMonitor` | UE → Vue | UE 按约定周期推送完整快照 | `DeviceMonitorPayload` |

UE 侧每次定时器触发时调用：

```javascript
window.ue.interface.updateDeviceMonitor(data)
```

UE C++ 可按下面方式把符合契约的完整 JSON 推送给 Vue；`DeviceJson` 必须是 JSON 对象文本，不能再次包成带引号的字符串：

```cpp
FString JsCode = FString::Printf(
    TEXT("window.ue && window.ue.interface && window.ue.interface.updateDeviceMonitor && window.ue.interface.updateDeviceMonitor(%s);"),
    *DeviceJson
);
WebBrowserWidget->ExecuteJavascript(JsCode);
```

前端实际注册方式：

```typescript
registerUEInterfaceFunction('updateDeviceMonitor', updateDeviceMonitor)
```

UE 每次需要推送的完整 JSON 如下：

```json
{
  "schemaVersion": "1.0",
  "pushTime": "2026-08-25T16:00:00+08:00",
  "ledgers": [
    {
      "equipCode": "ASSET-EQ-0105",
      "equipMachineName": "DDV2精密装配设备-001",
      "model": "MF-ASSEMBLY-06",
      "vendor": "博世力士乐",
      "workStationName": "功能阀装配工作站2",
      "ip": "10.20.10.61"
    }
  ],
  "statuses": [
    {
      "equipCode": "ASSET-EQ-0105",
      "equipMachineName": "DDV2精密装配设备-001",
      "equipStatus": "online"
    }
  ],
  "params": [
    {
      "equipCode": "ASSET-EQ-0105",
      "temperature": 35.6,
      "pressure": null,
      "voltage": 220.3,
      "current": 5,
      "torque": null,
      "speed": 1455,
      "displacement": null,
      "airPressure": null,
      "alarmStatus": "normal",
      "updateTime": "2026-08-25T16:00:00+08:00"
    }
  ],
  "alarms": [
    {
      "equipCode": "ASSET-EQ-0105",
      "alarmCode": "EQ-1020",
      "alarmName": "设备节拍超时",
      "alarmLevel": "P3",
      "occurTime": "2026-08-25T15:35:00+08:00",
      "recoverTime": null
    }
  ],
  "inspections": [
    {
      "equipCode": "ASSET-EQ-0105",
      "planCode": "INS-001",
      "planName": "日常点检",
      "planDate": "2026-08-26T10:00:00+08:00",
      "finishDate": null,
      "status": "pending",
      "type": "inspection"
    }
  ],
  "gantt": [
    {
      "equipCode": "ASSET-EQ-0105",
      "state": "running",
      "startTime": "2026-08-25T08:00:00+08:00",
      "endTime": null,
      "fault": null
    },
    {
      "equipCode": "ASSET-EQ-0534",
      "state": "fault",
      "startTime": "2026-08-25T15:10:00+08:00",
      "endTime": null,
      "fault": {
        "faultCode": "EQ-1019",
        "faultDesc": "运行参数越限",
        "relatedOrder": "WO-001",
        "relatedProc": "外观检测",
        "handler": "P-006",
        "result": "未恢复"
      }
    }
  ],
  "efficiencies": [
    {
      "equipCode": "ASSET-EQ-0105",
      "availability": 94.0,
      "performance": 87.8,
      "quality": 97.8,
      "oee": 80.7,
      "taktDeviation": { "avg": 6.0, "unit": "秒" }
    }
  ]
}
```

字段约束：

- 顶层字段和数组内字段均必填；七个数组均允许传空数组 `[]`。
- `equipStatus`：`online` / `offline` / `fault` / `maintain`。
- `state`：`running` / `idle` / `fault` / `offline` / `maintain`；当前未结束的状态段 `endTime` 传 `null`。
- `alarmLevel`：`P1` / `P2` / `P3`；未恢复报警的 `recoverTime` 传 `null`。
- 点检保养 `status`：`pending` / `completed` / `overdue`；`type`：`inspection` / `maintain`；未完成的 `finishDate` 传 `null`。
- 运行参数和效率数值不带单位，数据源缺失时传 `null`，前端显示“—”；`taktDeviation.unit` 固定为“秒”。
- 时间统一使用带时区的 ISO 8601 字符串。
- OEE 必须与驾驶舱保持同一口径：`OEE = availability × performance × quality`；前端展示 UE 推送值，不自行伪造生产日历或计划停机数据。
- Vue 点击设备只复用已有 `onDeviceClick` 和 `onDeviceHighlight`；设备模型、镜头、高亮及空间状态由 UE 负责。

### 设备监测字段与《前端数据接口设计.md》对照

| 快照字段 | 对应设计对象 | 用途 |
|----------|--------------|------|
| `ledgers` | 5.1 `DeviceLedger` | 设备编码、名称、型号、厂家、工位和 IP |
| `statuses` | 5.2 `DeviceStatus` | 在线、离线、故障和维护状态 |
| `alarms` | 5.3 `DeviceAlarm` | 报警编码、名称、级别、发生和恢复时间 |
| `inspections` | 5.4 `Inspection` | 点检/保养计划、计划日期、完成日期和状态 |
| `params` | 5.5 `DeviceParams` | 温度、压力、电气和工艺运行参数 |
| `gantt` | 5.6 `DeviceGantt` | 运行状态时间段及关联故障详情 |
| `efficiencies` | 5.7 `DeviceEfficiency` | A/P/Q、OEE 和节拍偏差 |

实现中为二级详情关联和数据时效补充了两个必填字段：

- `inspections[].equipCode`：把点检/保养计划关联到设备台账。
- `params[].updateTime`：标识该设备参数帧的采集/更新时间，使用带时区 ISO 8601。

以下内容虽然出现在设备监测需求说明中，但《前端数据接口设计.md》尚未给出可执行 JSON 结构，因此本版不编造字段：

- 生产日历、计划停机时段、标准节拍、总产量、运行时间和良品数的原始明细；当前只接收 5.7 已定义的效率结果，缺少值传 `null`。
- 启停、安全门、夹具到位和传感器到位信号；设备详情统一显示“待接入”。
- 独立的故障频次/类型统计和维修履历；当前只展示 `alarms` 与 `gantt[].fault` 已定义的记录。

### 设备选择与场景高亮（Vue → UE）

Vue 点击设备时先发送设备选择事件：

```typescript
callUE(UE_EVENTS.DEVICE_CLICK, {
  deviceId: 'ASSET-EQ-0105',
  deviceName: 'DDV2精密装配设备-001'
})
```

对应 UE 收到的业务 JSON：

```json
{
  "deviceId": "ASSET-EQ-0105",
  "deviceName": "DDV2精密装配设备-001"
}
```

- 事件名：`onDeviceClick`。
- `deviceId`、`deviceName` 均为必填字符串，分别对应 `ledgers[].equipCode` 和 `ledgers[].equipMachineName`。

随后复用设备高亮事件：

```typescript
callUE(UE_EVENTS.DEVICE_HIGHLIGHT, {
  deviceId: 'ASSET-EQ-0105',
  highlight: true
})
```

对应 UE 收到的业务 JSON：

```json
{
  "deviceId": "ASSET-EQ-0105",
  "highlight": true
}
```

- 事件名：`onDeviceHighlight`。
- `deviceId` 为必填字符串；`highlight` 为必填布尔值，`true` 表示高亮，切换到其他设备前对旧设备发送 `false`。
- 两个事件都通过现有 `callUE` 发送；浏览器未连接 UE 时只输出模拟日志，不影响 Vue 屏幕详情打开。
- 当前没有约定“UE 点击三维设备后主动打开 Vue 二级弹窗”的回调名，因此本版不新增猜测接口；如需该方向，需先确认函数名及 `{ equipCode }` 载荷。

### 质量监控定时推送

| 函数名 | 方向 | 推送方式 | 数据结构 |
|--------|------|----------|----------|
| `updateQualityMonitor` | UE → Vue | UE 按约定周期推送完整快照 | `QualityMonitorPayload` |

UE 侧推荐在每次定时器触发时执行以下 JavaScript；`QualityJson` 必须是符合下方契约的完整 JSON 文本：

```cpp
// UE 定时器触发后，把完整质量快照推送给当前质量监控页面。
FString JsCode = FString::Printf(
    TEXT("window.ue && window.ue.interface && window.ue.interface.updateQualityMonitor && window.ue.interface.updateQualityMonitor(%s);"),
    *QualityJson
);
WebBrowserWidget->ExecuteJavascript(JsCode);
```

前端实际注册方式：

```typescript
registerUEInterfaceFunction('updateQualityMonitor', updateQualityMonitor)
```

UE 每次需要推送的完整 JSON 如下：

```json
{
  "schemaVersion": "1.0",
  "pushTime": "2026-08-25T14:30:00+08:00",
  "spcData": [
    {
      "batchNo": "BATCH-02-05",
      "workOrder": "WO-010",
      "lineName": "壳体组件装调产线",
      "itemCode": "Q-001",
      "inspectItem": "密封面跳动",
      "workStationName": "壳体装配准备工作站",
      "sampleTime": "2026-08-25T14:29:56+08:00",
      "partNo": "HS-A01",
      "productSn": [
        { "code": "SN-20260825-0037", "result": "ng" }
      ],
      "measureValues": [10.01, 10.05, 10.02],
      "usl": 10.1,
      "lsl": 9.9,
      "mean": 10.0267,
      "range": 0.04,
      "std": 0.0163,
      "cp": 1.48,
      "cpu": 1.11,
      "cpl": 1.85,
      "cpk": 1.11
    }
  ],
  "inspectDevices": [
    {
      "inspectCode": "ASSET-EQ-0106",
      "inspectItem": "装调综合尺寸",
      "inspectStatus": "running",
      "inspectResult": "ok",
      "lineName": "功能阀组件产线",
      "workStationName": "功能阀装配工作站3",
      "productSn": "SN-20260825-0009",
      "measureValue": "10.000 mm",
      "specRange": "9.900-10.100 mm",
      "inspectTime": "2026-08-25T14:29:58+08:00"
    }
  ],
  "qualityWarnings": [
    {
      "alarmCode": "QA-003",
      "alarmName": "连续不良",
      "alarmLevel": "P1",
      "occurTime": "2026-08-25T14:28:00+08:00",
      "lineName": "功能阀组件产线",
      "workStationName": "功能阀装配工作站1",
      "productSn": "SN-20260825-0025",
      "defectCode": "D-003",
      "defectDesc": "检测值连续超出控制规则",
      "responsibleProc": "功能阀装配工序",
      "disposal": "待确认",
      "status": "unhandled"
    }
  ],
  "defects": [
    {
      "productSn": "SN-20260825-0073",
      "lineName": "作动筒装调产线",
      "workStationName": "作动筒总装工作站",
      "defectCode": "D-007",
      "defectDesc": "终检尺寸超差",
      "severity": "一般",
      "responsibleProc": "作动筒总装工序",
      "disposal": "返修",
      "discoverTime": "2026-08-25T14:18:00+08:00",
      "status": "unhandled"
    }
  ],
  "reworks": [
    {
      "productSn": "SN-20260825-0049",
      "lineName": "门筒分离组件装调产线",
      "workStationName": "油嘴安装工作站",
      "defectCode": "D-005",
      "reworkCount": 1,
      "reworkReason": "终检尺寸超差",
      "reworkPerson": "P-013",
      "reworkStation": "ST-0304",
      "startTime": "2026-08-25T14:20:00+08:00",
      "endTime": null,
      "reworkPath": ["油嘴安装工作站", "冷冻装配工作站1"],
      "reworkResult": "processing"
    }
  ],
  "qualityProfiles": [
    {
      "productSn": "SN-20260825-0009",
      "partNo": "FV-A01",
      "qualityNo": "QL-20260825-0009",
      "batchNo": "BATCH-02-05",
      "produceDate": "2026-08-25",
      "lineName": "功能阀组件产线",
      "processInspects": [
        {
          "procNo": "功能阀装配工序",
          "equipCode": "ASSET-EQ-0106",
          "operatorNo": "P-003",
          "inspectorNo": "I-002",
          "inspectValue": 10.0,
          "passRate": 100,
          "inspectTime": "2026-08-25T14:29:58+08:00"
        }
      ],
      "finalInspect": {
        "appearance": "合格",
        "sizeDataStatus": "待接入",
        "physicochemStatus": "待接入",
        "ndtStatus": "待接入",
        "functionTestStatus": "待接入"
      },
      "statistics": {
        "passRate": 98.8,
        "reworkRate": 1.2,
        "batchPassRate": 97.0,
        "cpk": 1.33
      }
    }
  ]
}
```

字段约束：

- 所有顶层字段和对象内字段均为必填；六个数组都允许传空数组 `[]`。
- `reworks[].endTime` 在返修未结束时传 `null`。
- `productSn[].result`：`ok` / `ng`。
- `inspectStatus`：`running` / `standby` / `fault` / `offline`。
- `inspectResult`：`ok` / `ng` / `pending`。
- `alarmLevel`：`P1` / `P2` / `P3`；预警、不良的 `status`：`unhandled` / `processing` / `closed`。
- `severity`：`一般` / `严重`；`reworkResult`：`qualified` / `processing` / `failed`。
- `pushTime`、`sampleTime`、`inspectTime`、`occurTime`、`discoverTime`、`startTime`、`endTime` 统一使用带时区的 ISO 8601 字符串。
- `usl`、`lsl`、`mean`、`range`、`std`、`cp`、`cpu`、`cpl`、`cpk`、`inspectValue`、`passRate` 等数值字段不带单位；仅 `measureValue` 和 `specRange` 是带显示单位的字符串。
- 前端收到不符合契约的推送时会拒绝该帧并保留上一帧数据；浏览器未连接 UE 时继续显示明确标记的 Mock 数据。

## 仓储物流页定时快照（UE → Vue）

UE 定时调用：

```javascript
window.ue.interface.updateWarehouseMonitor(data)
```

前端实际注册方式：

```typescript
registerUEInterfaceFunction('updateWarehouseMonitor', updateWarehouseMonitor)
```

UE 每次需要推送的完整 JSON 如下：

```json
{
  "schemaVersion": "1.1",
  "pushTime": "2026-08-25T16:51:21+08:00",
  "shiftName": "当前班次",
  "summary": {
    "fleetUtilization": 18.6,
    "onTimeRate": null,
    "onTimeTaskCount": 0,
    "totalTaskCount": 0
  },
  "agvs": [
    {
      "agvCode": "AGV-01",
      "battery": 86,
      "speed": 1.1,
      "utilization": null,
      "taskStatus": "executing",
      "faultStatus": "none",
      "position": { "x": 18.4, "y": 8.2, "z": 0, "angle": 90 },
      "task": {
        "taskCode": "AGVT-001",
        "startPoint": "清洗间缓存区",
        "endPoint": "壳体总装工作站",
        "taskType": "配送",
        "carrierCode": "C-001",
        "startTime": "2026-08-25T16:40:00+08:00",
        "endTime": null
      }
    }
  ],
  "robots": [
    {
      "robotCode": "RB-01",
      "positionName": "清洗间接驳区",
      "battery": 78,
      "taskStatus": "standby",
      "position": { "x": 5.4, "y": 7.1, "z": 0, "angle": 90 }
    }
  ],
  "dailyInOut": [
    { "warehouseCode": "W-01", "date": "2026-08-25", "inQty": 12, "outQty": 15 }
  ],
  "inOutRecords": [
    {
      "recordCode": "IN-0001",
      "direction": "in",
      "warehouseCode": "W-01",
      "materialCode": "M20260002",
      "materialName": "壳体",
      "quantity": 1,
      "unit": "件",
      "binCode": "LOC-01-01-001",
      "batchNo": "MB-202607-01",
      "occurTime": "2026-08-25T12:00:00+08:00"
    }
  ],
  "shortages": [
    {
      "targetStation": "功能阀装配工作站1",
      "materialCode": "M20260001",
      "materialName": "阀芯",
      "deliverQty": 2,
      "deliverUnit": "件",
      "shortageStatus": "pending",
      "deliverTaskCode": "AGVT-001",
      "deliverStatus": "配送中",
      "responseTime": "2026-08-25T16:45:20+08:00"
    }
  ],
  "bins": [
    {
      "binCode": "LOC-01-01-002",
      "rackCode": "RACK-01-01",
      "occupyStatus": "occupied",
      "materialCode": "M20260003",
      "materialName": "堵头",
      "quantity": 6,
      "unit": "件",
      "batchNo": "MB-202607-02",
      "inTime": "2026-07-29T16:21:00+08:00",
      "expireDate": "2027-02-02"
    }
  ],
  "materialCalls": [
    {
      "callCode": "MCALL-021",
      "deliverTaskCode": "AGVT-001",
      "callTime": "2026-08-25T16:44:30+08:00",
      "callStation": "功能阀装配工作站1",
      "callPerson": "P-008",
      "callType": "紧急缺料",
      "responseTime": "2026-08-25T16:45:20+08:00",
      "responder": "调度员-01",
      "agvCode": "AGV-01",
      "arriveTime": null,
      "finishStatus": "processing",
      "overtimeReason": null
    }
  ],
  "materialTraces": [
    {
      "materialCode": "M20260003",
      "materialType": "raw",
      "batchNo": "MB-202607-02",
      "inboundNodes": [
        {
          "stepNo": 1,
          "nodeName": "原材料入库",
          "locationName": "W-01 收货区",
          "eventTime": "2026-07-29T15:42:00+08:00",
          "recordStatus": "recorded"
        }
      ],
      "workstationNodes": [
        {
          "stepNo": 4,
          "nodeName": "出库配送",
          "locationName": null,
          "eventTime": null,
          "recordStatus": "missing"
        }
      ]
    }
  ]
}
```

字段约束：

- 所有顶层字段必填；`agvs`、`robots`、`dailyInOut`、`inOutRecords`、`shortages`、`bins`、`materialCalls`、`materialTraces` 都允许传空数组 `[]`。
- `agvs[].task.endTime` 在任务未结束时传 `null`。
- `agvs[].utilization` 缺少单车运行时长统计口径时传 `null`，前端显示“—”。
- `summary.onTimeRate` 缺少计划完成时间时必须传 `null`，前端显示“待接入”，不得传伪造准时率。
- `taskStatus`：`executing` / `idle` / `charging` / `fault`；`faultStatus`：`none` / `warning` / `fault`。
- 机器人 `taskStatus`：`standby` / `executing` / `abnormal`。
- `inOutRecords[].direction`：`in` / `out`；`shortageStatus`：`pending` / `responded` / `closed`。
- `bins[].occupyStatus`：`occupied` / `empty`；空料盒的物料、批次、入库时间和有效期字段传 `null`，数量传 `0`。
- `materialCalls[].callType`：`正常补料` / `紧急缺料`；`finishStatus`：`onTime` / `overtime` / `processing`；尚未发生的响应、送达或超时原因传 `null`。
- `materialType`：`raw` / `semi` / `finished` / `wip`；追溯节点 `recordStatus`：`recorded` / `missing`，缺失节点的 `locationName`、`eventTime` 传 `null`。
- 时间统一使用带时区的 ISO 8601 字符串，日期使用 `YYYY-MM-DD`；数值字段不带单位，单位由 `unit` / `deliverUnit` 提供。
- 前端收到结构不符合契约的推送时拒绝该帧并保留上一帧；浏览器未连接 UE 时显示明确标记的 Mock 数据。
- 中部“总览 / 物料·料盒 / AGV任务 / 物料呼叫”按钮本轮只切换 Vue 激活态，尚未约定或发送 JS → UE 事件。

## 仓储料盒详情打开指令（UE → Vue）

料盒在 UE 中渲染。用户点击 UE 场景中的料盒后，UE 调用：

```javascript
window.ue.interface.openWarehouseBinDetail(data)
```

完整 JSON：

```json
{ "binCode": "LOC-01-01-002" }
```

- `binCode` 为必填字符串，必须对应最近一帧 `updateWarehouseMonitor.bins[].binCode`。
- 料盒完整字段仍由 `updateWarehouseMonitor` 定时推送，本指令只负责通知 Vue 打开哪一个料盒的屏幕弹窗。
- 前端找不到对应 `binCode` 时忽略本次指令，不编造料盒数据。

## 仓储 AGV 聚焦（Vue → UE）

点击 AGV 卡片时复用既有事件 `onAgvFocus`，只通知 UE 聚焦对应 AGV，不打开 Vue 二级详情：

```json
{ "agvId": "AGV-01", "status": "executing" }
```

- `agvId`、`status` 均为必填字符串。
- `status`：`executing` / `idle` / `charging` / `fault`。
- UE 收到事件后应根据 `agvId` 聚焦对应 AGV 的三维位置；Vue 不弹出 AGV 二级详情。
- 浏览器未连接 UE 时沿用 `callUE` 的模拟日志降级，不额外打开前端弹窗。

## 仓储缺料工位定位（Vue → UE）

点击单条工位缺料预警时复用既有事件 `onFactoryFocusZone`，Vue 只高亮选中记录，不打开缺料二级弹窗：

```json
{ "zoneId": "功能阀装配工作站1", "zoneName": "功能阀装配工作站1" }
```

- `zoneId`、`zoneName` 均为必填字符串。
- 当前 `MaterialShortage` 只有 `targetStation` 工位名称，缺少工位编码，因此 Vue 暂时将唯一工位名称同时传入 `zoneId` 和 `zoneName`。
- UE 收到事件后应按工位名称映射并聚焦对应工位；后续补充 `targetStationCode` 后，应改为 `zoneId=targetStationCode`、`zoneName=targetStation`。
- “查看全部”仍只打开 Vue 缺料记录二级界面，不触发 UE 定位。


## UE Web Browser 配置

1. 在 UE 蓝图或 C++ 中创建 `UWebBrowserWidget`
2. 加载前端地址：`http://localhost:5173/`（开发）或嵌入打包后的 HTML
3. 启用 JavaScript 通信：
   - 勾选 "Enable JavaScript"
   - 绑定 `ue5` 函数到 UFUNCTION（参考上面的 C++ 示例）

## 本地调试

UE 端未注入时，前端会自动降级为控制台输出模式，便于独立开发调试。所有事件都会在浏览器控制台打印：

```
[UE-Bridge] UE 未连接，模拟事件: onWeatherChange {weather: 'rainy', ...}
```

如需强制启用 mock 模式（即使 UE 已连接），可在 `ue-bridge.ts` 中修改降级逻辑。
