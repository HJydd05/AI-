# Phase 2 — Track C：后端文档解析 + 异步任务 + 术语库 CRUD

## 项目概述

AI 英文资料翻译助手 — 后端需要实现文档翻译的完整链路：文件上传 → 文档解析 → 分段翻译 → 结果存储 → 轮询导出。同时实现术语库 CRUD 接口供前端调用。

## 技术栈

- **框架**: Python FastAPI (已运行在 localhost:8000)
- **AI 模型**: Qwen (阿里通义千问，OpenAI 兼容端点，国内直连)
- **数据库**: Supabase Postgres (已建好，4 张表 + RLS)
- **文档解析**: PyMuPDF (PDF), python-docx (Word), 内置 (TXT)
- **Python**: 3.10.4, venv 在 apps/api/.venv

## 已有代码

```
apps/api/
├── .env                 # 配置 (MODEL_PROVIDER=qwen, QWEN_API_KEY=已填)
├── requirements.txt     # 依赖 (含 pymupdf, python-docx)
├── pyproject.toml       # ruff/mypy 配置
├── app/
│   ├── main.py          # FastAPI 入口 (CORS + middleware + 异常处理)
│   ├── config.py        # pydantic-settings 配置
│   ├── errors.py        # 类型化错误层级 (AppError → 10 个子类)
│   ├── middleware.py     # RequestID + Logging
│   ├── adapters/
│   │   ├── base.py              # ModelAdapter 抽象接口
│   │   ├── openai_compatible.py # 共享逻辑 (SSE + prompt + payload)
│   │   ├── qwen.py              # Qwen 适配器 (当前使用)
│   │   ├── gemini.py            # Gemini 适配器 (备用)
│   │   └── deepseek.py          # DeepSeek 适配器 (备用)
│   ├── models/
│   │   ├── translate.py         # TranslateRequest, TranslateResponse
│   │   └── document.py          # DocumentUpload, DocumentTask 模型
│   ├── services/
│   │   └── translate_service.py # 翻译编排 (限流 → 配额 → 模型)
│   ├── api/routes/
│   │   ├── health.py            # GET /health, GET /ready
│   │   ├── translate.py         # POST /api/translate (SSE，已完成)
│   │   └── documents.py         # POST /api/documents (stub，需实现)
│   └── utils/
│       ├── sse.py               # SSE 事件格式化
│       └── rate_limit.py        # 内存滑动窗口限流
└── app/tests/
    └── test_health.py           # 基础测试
```

### 已有接口

```
GET  /health                           → {"status":"ok"}  ✅
GET  /ready                            → {"model_provider":"Qwen","model_ok":true}  ✅
POST /api/translate                    → SSE 流式翻译  ✅ (已验证)
POST /api/documents                    → stub (返回 501)  ❌ 需实现
GET  /api/documents/:id                → stub  ❌ 需实现
GET  /api/documents/:id/export         → stub  ❌ 需实现
```

### 数据库表（已建好）

```sql
-- supabase/migrations/20260730120000_init_user_table.sql
document_task:
  id UUID PRIMARY KEY
  user_id UUID REFERENCES auth.users
  file_name TEXT
  file_type TEXT  -- pdf/docx/txt
  file_size BIGINT
  status TEXT DEFAULT 'pending'  -- pending/processing/completed/failed
  progress INT DEFAULT 0  -- 0-100
  extracted_text TEXT
  translated_text TEXT
  error TEXT
  created_at TIMESTAMPTZ DEFAULT now()
  completed_at TIMESTAMPTZ

glossary:
  id UUID PRIMARY KEY
  user_id UUID REFERENCES auth.users
  source_term TEXT
  target_term TEXT
  created_at TIMESTAMPTZ DEFAULT now()
```

### Qwen 适配器接口（已实现）

```python
# app/adapters/base.py
class ModelAdapter:
    async def translate_stream(params: TranslateParams) -> AsyncIterator[StreamDelta]
    async def translate(params: TranslateParams) -> ModelResponse
    async def health_check() -> bool

# 使用方式
from app.adapters import get_adapter
adapter = get_adapter()  # 返回 QwenAdapter
async for delta in adapter.translate_stream(params):
    print(delta.text)  # 逐 token 输出
```

## 开发内容

### 1. 文档上传与解析

**修改文件**: `app/api/routes/documents.py`, 新增 `app/services/document_service.py`

**上传接口**:
```
POST /api/documents
Content-Type: multipart/form-data

file: <binary>
target_lang: zh
glossary_id: <optional UUID>

Response: {"task_id": "uuid", "status": "pending"}
```

