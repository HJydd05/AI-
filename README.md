# AI Translation — 翻译助手（Monorepo）

> 浏览器插件 + 官网 Web 工具，提供"划词即译"与"整页双语对照"的英文阅读翻译能力。
>
> 本仓库按 `Monorepo` 编排：`apps/extension` · `apps/web` · `apps/api` · `packages/*` · `supabase/` · `docs/`。

---

## 当前状态

| 项目 | 状态 |
| --- | --- |
| PRD（v1.3 定稿） | ✅ 已评审 |
| 研发评审材料 MVP-P0 | ✅ 已产出 |
| 技术选型 | ✅ 已确认（Plasmo · Next.js · FastAPI · Supabase · DeepSeek） |
| 仓库初始化 | ✅ 已 `git clone`（仅含 README 与一份初始提交） |
| **脚手架（Phase 0）** | ⏳ **下一步开工** |

详细任务拆解见 [研发评审材料 MVP-P0 §2 WBS](../doc/研发评审材料-MVP-P0.md)。

---

## 三阶段开发路线

```
Phase 0 · 地基（1-2 天）
  └─ Monorepo 脚手架 + 三端骨架 + DeepSeek 适配器 + Supabase Schema

Phase 1 · 垂直切片（3-4 天）  →  验收：Web → API → DeepSeek 全链路打通
  └─ /api/translate (SSE) + 官网文本翻译页 + 基础限流

Phase 2 · 三轨并行（7-10 天）
  ├─ Track A · 插件：划词浮层 + 侧边栏分栏 + 打包
  ├─ Track B · 官网：用户系统 + 个人中心 + 文档翻译页
  └─ Track C · API：PyMuPDF/docx 解析 + 异步任务 + 术语库 CRUD
```

> 单人 3-4 个月交付 MVP-P0 全部闭环；Phase 2 三轨可串行实施避免精力分散。

---

## 目录约定（待 Phase 0 创建）

```
AI-Translation/
├── apps/
│   ├── extension/        # Plasmo + React + MV3 浏览器插件
│   ├── web/              # Next.js + Tailwind 官网 Web 工具
│   └── api/              # Python FastAPI（文档解析 + 异步任务）
├── packages/
│   ├── shared-types/     # 前后端共享 TS 类型
│   ├── compare-view/     # 左右分栏对照组件
│   └── ui/               # 通用 UI 原子
├── supabase/             # migrations + RLS 策略
└── docs/                 # 接口文档、设计稿链接、复盘材料
```

---

## 本地启动（Phase 0 完成后可用）

```bash
# 安装 workspace 依赖
pnpm install

# 启动官网（端口 3000）
pnpm --filter web dev

# 启动 FastAPI 后端（端口 8000）
pnpm --filter api dev

# 启动 Plasmo 插件开发模式（自动加载到 Chrome）
pnpm --filter extension dev
```

---

## 关键文档

| 文档 | 位置 |
| --- | --- |
| 产品需求文档（v1.3 定稿） | [`doc/产品需求文档（MVP）优化版.md`](../doc/产品需求文档（MVP）优化版.md) |
| 研发评审材料 MVP-P0 | [`doc/研发评审材料-MVP-P0.md`](../doc/研发评审材料-MVP-P0.md) |
| 系统架构图 | [`doc/picture/系统架构：各组件如何串联.png`](../doc/picture/系统架构：各组件如何串联.png) |
| 开发流程图 | [`doc/picture/开发流程：四阶段推进策略.png`](../doc/picture/开发流程：四阶段推进策略.png) |

---

## MVP-P0 验收口径

- 划词翻译：选中 300ms 内出译文（英↔中 自动判断），空选中不触发，失败可重试
- 整页双语：正文提取准确率（抽样）≥ 90%，三态切换（原文/双语/译文）正常
- 文本翻译：≤ 10000 字符，中英互译，流式输出，P95 < 2s
- 限流：免登录按临时 Key + IP，超额自动阻断
- 安全：HTTPS 全链路；前端不暴露模型 Key（经后端转发）