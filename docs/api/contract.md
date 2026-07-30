# API 接口契约（MVP-P0 首版）

> 本文档与 [`packages/shared-types`](../packages/shared-types) 同步维护；类型是契约的"机器可读版本"。
> 修订流程：先改 `shared-types` → 更新本文档 → 通知 Web / Extension / API 三端。

---

## 0. 通用约定

- **协议**：所有接口走 HTTPS
- **认证**：MVP 默认免登录（共用后端 Key + 限流）；P0.5 启用 Supabase JWT
- **响应**：非流式接口统一返回 `{ data, ... }`；错误统一 `{ code, message, request_id? }`
- **流式**：文本翻译与文档翻译均走 SSE（`text/event-stream`），事件格式见 §1.1 / §2.2
- **限流**：每 IP 每分钟 N 次（默认 30），超额返回 `429 RATE_LIMITED`
- **幂等**：所有写接口带 `request_id`，后端去重 1 小时内的重复请求

---

## 1. 文本翻译

### 1.1 `POST /api/translate`（SSE 流式）

**请求体**：

```json
{
  "text": "string (≤10000)",
  "source_lang": "auto | en | zh",
  "target_lang": "zh | en",
  "glossary": [{"source": "AI", "target": "人工智能"}],
  "stream": true
}
```

**SSE 事件流**：

```
event: delta
data: {"text": "你好"}

event: delta
data: {"text": "，世"}

event: delta
data: {"text": "界"}

event: done
data: {"translated_text": "你好，世界", "detected_lang": "en", "request_id": "req_..."}

```

**错误事件**（替代 `done`）：

```
event: error
data: {"code": "MODEL_UNAVAILABLE", "message": "翻译失败，请重试"}
```

**常见错误码**：

| code | HTTP 状态 | 说明 |
| --- | --- | --- |
| `VALIDATION_ERROR` | 422 | 入参缺失或超过字符上限 |
| `UNAUTHORIZED` | 401 | 缺失 / 失效的 Key |
| `RATE_LIMITED` | 429 | 超额 |
| `QUOTA_EXHAUSTED` | 402 | 已登录用户当月额度用尽 |
| `MODEL_UNAVAILABLE` | 503 | DeepSeek 不可用，前端映射"翻译失败，请重试" |
| `UPSTREAM_TIMEOUT` | 504 | 模型响应超时 |
| `INTERNAL_ERROR` | 500 | 兜底错误 |

### 1.2 非流式响应（兼容旧客户端）

`stream: false` 时一次性返回：

```json
{
  "translated_text": "你好，世界",
  "detected_lang": "en",
  "request_id": "req_..."
}
```

---

## 2. 文档翻译

### 2.1 `POST /api/documents`（上传）

**请求**：`multipart/form-data`
- `file`：PDF / Word(.docx) / TXT，≤ 10MB
- `target_lang`：默认 `zh`

**响应**：

```json
{ "task_id": "tsk_...", "status": "pending" }
```

### 2.2 `GET /api/documents/:id`（轮询）

**响应**：

```json
{
  "task_id": "tsk_...",
  "file_name": "report.pdf",
  "file_type": "pdf",
  "status": "pending | processing | completed | failed",
  "progress": 0-100,
  "extracted_text": "（processing 时为部分内容）",
  "translated_text": "（completed 时填充）",
  "error": "（failed 时填充）",
  "created_at": "2026-07-30T12:00:00Z",
  "completed_at": "2026-07-30T12:01:30Z"
}
```

**前端策略**：进入文档页后每 2 秒轮询一次；`completed` 触发下载/在线对照渲染；`failed` 显示原因 + 重新上传按钮。

### 2.3 `GET /api/documents/:id/export?format=txt|md`

仅 `completed` 后可用。前端按 `format` 拼接"原文 + 译文"对照下载。

---

## 3. 健康检查

- `GET /health` — 进程存活（轻量）
- `GET /ready` — DB / Redis / 模型连通性（重型，K8s 探针用）

---

## 4. 错误响应统一格式

非流式接口错误响应：

```json
{
  "code": "RATE_LIMITED",
  "message": "请求过于频繁，请稍后再试",
  "request_id": "req_abc123",
  "details": { "retry_after_seconds": 30 }
}
```

`code` 取值见 `packages/shared-types/src/index.ts` 中的 `ApiErrorCode`。

---

## 5. 修订记录

| 日期 | 版本 | 变更 |
| --- | --- | --- |
| 2026-07-30 | 0.1 | 初版，与评审材料 §4 接口契约对齐 |