/**
 * Backend API client for the extension background script.
 *
 * Calls the FastAPI backend directly. In development, the backend runs
 * on localhost:8000. The URL is configured via extension storage.
 */

import { Storage } from "@plasmohq/storage";

const storage = new Storage();

const DEFAULT_API_BASE = "http://localhost:8000";

async function getApiBase(): Promise<string> {
  const base = await storage.get("api_base_url");
  return base || DEFAULT_API_BASE;
}

/**
 * Non-streaming translation — used by the background script.
 * The background service worker cannot use SSE (no persistent connection),
 * so we use the non-streaming endpoint.
 */
export async function translateText(
  text: string,
  sourceLang: string,
  targetLang: string,
  glossary?: Array<{ source: string; target: string }>,
): Promise<{ translatedText: string; detectedLang: string; requestId: string }> {
  const apiBase = await getApiBase();

  const response = await fetch(`${apiBase}/api/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      source_lang: sourceLang,
      target_lang: targetLang,
      glossary: glossary || [],
      stream: false,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({
      code: "INTERNAL_ERROR",
      message: "翻译请求失败",
    }));
    throw new Error(error.message || "翻译失败");
  }

  const data = await response.json();
  return {
    translatedText: data.translated_text,
    detectedLang: data.detected_lang,
    requestId: data.request_id,
  };
}

/**
 * Health check — verify backend connectivity.
 */
export async function checkHealth(): Promise<{ status: string; version: string }> {
  const apiBase = await getApiBase();
  const response = await fetch(`${apiBase}/health`);
  if (!response.ok) throw new Error("Backend not reachable");
  return response.json();
}
