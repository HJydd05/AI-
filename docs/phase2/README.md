# Phase 2 — 三轨并行开发指南

## 当前进度

| 阶段 | 状态 | 说明 |
| --- | --- | --- |
| Phase 0 — 地基 | ✅ 完成 | Monorepo + 三端骨架 + Supabase + 共享类型 |
| Phase 1 — 垂直切片 | ✅ 完成 | SSE 翻译接口 + Web 翻译页 + Qwen 全链路验证 |
| Phase 2 — 三轨并行 | ⬜ 进行中 | 见下方三轨说明 |

## 三轨划分

| Track | 范围 | 工作目录 | 任务说明书 |
| --- | --- | --- | --- |
| A — 浏览器插件 | 划词浮层 + 侧边栏分栏 | `apps/extension/` | `docs/phase2/track-a-extension.md` |
| B — Web 端 | 用户系统 + 文档翻译页 | `apps/web/` + `packages/compare-view/` | `docs/phase2/track-b-web.md` |
| C — 后端 | 文档解析 + 异步任务 + 术语库 | `apps/api/` + `supabase/` | `docs/phase2/track-c-api.md` |

三轨工作在不同的 `apps/` 子目录中，互不干扰。共享类型在 `packages/shared-types/`。

## 在 WorkBuddy 中如何并行

### 方案：开 3 个独立任务

每个任务对应一个 Track，使用对应的任务说明书作为 prompt。**关键：每个任务开始时，让它先读任务说明书文件**。

#### 任务 1：Track A — 浏览器插件

```
请阅读 docs/phase2/track-a-extension.md，这是你的任务说明书。
项目根目录: H:\Work\2_Personal-Project\AI英文翻译项目\AI-Translation
后端已在 localhost:8000 运行。
请按照说明书要求开发，完成后提交代码。
```

#### 任务 2：Track B — Web 用户系统

```
请阅读 docs/phase2/track-b-web.md，这是你的任务说明书。
项目根目录: H:\Work\2_Personal-Project\AI英文翻译项目\AI-Translation
后端已在 localhost:8000 运行。
请按照说明书要求开发，完成后提交代码。
```

#### 任务 3：Track C — 后端文档解析

```
请阅读 docs/phase2/track-c-api.md，这是你的任务说明书。
项目根目录: H:\Work\2_Personal-Project\AI英文翻译项目\AI-Translation
后端已在 localhost:8000 运行。
请按照说明书要求开发，完成后提交代码。
```

### 注意事项

1. **Git 冲突**: 三轨工作在不同目录，冲突概率低。共享类型 (`packages/shared-types/`) 如需修改，各自提交即可。

2. **端口占用**: 
   - 后端 (8000) 由 Track C 负责重启
   - 前端 (3000) 由 Track B 负责启动
   - 插件构建由 Track A 负责

3. **依赖关系**:
   - Track B 的文档翻译页依赖 Track C 的 API（可先用 mock）
   - Track A 独立，不依赖 B/C
   - Track C 独立，不依赖 A/B

4. **提交规范**: 每个 Track 的 commit message 带前缀
   - `feat: Track A - xxx`
   - `feat: Track B - xxx`
   - `feat: Track C - xxx`

## 前置条件检查

在开始 Phase 2 之前，确认以下条件已满足：

- [x] `pnpm install` 成功
- [x] 后端运行在 localhost:8000，`/ready` 返回 `model_ok: true`
- [x] 前端运行在 localhost:3000，翻译页可用
- [x] Qwen API Key 已配置
- [ ] Supabase URL 和 Service Role Key（Track B/C 需要）
- [ ] Supabase Auth 已启用邮箱+密码登录（Track B 需要）

### 获取 Supabase 配置

1. 登录 https://supabase.com → 你的项目
2. Settings → API:
   - `Project URL` → 填入 `apps/api/.env` 的 `SUPABASE_URL`
   - `service_role` secret → 填入 `apps/api/.env` 的 `SUPABASE_SERVICE_ROLE_KEY`
   - `anon` public → 填入 `apps/web/.env.local` 的 `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. Authentication → Providers → Email: 确认已启用
