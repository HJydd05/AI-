/**
 * Gemini API Reverse Proxy — Cloudflare Worker
 *
 * 部署步骤：
 * 1. 登录 https://dash.cloudflare.com → Workers & Pages → Create
 * 2. 取名 gemini-proxy，粘贴此代码
 * 3. Settings → Variables → 添加环境变量 GEMINI_API_KEY = 你的Key
 * 4. 部署后拿到 URL（如 https://gemini-proxy.你的子域.workers.dev）
 * 5. 在 apps/api/.env 中设置：
 *    GEMINI_BASE_URL=https://gemini-proxy.你的子域.workers.dev
 *    GEMINI_API_KEY=你的Key（Worker 会验证是否匹配）
 */

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com";

export default {
  async fetch(request, env) {
    // ── CORS ──────────────────────────────────────────────
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, x-goog-api-key",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    // ── 路径映射 ──────────────────────────────────────────
    // Worker URL:  https://your-worker.workers.dev/v1beta/models
    //              https://your-worker.workers.dev/v1beta/openai/chat/completions
    // 转发到:       https://generativelanguage.googleapis.com/v1beta/models
    //              https://generativelanguage.googleapis.com/v1beta/openai/chat/completions
    const url = new URL(request.url);
    const targetUrl = GEMINI_API_BASE + url.pathname + url.search;

    // ── 构建转发请求 ──────────────────────────────────────
    const headers = new Headers(request.headers);
    headers.set("Host", "generativelanguage.googleapis.com");

    // 注入 API Key（从 Worker 环境变量读取，客户端无需传 Key）
    const apiKey = env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "GEMINI_API_KEY not configured in Worker" }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // OpenAI 兼容端点用 Authorization: Bearer
    if (url.pathname.includes("/openai/")) {
      headers.set("Authorization", `Bearer ${apiKey}`);
    }
    // 原生 Gemini API 用 x-goog-api-key
    if (url.pathname.startsWith("/v1beta/models")) {
      headers.set("x-goog-api-key", apiKey);
    }

    // ── 转发请求（支持 SSE 流式） ─────────────────────────
    const init = {
      method: request.method,
      headers,
    };

    // GET 请求不带 body
    if (request.method !== "GET" && request.method !== "HEAD") {
      init.body = request.body;
    }

    try {
      const response = await fetch(targetUrl, init);

      // 透传响应（包括 SSE 流）
      const respHeaders = new Headers(response.headers);
      Object.entries(corsHeaders).forEach(([k, v]) => respHeaders.set(k, v));

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: respHeaders,
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ error: "Proxy error", message: err.message }),
        { status: 502, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }
  },
};
