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
  DocumentTaskResponse,
  DocumentUploadResponse,
  GlossaryListResponse,
  GlossaryItem,
  GlossaryUpsertRequest,
} from "@ai-translation/shared-types";

/** Base URL for API calls — uses Next.js rewrite in dev, direct URL in production */
const API_BASE = process.env.NODE_ENV === "production"
  ? process.env.NEXT_PUBLIC_API_BASE_URL || ""
  : "/api/backend";

/** Build headers with optional X-User-ID for authenticated requests */
function authHeaders(userId?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (userId) headers["X-User-ID"] = userId;
  return headers;
}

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
              callbacks.onDelta((parsed.data.text as string) || "");
              break;
            case "done":
              callbacks.onDone(
                (parsed.data.translated_text as string) || "",
                (parsed.data.detected_lang as string) || "en",
                (parsed.data.request_id as string) || "",
              );
              return;
            case "error":
              callbacks.onError(
                (parsed.data.code as string) || "INTERNAL_ERROR",
                (parsed.data.message as string) || "翻译失败",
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

// ── Document Translation API ──────────────────────────────────

/**
 * Upload a document for translation.
 * POST /api/documents (multipart/form-data)
 * Returns task_id and initial status (pending).
 */
export async function uploadDocument(
  file: File,
  targetLang: string = "zh",
  glossaryId?: string,
): Promise<DocumentUploadResponse> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("target_lang", targetLang);
  if (glossaryId) formData.append("glossary_id", glossaryId);

  const response = await fetch(`${API_BASE}/documents`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({
      detail: "文档上传失败",
    }));
    throw new Error(error.detail || `上传失败 (${response.status})`);
  }

  return response.json();
}

/**
 * Poll document translation task status.
 * GET /api/documents/:id
 * extracted_text and translated_text are only present when status=completed.
 */
export async function getDocumentTask(taskId: string): Promise<DocumentTaskResponse> {
  const response = await fetch(`${API_BASE}/documents/${taskId}`);

  if (!response.ok) {
    const error = await response.json().catch(() => ({
      detail: "查询任务失败",
    }));
    throw new Error(error.detail || `查询失败 (${response.status})`);
  }

  return response.json();
}

/**
 * Export translated document as TXT or Markdown.
 * GET /api/documents/:id/export?format=txt|md
 * Returns a Blob for download.
 */
export async function exportDocument(
  taskId: string,
  format: "txt" | "md" = "txt",
): Promise<Blob> {
  const response = await fetch(
    `${API_BASE}/documents/${taskId}/export?format=${format}`,
  );

  if (!response.ok) {
    throw new Error(`导出失败 (${response.status})`);
  }

  return response.blob();
}

// ── Glossary CRUD API ─────────────────────────────────────────

/**
 * Fetch all glossary items for a user.
 * GET /api/glossary (requires X-User-ID header)
 */
export async function getGlossary(userId: string): Promise<GlossaryListResponse> {
  const response = await fetch(`${API_BASE}/glossary`, {
    headers: authHeaders(userId),
  });

  if (!response.ok) {
    throw new Error(`术语库加载失败 (${response.status})`);
  }

  return response.json();
}

/**
 * Create a new glossary entry.
 * POST /api/glossary (requires X-User-ID header)
 */
export async function createGlossary(
  userId: string,
  data: GlossaryUpsertRequest,
): Promise<GlossaryItem> {
  const response = await fetch(`${API_BASE}/glossary`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(userId),
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({
      detail: "创建失败",
    }));
    throw new Error(error.detail || `创建失败 (${response.status})`);
  }

  return response.json();
}

/**
 * Update an existing glossary entry.
 * PUT /api/glossary/:id (requires X-User-ID header)
 */
export async function updateGlossary(
  userId: string,
  id: string,
  data: GlossaryUpsertRequest,
): Promise<GlossaryItem> {
  const response = await fetch(`${API_BASE}/glossary/${id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(userId),
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    throw new Error(`更新失败 (${response.status})`);
  }

  return response.json();
}

/**
 * Delete a glossary entry.
 * DELETE /api/glossary/:id (requires X-User-ID header)
 */
export async function deleteGlossary(userId: string, id: string): Promise<void> {
  const response = await fetch(`${API_BASE}/glossary/${id}`, {
    method: "DELETE",
    headers: authHeaders(userId),
  });

  if (!response.ok && response.status !== 204) {
    throw new Error(`删除失败 (${response.status})`);
  }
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
