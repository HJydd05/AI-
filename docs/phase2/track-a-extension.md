# Phase 2 — Track A：浏览器插件划词浮层 + 侧边栏分栏

## 项目概述

AI 英文资料翻译助手 — 帮助用户在浏览英文网页时实时翻译。Chrome 插件是核心交互入口，用户选中英文文本即弹出翻译浮层，侧边栏提供整页双语对照。

## 技术栈

- **插件框架**: Plasmo MV3 (React + TypeScript)
- **样式**: Tailwind CSS
- **消息通信**: @plasmohq/messaging (typed)
- **存储**: @plasmohq/storage
- **正文提取**: @mozilla/readability (已声明依赖)
- **后端 API**: http://localhost:8000 (FastAPI，已运行)

## 已有代码

```
apps/extension/
├── package.json          # Plasmo 0.90.5, React 18, Tailwind
├── tsconfig.json
├── tailwind.config.ts    # 品牌色 + 动画
├── style.css             # Tailwind 入口
├── background/
│   └── index.ts          # Service Worker: 消息路由 + API 调用
├── contents/
│   └── selection-translate.tsx  # 划词浮层（骨架，需完善）
├── sidebar/
│   └── index.tsx         # 侧边栏双语对照（骨架，需完善）
├── popup.tsx             # 弹窗: 后端健康状态 + API URL 配置
└── lib/
    ├── messaging.ts      # 类型安全消息定义
    └── api.ts            # API 客户端（非流式翻译 + 健康检查）
```

### 关键接口

后端翻译 API（已验证通过）：
```
POST http://localhost:8000/api/translate
Content-Type: application/json

{"text": "Hello", "source_lang": "en", "target_lang": "zh"}

Response (SSE):
event: delta
data: {"text": "你好"}

event: done
data: {"translated_text": "你好", "detected_lang": "en", "request_id": "xxx"}
```

**注意**: MV3 Service Worker 不能维持 SSE 长连接。当前 `lib/api.ts` 使用非流式请求（等待完整翻译后返回）。浮层翻译用非流式即可，侧边栏分栏翻译可以逐段调用。

### 消息协议（lib/messaging.ts）

```typescript
// 已定义的消息类型
TranslateRequest  → { text, sourceLang, targetLang }
TranslateResponse → { translatedText, error? }
HealthRequest     → {}
HealthResponse    → { status, provider }
```

## 开发内容

### 1. 划词浮层（P0，优先实现）

**文件**: `contents/selection-translate.tsx`

**功能要求**:
- 用户选中英文文本后 300ms 触发浮层
- 浮层显示原文（上）+ 译文（下），深色半透明背景
- 支持 Esc 键或点击空白处关闭
- 屏幕边缘自动避让（不超出视口）
- 翻译中显示 loading 动画
- 翻译失败显示错误 + 重试按钮
- 浮层最大宽度 400px，文本超出可滚动
- 点击译文可复制

**交互细节**:
- 选中文本 > 1 字符且 < 500 字符才触发
- 浮层定位在选区下方 8px 处，空间不足时显示在上方
- 浮层出现/消失有淡入淡出动画 (150ms)
- 不干扰页面原有选区和右键菜单

**技术要点**:
- Plasmo content script 配置: `matches: ["<all_urls>"]`, `type: "overlay"`
- 通过 `window.getSelection()` 获取选中文本
- 通过 `@plasmohq/messaging` 发送给 background 调用翻译 API
- 用 Tailwind 的 `fixed` 定位 + z-index: 2147483647

### 2. 侧边栏双语对照（P1，时间允许时实现）

**文件**: `sidebar/index.tsx` + 可能新增 `contents/extract-content.ts`

**功能要求**:
- 点击插件图标或快捷键打开侧边栏
- 使用 @mozilla/readability 提取页面正文
- 将正文分段（按段落 `<p>` 分割）
- 左栏显示原文段落，右栏显示译文
- 翻译逐段进行，完成一段显示一段
- 滚动同步：左侧滚动时右侧跟随
- 顶部显示翻译进度（已完成 X/Y 段）

**技术要点**:
- Plasmo sidebar 使用 `sidebar/index.tsx` 约定
- Readability 在 content script 中运行，提取后通过消息传给 sidebar
- 逐段调用翻译 API（非流式），避免并发过多
- 段落映射用 index 关联原文和译文

## 验收标准

1. ✅ 在任意网页选中英文文本，300ms 内出现翻译浮层
2. ✅ 浮层显示原文 + 译文，Esc 可关闭
3. ✅ 翻译准确（通过后端 Qwen API）
4. ✅ 浮层不超出视口，边缘自动避让
5. ✅ 翻译失败有错误提示和重试
6. ✅ `pnpm --filter @ai-translation/extension dev` 能正常构建
7. ✅ 在 Chrome 加载 `apps/extension/build/chrome-mv3-dev` 测试

## 开发启动命令

```powershell
cd H:\Work\2_Personal-Project\AI英文翻译项目\AI-Translation
pnpm --filter @ai-translation/extension dev
# 然后在 Chrome → chrome://extensions → 开发者模式 → 加载已解压的扩展
# 选择 apps/extension/build/chrome-mv3-dev 目录
```

## 注意事项

- 后端已在 `localhost:8000` 运行，API 地址在 `lib/api.ts` 中配置
- 不要修改 `apps/api/` 或 `apps/web/` 中的文件（其他 Track 负责）
- 如需新增共享类型，加到 `packages/shared-types/src/` 并提交
- 提交规范: `feat: Track A - xxx` / `fix: Track A - xxx`