**解析逻辑** (`app/services/document_service.py`):
- PDF: 使用 PyMuPDF (fitz) 逐页提取文本，保留段落结构
- Word: 使用 python-docx 逐段落提取
- TXT: 直接读取，按空行分段
- 所有格式统一输出: `list[str]` (段落列表)
- 文件大小限制 10MB
- 解析后存入 document_task.extracted_text

### 2. 异步翻译任务

**新增文件**: `app/services/task_manager.py`

**任务流程**:
1. 上传 → 创建 document_task 记录 (status=pending)
2. 后台启动异步翻译任务 (status=processing)
3. 逐段调用 Qwen API 翻译（非流式，collect 完整结果）
4. 更新 progress (已翻译段数 / 总段数 * 100)
5. 全部完成 → 拼接翻译结果存入 translated_text (status=completed)
6. 出错 → 记录 error (status=failed)

**技术要点**:
- 使用 FastAPI BackgroundTasks 或 asyncio.create_task
- 每段翻译间隔 200ms 避免 API 限流
- 单段翻译失败不中断整个任务，标记该段为原文
- 任务超时 10 分钟自动标记 failed

**轮询接口**:
```
GET /api/documents/:id

Response: {
  "task_id": "uuid",
  "file_name": "report.pdf",
  "file_type": "pdf",
  "status": "processing",
  "progress": 45,
  "extracted_text": "...",  // 仅 completed 时返回
  "translated_text": "...",  // 仅 completed 时返回
  "error": null,
  "created_at": "2026-07-30T...",
  "completed_at": null
}
```

**导出接口**:
```
GET /api/documents/:id/export?format=txt|md

Response: 文件下载 (Content-Disposition: attachment)
- TXT: 原文 + 译文交替
- MD: 双栏表格 | 原文 | 译文 |
```

### 3. 术语库 CRUD

**新增文件**: `app/api/routes/glossary.py`

**接口**:
```
GET    /api/glossary           → 当前用户的所有术语对
POST   /api/glossary           → 添加术语对 {source_term, target_term}
PUT    /api/glossary/:id       → 修改术语对
DELETE /api/glossary/:id       → 删除术语对
```

**技术要点**:
- 需要从请求头 Authorization 获取 JWT，解析 user_id
- 查询 Supabase 时加 user_id 过滤 (RLS 也会保护)
- MVP 阶段可以先不做 JWT 验证，用 X-User-ID header 传 user_id

### 4. 用户额度检查

**修改文件**: `app/services/translate_service.py`

在现有翻译服务中加入额度检查:
- 从 Supabase 查询 user_profile.used_quota
- 如果 used_quota + len(text) > monthly_quota → 抛 QuotaExhaustedError
- 翻译完成后更新 used_quota
- 检查 quota_reset_date，过期则重置 used_quota=0

**MVP 简化**:
- 免登录用户: 不检查额度，仅限流 (已有 rate_limit)
- 登录用户: 检查额度（需要 Supabase 连接，可用 service_role_key）

### 5. 注册新路由

**修改文件**: `app/api/routes/__init__.py` 和 `app/main.py`

将新的 glossary 路由注册到 FastAPI app。

## 验收标准

1. ✅ POST /api/documents 能接收文件上传，返回 task_id
2. ✅ PDF/Word/TXT 文件能正确解析提取文本
3. ✅ 异步翻译任务正常执行，progress 实时更新
4. ✅ GET /api/documents/:id 返回正确的任务状态
5. ✅ 翻译完成后 GET /api/documents/:id/export 能下载结果
6. ✅ 术语库 CRUD 接口全部可用
7. ✅ `curl` 测试所有接口返回正确
8. ✅ 错误处理: 大文件、不支持格式、API 超时等场景

## 开发启动命令

```powershell
cd H:\Work\2_Personal-Project\AI英文翻译项目\AI-Translation\apps\api
.\.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
# Swagger UI: http://localhost:8000/docs
```

## 注意事项

- 后端已在运行，Qwen API 已验证通过
- 依赖已安装 (PyMuPDF, python-docx 在 requirements.txt 中)
- Supabase 项目已建好，需要在 `.env` 中填入 SUPABASE_URL 和 SUPABASE_SERVICE_ROLE_KEY
- 不要修改 `apps/web/` 或 `apps/extension/` 中的文件
- 如需新增共享类型，加到 `packages/shared-types/src/` 并提交
- 提交规范: `feat: Track C - xxx` / `fix: Track C - xxx`
- 测试: 可以用 curl 或 Swagger UI (http://localhost:8000/docs) 测试接口
