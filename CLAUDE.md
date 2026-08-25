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
