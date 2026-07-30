# Phase 2 — Track B：Web 用户系统 + 文档翻译页

## 项目概述

AI 英文资料翻译助手 — Web 端提供文本翻译（已完成）、用户系统（注册/登录/个人中心）和文档翻译功能。用户登录后享受 10 万字符/月翻译额度、术语库管理和翻译历史。

## 技术栈

- **前端**: Next.js 14 App Router + Tailwind CSS
- **认证**: Supabase Auth（邮箱+密码，JWT）
- **数据库**: Supabase Postgres（已建好，4 张表 + RLS）
- **后端 API**: http://localhost:8000 (FastAPI，已运行)
- **共享类型**: packages/shared-types

## 已有代码

```
apps/web/
├── package.json          # Next.js 14, @supabase/ssr, @supabase/supabase-js
├── tsconfig.json         # @/* → ./*
├── next.config.mjs       # rewrite proxy to localhost:8000
├── tailwind.config.ts
├── app/
│   ├── layout.tsx        # 根布局 + ThemeProvider
│   ├── globals.css       # 品牌色 + 字体 + 动画
│   ├── page.tsx          # 首页（Landing）
│   └── translate/
│       └── page.tsx      # 翻译页（已完成，SSE 流式翻译）
├── components/
│   ├── navbar.tsx        # 导航栏（含主题切换）
│   ├── theme-provider.tsx
│   ├── theme-toggle.tsx
│   └── translate-client.tsx  # 翻译组件（双栏 + 方向切换 + SSE）
└── lib/
    ├── api-client.ts     # API 客户端（SSE 流式 + 普通请求）
    └── hooks/
        └── use-translate.ts  # 翻译 Hook（流式状态管理）

packages/compare-view/
└── src/CompareView.tsx   # 双栏对比组件（占位，需实现）

packages/shared-types/src/
├── translate.ts          # TranslateRequest, TranslateStreamEvent
├── document.ts           # DocumentUploadRequest, DocumentTaskResponse
└── user.ts               # User, Glossary, TranslationHistoryItem, AuthResponse
```

### Supabase 数据库（已建好）

```sql
-- supabase/migrations/20260730120000_init_user_table.sql
-- 4 张表:
user_profile          -- 用户额度 (monthly_quota=100000, used_quota, quota_reset_date)
translation_history   -- 翻译历史 (user_id, source_text, translated_text, type)
glossary              -- 术语库 (user_id, source_term, target_term)
document_task         -- 文档翻译任务 (user_id, file_name, status, progress)
-- 全部启用 RLS (Row Level Security)，用户只能访问自己的数据
```

### 后端 API（已运行）

```
GET  /health                           → 健康检查
GET  /ready                            → 就绪检查 (model_ok: true)
POST /api/translate                    → SSE 流式翻译 (已验证)
POST /api/documents                    → 文档上传 (stub，Track C 实现)
GET  /api/documents/:id                → 任务轮询 (stub，Track C 实现)
GET  /api/documents/:id/export         → 导出翻译 (stub，Track C 实现)
```

**注意**: 文档翻译 API 的完整实现由 Track C 负责。Track B 前端可以先写 UI 和轮询逻辑，用 mock 数据调试，待 Track C 完成后对接。

## 开发内容

### 1. 用户认证系统

**新增文件**:
- `app/auth/login/page.tsx` — 登录页
- `app/auth/register/page.tsx` — 注册页
- `app/auth/callback/route.ts` — OAuth 回调（如需要）
- `lib/supabase/client.ts` — 浏览器端 Supabase 客户端
- `lib/supabase/server.ts` — 服务端 Supabase 客户端 (SSR)
- `lib/hooks/use-user.ts` — 用户状态 Hook
- `components/auth-guard.tsx` — 路由保护组件

**功能要求**:
- 邮箱 + 密码注册/登录（Supabase Auth）
- 登录后 JWT 存 httpOnly cookie（@supabase/ssr 处理）
- 未登录用户可使用翻译页（免登录 + 轻限流）
- 登录后导航栏显示用户邮箱 + 退出按钮
- 注册成功后自动创建 user_profile 记录（通过数据库触发器，已配置）
- 登录/注册页有主题切换、表单校验、错误提示

**Supabase 配置**:
- 项目 URL 和 anon key 需要填入 `.env`（用户已建好 Supabase 项目）
- 在 `apps/web/.env.local` 中配置:
  ```
  NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
  NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJxxx
  ```

### 2. 个人中心

**新增文件**:
- `app/dashboard/page.tsx` — 个人中心主页
- `app/dashboard/history/page.tsx` — 翻译历史
- `app/dashboard/glossary/page.tsx` — 术语库管理
- `components/quota-card.tsx` — 额度展示卡片
- `components/history-list.tsx` — 历史记录列表
- `components/glossary-manager.tsx` — 术语库 CRUD 组件

**功能要求**:
- 额度卡片：显示本月已用 X / 100,000 字符，进度条
- 翻译历史：最近 50 条，按时间倒序，支持点击查看详情
- 术语库：CRUD 操作（增/删/改/查），表格展示
- 所有页面需要登录（auth-guard 保护）
- 响应式设计，移动端可用

### 3. 文档翻译页

**新增文件**:
- `app/document/page.tsx` — 文档翻译入口
- `components/document-upload.tsx` — 文件上传组件
- `components/document-progress.tsx` — 翻译进度组件
- `components/document-result.tsx` — 结果展示（使用 CompareView）

**功能要求**:
- 支持上传 PDF / Word / TXT 文件（≤10MB）
- 上传后显示任务状态轮询（pending → processing → completed）
- 翻译完成后显示双栏对照（原文/译文）
- 支持导出翻译结果（TXT / MD 格式）
- 文件拖拽上传区域，有上传进度条
- 翻译进度显示（X/Y 段已完成）

**CompareView 组件** (`packages/compare-view/src/CompareView.tsx`):
- 当前是占位，需要实现完整组件
- Props: `segments: { original: string; translated: string }[]`, `mode: "side-by-side" | "inline"`
- 侧边栏分栏模式：左右双栏，滚动同步
- 内联模式：原文段落下方紧接译文
- 支持段落高亮、复制

## 验收标准

1. ✅ 注册/登录流程完整，登录状态持久化
2. ✅ 个人中心显示额度、历史、术语库
3. ✅ 术语库 CRUD 功能正常
4. ✅ 文档翻译页上传 + 轮询 + 结果展示（可 mock API）
5. ✅ CompareView 组件实现双栏对照
6. ✅ 所有页面有主题切换、响应式
7. ✅ `pnpm --filter @ai-translation/web dev` 正常运行
8. ✅ 未登录用户仍可使用文本翻译页

## 开发启动命令

```powershell
cd H:\Work\2_Personal-Project\AI英文翻译项目\AI-Translation
pnpm --filter @ai-translation/web dev
# 访问 http://localhost:3000
```

## 注意事项

- 后端已在 `localhost:8000` 运行
- 文档翻译 API 由 Track C 实现，前端可先用 mock 数据
- Supabase 项目已建好，需要获取 URL 和 anon key 填入 `.env.local`
- 不要修改 `apps/api/` 或 `apps/extension/` 中的文件
- 如需新增共享类型，加到 `packages/shared-types/src/` 并提交
- 提交规范: `feat: Track B - xxx` / `fix: Track B - xxx`
