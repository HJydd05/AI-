/**
 * Message types for inter-component communication in the extension.
 *
 * Plasmo messaging pattern:
 *   Content Script  ←→  Background  ←→  Sidebar/Popup
 *
 * The background script is the single place that calls the backend API,
 * avoiding CORS issues and centralizing rate limiting.
 */

// ── Request types ───────────────────────────────────────────────

export interface TranslateRequest {
  type: "TRANSLATE";
  text: string;
  sourceLang: string;
  targetLang: string;
  glossary?: Array<{ source: string; target: string }>;
}

export interface HealthCheckRequest {
  type: "HEALTH_CHECK";
}

export type BackgroundRequest = TranslateRequest | HealthCheckRequest;

// ── Response types ──────────────────────────────────────────────

export interface TranslateResponse {
  ok: boolean;
  translatedText?: string;
  detectedLang?: string;
  error?: string;
}

export interface HealthCheckResponse {
  ok: boolean;
  status?: string;
  error?: string;
}

export type BackgroundResponse = TranslateResponse | HealthCheckResponse;

// ── Message constants ───────────────────────────────────────────

export const MESSAGE_TYPES = {
  TRANSLATE: "TRANSLATE",
  HEALTH_CHECK: "HEALTH_CHECK",
} as const;
