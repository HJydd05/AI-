/**
 * API Client — typed wrapper for backend API calls.
 *
 * Uses Next.js rewrite (/api/backend/*) to proxy requests to the FastAPI backend,
 * avoiding CORS issues in development.
 */

import type {
  TranslateRequest,
  TranslateStreamEvent,
  ApiError,
} from "@ai-translation/shared-types";

/** Base URL for API calls — uses Next.js rewrite in dev, direct URL in production */
const API_BASE = process.env.NODE_ENV === "production"
  ? process.env.NEXT_PUBLIC_API_BASE_URL || ""
  : "/api/backend";

/**
 * Stream translation via SSE.
 *
 * Calls POST /api/translate with stream=true and parses the SSE response.
 * Calls onDelta for each text chunk, onDone when complete, onError on failure.
 *
 * @returns An AbortController to cancel the stream.
 */
export function streamTranslate(
  request: TranslateRequest,
  callbacks: {
    onDelta: (text: string) => void;
    onDone: (translatedText: string, detectedLang: string, requestId: string) => void;
    onError: (code: string, message: string) => void;
  },
): AbortController {
  const controller = new AbortController();

  (async () => {
    try {
      const response = await fetch(`${API_BASE}/translate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({ ...request, stream: true }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        callbacks.onError(
          errorBody.code || "INTERNAL_ERROR",
          errorBody.message || "翻译请求失败",
        );
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        callbacks.onError("INTERNAL_ERROR", "无法读取响应流");
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // Parse complete SSE events (separated by \n\n)
        const events = buffer.split("\n\n");
        buffer = events.pop() || ""; // Keep incomplete event in buffer

        for (const eventStr of events) {
          const parsed = parseSSEEvent(eventStr);
          if (!parsed) continue;

          switch (parsed.event) {
            case "delta":
              callbacks.onDelta(parsed.data.text || "");
              break;
            case "done":
              callbacks.onDone(
                parsed.data.translated_text || "",
                parsed.data.detected_lang || "en",
                parsed.data.request_id || "",
              );
              return;
            case "error":
              callbacks.onError(
                parsed.data.code || "INTERNAL_ERROR",
                parsed.data.message || "翻译失败",
              );
              return;
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      callbacks.onError("INTERNAL_ERROR", err instanceof Error ? err.message : "未知错误");
    }
  })();

  return controller;
}

/**
 * Non-streaming translation.
 */
export async function translate(
  request: TranslateRequest,
): Promise<{ translatedText: string; detectedLang: string; requestId: string }> {
  const response = await fetch(`${API_BASE}/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...request, stream: false }),
  });

  if (!response.ok) {
    const error: ApiError = await response.json().catch(() => ({
      code: "INTERNAL_ERROR",
      message: "翻译请求失败",
    }));
    throw new Error(error.message);
  }

  const data = await response.json();
  return {
    translatedText: data.translated_text,
    detectedLang: data.detected_lang,
    requestId: data.request_id,
  };
}

// ── SSE Parsing ────────────────────────────────────────────────

function parseSSEEvent(raw: string): { event: string; data: Record<string, unknown> } | null {
  let event = "message";
  let dataStr = "";

  for (const line of raw.split("\n")) {
    if (line.startsWith("event: ")) {
      event = line.slice(7).trim();
    } else if (line.startsWith("data: ")) {
      dataStr += line.slice(6);
    }
  }

  if (!dataStr) return null;

  try {
    return { event, data: JSON.parse(dataStr) };
  } catch {
    return null;
  }
}
