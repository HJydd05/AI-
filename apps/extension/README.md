# apps/extension — 浏览器插件骨架占位

> Phase 0.3 待开工：手动创建 `popup.tsx` / `content.ts` / `background.ts` / `sidepanel.tsx`，或运行 `pnpm dlx plasmo init` 后核对 manifest。

核心组件（按评审材料 §2 P0-插件任务）：

- **划词浮层**（content script）：选词 300ms 触发，原文/译文上下排布，Esc 关闭，边缘避让，错误可重试
- **侧边栏分栏对照**（side panel）：Readability.js 提取 + 段落映射 + 滚动同步 + 三态切换
- **后台服务**（MV3 service worker）：网络请求、消息分发

权限最小化（manifest.json）：

- `activeTab` 当前页交互（划词）
- `scripting` 注入 content script
- `sidePanel` 侧边栏
- `storage` 临时 Key 与最近历史
- ⚠️ 不申请 `<all_urls>`；按需 host_permissions

数据安全声明（Web Store 上架需）：

- 文本经后端转发至公有模型 API（DeepSeek）
- 明确提示：测试期勿传机密文档