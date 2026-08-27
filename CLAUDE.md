# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

数字孪生驾驶舱/综合监控/数据总览前端大屏项目。基于 Vue 3 + TypeScript + Vite 构建的 16:9 适配大屏 UI，主题为工业数字孪生可视化。UI 面板采用半透明科技风格，背景为深色 (`#050a15`)，中间区域保留透明以便叠加 3D 数字孪生场景。

## 常用命令

所有命令在 `digital-twin-dashboard/` 目录下执行：

- **启动开发服务器**：`npm run dev`（默认 http://localhost:5173，端口占用时自动切换）
- **生产构建**：`npm run build`（包含 `vue-tsc -b` 类型检查 + `vite build`）
- **预览构建产物**：`npm run preview`

## 技术栈

- **Vue 3.5** + `<script setup>` SFC
- **TypeScript ~6.0**（严格类型检查）
- **Vite 8.1** 构建工具
- **ECharts 6** + **vue-echarts 8** 图表库
- **路径别名**：`@` → `src/`

## 架构

```
digital-twin-dashboard/
├── index.html               # 入口 HTML
├── vite.config.ts           # Vite 配置（含 @ 别名）
├── package.json             # 依赖与脚本
└── src/
    ├── main.ts              # 应用挂载入口
    ├── style.css            # 全局样式 + CSS 变量 + 16:9 适配 + 科技角标
    ├── App.vue              # 顶层布局：Header + KPI + 三列主区 + BottomNav
    └── components/
        ├── Header.vue         # 顶部导航（时间、标题、按钮、用户）
        ├── KPICard.vue        # KPI 指标卡片（5 个核心指标）
        ├── ProductionPanel.vue # 左上：生产进度图表 + 瓶颈工位表
        ├── AGVPanel.vue       # 左下：AGV 状态卡片网格 + 统计栏
        ├── FactoryView.vue    # 中央：3D 工厂视图叠加区（空白透明）
        ├── AlarmPanel.vue     # 右侧综合：异常概览/报警列表/设备状态/质量预警/库存
        └── BottomNav.vue      # 底部 6 个功能导航项（S/Q/C/D/P/E）
```

## 关键设计约定

1. **16:9 适配**：`src/style.css` 中通过 `aspect-ratio: 16 / 9` 强制等比，超宽/超高通过 `@media` 居中显示。
2. **叠加显示**：body 背景为 `#050a15` 深色；`.panel` 默认 `background: rgba(8, 20, 40, 0.25)` + `backdrop-filter: blur(4px)`，中央 FactoryView 完全透明用于叠加外部 3D 场景。
3. **科技感装饰**：所有 `.panel` 元素自带左上和右下两个 12×12px 的蓝色 L 型角标（`::before` / `::after`）。
4. **CSS 变量**（在 `style.css` 顶部）：`--primary-blue`、`--panel-bg`、`--panel-border`、四个强调色（green/red/yellow/orange）等。
5. **ECharts 使用方式**：在 `AlarmPanel.vue` 内 `use()` 注册所需的 `CanvasRenderer` + 图表类型 + 组件，然后通过 `v-chart :option="..." autoresize` 绑定。ECharts 配置中 tooltip 背景使用 `rgba(10, 30, 60, 0.9)` 与面板协调。

## 布局结构（App.vue）

```
┌─────────────────────────────────────────────┐
│              Header                         │
├─────────────────────────────────────────────┤
│     5 × KPICard (订单/设备/质量/库存/配送)  │
├──────────┬──────────────────┬───────────────┤
│Production│   FactoryView    │  AlarmPanel   │
│  Panel   │  (空白透明叠加)  │  (综合报警)   │
│  AGV     │                  │               │
│  Panel   │                  │               │
├──────────┴──────────────────┴───────────────┤
│         BottomNav (S/Q/C/D/P/E)             │
└─────────────────────────────────────────────┘
```

左侧列宽 ~27%（最大 360px），右侧列宽 ~29%（最大 380px），中间自适应。

## 注意事项

- 修改 `style.css` 中 `.panel` 相关样式会同时影响所有 7 个组件。
- `FactoryView.vue` 已精简为纯空白容器，不要重新添加 3D 元素，业务场景由外部叠加提供。
- `AlarmPanel.vue` 是最大的复合面板，包含 5 个子区块（异常概览 / 报警列表 / 设备状态 / 质量预警 / 库存概览），修改前先理清子结构。
- 截图参考文件 `图片1.png` 位于上级目录，是 UI 设计的视觉参照。

## UE 与 Vue 通信固定写法

- `digital-twin-dashboard/src/utils/ue-bridge.ts` 是智能驾驶舱和所有后续页面共用的通信基础设施。开发新页面时必须原样复用，默认不得修改，也不得新增另一套 bridge、裸 `window.ue5(...)` 调用或页面专用连接层。
- UE → Vue：页面只负责实现自己的 JSON 解析、校验和状态更新函数，然后直接复用现有注册函数：

```ts
import { registerUEInterfaceFunction } from './utils/ue-bridge'

// UE 定时推送当前页面完整数据快照。
const updateCurrentPage = (data: unknown) => {
  // 按接口文档解析、校验并更新页面状态。
}

registerUEInterfaceFunction('已由接口文档或用户确认的函数名', updateCurrentPage)
```

- Vue → UE：页面只通过现有 `callUE` 和 `UE_EVENTS` 发送操作：

```ts
import { callUE, UE_EVENTS } from './utils/ue-bridge'

callUE(UE_EVENTS.已有事件, payload)
```

- 页面数据不同，只新增页面自己的处理函数和 TypeScript 类型；`src/types/` 只描述 JSON 结构，不负责连接、取数或定时推送，不得为页面数据差异修改 `registerUEInterfaceFunction`。
- `registerUEInterfaceFunction` 保持当前全局注册语义，不得为了单页卸载清理改变它的返回类型或内部包装；需要调整全局回调生命周期时必须先获得用户明确批准。
- 新增 UE → Vue 回调名时，直接在页面注册并同步补充 `digital-twin-dashboard/UE_INTEGRATION.md`，不要为了保存回调名修改 `ue-bridge.ts`。
- 只有现有桥接确实无法满足并且用户明确批准时才能修改 `ue-bridge.ts`；修改前说明影响范围，修改后全仓验证。未经批准时，该文件的 Git 差异必须为空。
- 每个 UE 接口实现正上方必须写完整 JSON 示例、方向、函数/事件名、必填/可选字段、类型、枚举、时间格式和单位，并与 `UE_INTEGRATION.md`、`docs/前端数据接口设计.md` 保持一致。
- UE 未连接时必须保留浏览器 Mock/待接入降级状态；真实 UE 未联调时不得写成“实时数据已完成”。
