# 快速开始

## 前置条件

| 工具 | 版本要求 | 安装方式 |
| --- | --- | --- |
| Node.js | >= 20 | [nodejs.org](https://nodejs.org) |
| pnpm | >= 10 | `npm install -g pnpm` |
| Python | >= 3.11 | [python.org](https://python.org) |
| DeepSeek API Key | — | [platform.deepseek.com](https://platform.deepseek.com) |

## 1. 安装依赖

### 前端 + 插件（pnpm）

在项目根目录执行：

```bash
cd AI-Translation
pnpm install
```

### 后端（pip）

```bash
cd apps/api
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS/Linux
source .venv/bin/activate

pip install -r requirements.txt
```

## 2. 配置环境变量

在项目根目录创建 `.env` 文件：

```bash
cp .env.example .env
```

编辑 `.env`，填入关键配置：

```bash
# 必填：DeepSeek API Key
DEEPSEEK_API_KEY=sk-your-actual-key-here

# 后端端口
API_PORT=8000

# 前端调用后端的地址
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

> Supabase 配置是可选的（Phase 2 才需要），详见 `docs/supabase-setup.md`。

## 3. 启动服务

### 方式 A：分别启动（推荐开发）

**终端 1 — 后端：**

```bash
cd apps/api
source .venv/bin/activate    # Windows: .venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```

**终端 2 — 前端：**

```bash
cd AI-Translation
pnpm --filter @ai-translation/web dev
```

### 方式 B：一键启动

```bash
cd AI-Translation
pnpm dev
```

> 注意：`pnpm dev` 会同时启动所有 app，后端需要先激活 Python 虚拟环境。

## 4. 验证

### 后端

- 健康检查：访问 http://localhost:8000/health → `{"status":"ok","version":"0.1.0"}`
- Swagger 文档：http://localhost:8000/docs
- 就绪检查：http://localhost:8000/ready → 检查 DeepSeek 连通性

### 前端

- 首页：http://localhost:3000
- 翻译页：http://localhost:3000/translate
  1. 在左侧输入英文文本
  2. 点击"翻译"或按 `Ctrl+Enter`
  3. 右侧实时流式显示中文译文

### 插件（可选）

```bash
cd apps/extension
pnpm dev
```

Plasmo 会自动打开 Chrome 并加载插件。在任意网页选中文本即可看到翻译浮层。

## 5. 运行测试

```bash
# 后端测试
cd apps/api
pytest app/tests -v

# 前端类型检查
cd AI-Translation
pnpm --filter @ai-translation/web typecheck
```

## 6. 常见问题

### Q: 前端翻译报错 "Failed to fetch"

**A:** 确保后端已启动（端口 8000），且 `.env` 中 `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000`。

### Q: 后端报 "DeepSeek API error"

**A:** 检查 `.env` 中的 `DEEPSEEK_API_KEY` 是否正确。在 http://localhost:8000/ready 查看连通状态。

### Q: pnpm install 失败

**A:** 确保 Node.js >= 20 且 pnpm >= 10。可以运行 `node -v` 和 `pnpm -v` 检查版本。

### Q: 插件划词翻译不工作

**A:** 确保后端已启动，且插件弹窗中的 API 地址配置正确（默认 `http://localhost:8000`）。
