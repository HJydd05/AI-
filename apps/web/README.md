# apps/web — 官网 Web 工具骨架占位

> Phase 0.2 待开工：跑 `pnpm create next-app . --typescript --tailwind --app --no-src-dir --eslint` 初始化，
> 或将上方 package.json 视为最终依赖列表直接 `pnpm install`。

MVP 必含页面：

- `/` 文本翻译（核心，Phase 1）
- `/login` `/register` 用户系统（Phase 2 Track B）
- `/me` 个人中心 + 术语库 + 历史（Phase 2 Track B）
- `/docs/:task_id` 文档翻译对照页（Phase 2 Track B）

API Routes（Next.js App Router）：

- `POST /api/translate` 文本翻译（SSE 流式）— Phase 1
- `GET /api/me` 用户信息 + 额度 — Phase 2
- `POST /api/glossary` 术语库 CRUD — Phase 2