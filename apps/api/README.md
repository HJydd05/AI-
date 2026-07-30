# apps/api — FastAPI 后端骨架占位

> Phase 0.4 待开工：创建 `app/` 目录与 `main.py` / `config.py` / `adapters/` / `routes/` / `tasks/` 子目录，
> 使用 `python -m venv .venv` 隔离依赖。

目录约定：

```
apps/api/
├── app/
│   ├── main.py             # FastAPI 入口；中间件顺序
│   ├── config.py           # pydantic-settings 配置（从 .env 读取）
│   ├── errors.py           # typed error hierarchy（AppError / NotFoundError / ValidationError / ...）
│   ├── middleware.py       # RequestID / Logging / CORS / RateLimit
│   ├── adapters/
│   │   ├── base.py         # TranslateAdapter 抽象接口
│   │   ├── deepseek.py     # DeepSeek 适配器（流式 chat/completions + 重试）
│   │   └── openai_compat.py# OpenAI 兼容适配器（备用）
│   ├── routes/
│   │   ├── health.py       # GET /health, GET /ready
│   │   ├── documents.py    # POST /api/documents, GET /api/documents/:id
│   │   └── glossary.py     # 术语库 CRUD（Phase 2）
│   ├── tasks/
│   │   └── document_translate.py  # 异步文档翻译任务
│   ├── parsers/
│   │   ├── pdf.py          # PyMuPDF
│   │   ├── docx.py         # python-docx
│   │   └── txt.py
│   └── db/
│       └── supabase.py     # 服务端 Supabase client（service role key）
├── tests/
└── requirements.txt        # 由 pip freeze 生成；本地用 pyproject + uv 更佳
```

中间件顺序（严格按以下排列）：

```
Request → RequestID → Logging → CORS → RateLimit → BodyParse → Auth(可选) → Validation → Handler → ErrorHandler → Response
```

错误响应统一格式（与 shared-types 的 ApiError 对齐）：

```json
{ "code": "RATE_LIMITED", "message": "...", "request_id": "..." }
```