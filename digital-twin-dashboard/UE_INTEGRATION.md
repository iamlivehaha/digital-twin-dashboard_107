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
| `onDeviceHighlight` | `{deviceId, highlight: bool}` | 高亮设备 |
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

UE 端可以通过 `ExecuteJavascript` 主动调用前端：

```cpp
// 派发自定义事件
FString JsCode = FString::Printf(
    TEXT("window.dispatchEvent(new CustomEvent('ue:%s', {detail: {data: %s}}));"),
    *EventName, *JsonData
);
WebBrowserWidget->ExecuteJavascript(JsCode);
```

前端监听方式：
```typescript
import { onUEEvent } from '@/utils/ue-bridge'

// 监听 UE 端推送的事件
const unbind = onUEEvent('onDeviceStatusUpdate', (data) => {
  console.log('UE 推送的设备状态:', data)
})

// 组件卸载时解绑
onUnmounted(() => unbind())
```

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
