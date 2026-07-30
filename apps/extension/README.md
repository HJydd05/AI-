# AI Translation Assistant — Browser Extension

> Plasmo (React, MV3) — 划词翻译浮层 + 侧边栏双语对照

## 快速开始

### 1. 安装依赖

在项目根目录执行：

```bash
pnpm install
```

### 2. 启动开发

```bash
cd apps/extension
pnpm dev
```

Plasmo 会自动打开 Chrome 并加载插件。如果没有自动打开，手动在 `chrome://extensions` 加载 `.plasmo/build/chrome-mv3-dev` 目录。

### 3. 使用

- **划词翻译**：在任意网页选中文本，自动弹出翻译浮层
- **侧边栏**：点击插件图标打开侧边栏，手动输入文本翻译
- **弹窗**：点击工具栏图标，查看后端连接状态和配置

### 4. 构建

```bash
pnpm build      # 构建生产版本
pnpm package    # 打包 .zip 用于 Chrome Web Store 提交
```

## 架构

```
apps/extension/
├── background/
│   └── index.ts              # Service Worker — 消息路由 + API 调用
├── contents/
│   └── selection-translate.tsx  # 内容脚本 — 划词浮层
├── sidebar/
│   └── index.tsx             # 侧边栏 — 双语对照翻译
├── popup.tsx                 # 工具栏弹窗 — 状态 + 设置
├── lib/
│   ├── messaging.ts          # 消息类型定义 (Content ↔ Background ↔ Sidebar)
│   └── api.ts                # 后端 API 客户端
├── style.css                 # 全局样式 (Tailwind)
├── tailwind.config.ts        # Tailwind 配置
├── postcss.config.mjs        # PostCSS 配置
└── tsconfig.json             # TypeScript 配置
```

### MV3 消息流

```
Content Script (划词浮层)
    ↓ chrome.runtime.sendMessage
Background (Service Worker)
    ↓ fetch (非流式)
FastAPI Backend (/api/translate)
    ↓ response
Background → Content Script (翻译结果)
```

> 注意：MV3 Service Worker 不支持 SSE 流式连接，因此插件使用非流式翻译接口。
> Web 端使用 SSE 流式接口获得逐 token 输出体验。

### 内容脚本

`contents/selection-translate.tsx` 使用 Plasmo 的 Content Script UI 模式：
- 监听 `mouseup` 事件检测文本选区
- 在选区下方渲染浮动翻译浮层
- 通过 `chrome.runtime.sendMessage` 调用 Background 翻译
- 按 `Escape` 或点击外部关闭浮层

### 侧边栏

`sidebar/index.tsx` 使用 Chrome Side Panel API（Chrome 114+）：
- 手动输入文本进行翻译
- 原文/译文上下分栏对照
- 通过 Background 调用后端 API
