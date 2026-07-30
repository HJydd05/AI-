# Gemini API Cloudflare Worker 代理部署指南

## 为什么需要这个？

Google Gemini API 服务器在国外，国内直连被 GFW 阻断。Cloudflare Worker 是一个免费的边缘计算服务，在国内有节点，可以充当反向代理——Python 请求发到 Cloudflare（国内可达），Cloudflare 转发到 Google（国外可达），从而绕过网络限制。

## 方案 A：网页部署（推荐，3 分钟）

### 第 1 步：登录 Cloudflare

打开 https://dash.cloudflare.com → 用邮箱注册或登录（免费）

### 第 2 步：创建 Worker

1. 左侧菜单点 **Workers & Pages**
2. 点 **Create application** → **Create Worker**
3. 名称填 `gemini-proxy` → 点 **Deploy**
4. 部署成功后点 **Edit code**

### 第 3 步：粘贴代码

把 `docs/cloudflare-worker/gemini-proxy.js` 的全部内容粘贴进编辑器，覆盖默认代码，点 **Save and deploy**

### 第 4 步：配置 API Key

1. 回到 Worker 详情页 → **Settings** → **Variables**
2. 点 **Add variable**：
   - Variable name: `GEMINI_API_KEY`
   - Value: 你的 Gemini API Key
   - Type: **Secret**（加密存储）
3. 点 **Save and deploy**

### 第 5 步：获取 Worker URL

Worker 详情页顶部会显示 URL，格式类似：
```
https://gemini-proxy.你的子域.workers.dev
```

复制这个 URL。

### 第 6 步：更新项目配置

编辑 `apps/api/.env`，把 GEMINI_BASE_URL 改成你的 Worker URL：

```env
GEMINI_BASE_URL=https://gemini-proxy.你的子域.workers.dev/v1beta/openai
GEMINI_API_KEY=你的Key（和Worker里填的一样）
HTTP_PROXY=
```

注意：
- URL 末尾要带 `/v1beta/openai`
- `HTTP_PROXY=` 留空（不需要代理了）
- 重启后端即可

---

## 方案 B：CLI 部署（开发者用）

```bash
# 安装 wrangler CLI
npm install -g wrangler

# 登录
wrangler login

# 进入项目目录
cd docs/cloudflare-worker

# 部署
wrangler deploy

# 设置 API Key 为 Secret
wrangler secret put GEMINI_API_KEY
# 粘贴你的 Key，回车
```

---

## 验证

部署完成后，在浏览器直接访问你的 Worker URL：
```
https://gemini-proxy.你的子域.workers.dev/v1beta/models
```

如果返回 JSON（包含模型列表），说明代理工作正常。

然后重启后端：
```powershell
cd H:\Work\2_Personal-Project\AI英文翻译项目\AI-Translation\apps\api
.\.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```

访问 http://localhost:8000/ready ，如果 `model_ok: true` 就大功告成了。

## 常见问题

**Q: workers.dev 域名国内能访问吗？**
A: 大部分地区可以。如果不行，可以绑定自定义域名（需要域名在 Cloudflare 托管）。

**Q: 免费额度够用吗？**
A: 免费版每天 10 万次请求，对于个人翻译完全够用。

**Q: SSE 流式响应支持吗？**
A: 支持。Worker 透明转发 response.body，包括 SSE 流。
