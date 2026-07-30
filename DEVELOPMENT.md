# 开发流程 — MVP-P0

> 单人 3-4 个月节奏。每阶段有可演示产物，串行推进避免范围蔓延。

## 三阶段节奏

```
Phase 0 · 地基（1-2 天）          ✅ 进行中
  └─ Monorepo + 三端骨架 + DeepSeek 适配器 + Supabase Schema

Phase 1 · 垂直切片（3-4 天）
  └─ /api/translate (SSE) + 官网文本翻译页 + 基础限流
  └─ 验收：浏览器访问 localhost:3000 → 输入英文 → 看到流式译文

Phase 2 · 三轨并行（7-10 天）
  ├─ Track A · 插件：划词浮层 + 侧边栏分栏 + 打包
  ├─ Track B · 官网：用户系统 + 个人中心 + 文档翻译页
  └─ Track C · API：PyMuPDF/docx 解析 + 异步任务 + 术语库 CRUD
```

## 每天开工前（5 分钟）

1. 拉最新代码：`git pull --rebase`
2. 看任务面板：`ai-translation` 项目任务列表
3. 拿一个未阻塞的任务，标 `in_progress`
4. 完成即标 `completed`，新增待办开新任务

## 本地启动

```bash
# 1. 装依赖（首次或新增包后）
pnpm install

# 2. 复制环境变量模板并填写真实值
cp .env.example .env

# 3. 启动三端（并行）
pnpm dev
# ├─ apps/web → http://localhost:3000
# ├─ apps/api → http://localhost:8000
# └─ apps/extension → Plasmo 开发模式（需手动加载到 Chrome）
```

## 提交规范

- 一个 commit 对应一个逻辑变更
- 标题不超过 50 字符：`feat(web): 实现文本翻译页骨架`
- 正文说明背景与验证方式
- 涉及 API 契约变更：`feat(api)!: 调整 /api/translate 响应字段`，并在 commit body 链接本目录 `docs/api/contract.md` 的更新

## 代码规范

- TypeScript：`strict: true`，禁止 `any` 滥用（review 时重点看）
- 错误处理：禁止 `catch {}`，必须上抛或转 typed error
- 配置：所有 secret / URL 走 `.env`，禁止硬编码
- 日志：禁止 `console.log`（生产代码）；使用 structured JSON logger
- 注释：解释"为什么"，不解释"是什么"

## 评审节奏

- Phase 0 结束：脚手架能跑通三端 `pnpm dev`，冒烟 `GET /health` 返回 200
- Phase 1 结束：截图 + 录屏证明 Web → API → DeepSeek 链路
- Phase 2 结束：分轨道提 PR，集成后回归测试