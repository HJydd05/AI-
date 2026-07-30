# AI Translation Assistant — FastAPI Backend

> 文本翻译 + 文档翻译（P0.5）+ 模型适配层

## 快速开始

### 1. 创建虚拟环境 & 安装依赖

```bash
cd apps/api
python -m venv .venv
source .venv/bin/activate    # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### 2. 配置环境变量

在 `apps/api/` 目录下创建 `.env` 文件（从项目根目录 `.env.example` 复制）：

```bash
cp ../../.env.example .env
# 编辑 .env，填入 DEEPSEEK_API_KEY
```

### 3. 启动开发服务器

```bash
uvicorn app.main:app --reload --port 8000
```

启动后访问：
- Swagger 文档：http://localhost:8000/docs
- 健康检查：http://localhost:8000/health
- 就绪检查：http://localhost:8000/ready

### 4. 运行测试

```bash
pytest app/tests -v
```

### 5. 代码检查

```bash
ruff check app        # lint
mypy app              # type check
```

## 架构

```
app/
├── main.py              # FastAPI 入口 — 中间件 + 异常处理 + 路由注册
├── config.py            # pydantic-settings 配置（从 .env 读取）
├── errors.py            # 类型化错误层级（AppError → 各领域子类）
├── middleware.py         # RequestID + 请求日志
├── api/routes/
│   ├── health.py        # GET /health, GET /ready
│   ├── translate.py     # POST /api/translate（SSE 流式）
│   └── documents.py     # POST /api/documents（P0.5 stub）
├── services/
│   └── translate_service.py  # 翻译业务逻辑（限流 + 配额 + 模型调用）
├── adapters/
│   ├── base.py          # ModelAdapter 抽象接口
│   └── deepseek.py      # DeepSeek 适配器（OpenAI 兼容 SSE 流式）
├── models/
│   ├── translate.py     # 翻译请求/响应 Pydantic 模型
│   └── document.py      # 文档翻译 Pydantic 模型
└── utils/
    ├── sse.py           # SSE 事件格式化
    └── rate_limit.py    # 内存滑动窗口限流
```

### 三层架构

```
Route (薄)  →  Service (业务逻辑)  →  Adapter (I/O) / Repository (数据)
```

- **Route**：仅做参数校验、调用 Service、格式化响应
- **Service**：编排限流、配额、模型调用，是业务逻辑的唯一归属
- **Adapter**：封装外部 API（DeepSeek），可替换为其他模型供应商
- **Repository**：封装数据库操作（Supabase，Phase 2 接入）

### DeepSeek 适配器

`DeepSeekAdapter` 实现了 `ModelAdapter` 接口，支持：
- SSE 流式翻译（`translate_stream`）—— 逐 token 返回
- 非流式翻译（`translate`）—— 收集完整结果
- 健康检查（`health_check`）—— 调用 `/v1/models` 验证连通性
- 术语表注入 —— 将 glossary 追加到 prompt 中

切换模型供应商时，只需实现新的 `ModelAdapter` 子类，Service 层无需改动。

### 错误处理

所有业务错误继承 `AppError`，携带 `code`（与前端 `ApiErrorCode` 一致）和 HTTP 状态码。
全局异常处理器统一序列化为 `{ code, message, request_id, details? }` 格式。
