/**
 * Message types for inter-component communication in the extension.
 *
 * Communication flow:
 *   Content Script  →  Background  →  Backend API
 *   Sidebar  →  Background  →  Backend API
 *   Sidebar  →  Content Script (tab message)  →  Readability extraction
 *
 * The background script is the single place that calls the backend API,
 * avoiding CORS issues and centralizing rate limiting.
 */

// ── Background message types ───────────────────────────────────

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

export type BackgroundRequest =
  | TranslateRequest
  | HealthCheckRequest
  | { type: "TRANSLATE_SELECTION" };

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

// ── Content extraction message types (Sidebar ↔ Content Script) ──

export interface ExtractContentRequest {
  type: "EXTRACT_CONTENT";
}

export interface ExtractContentResponse {
  ok: boolean;
  title?: string;
  paragraphs?: string[];
  error?: string;
}

// ── Message constants ───────────────────────────────────────────

export const MESSAGE_TYPES = {
  TRANSLATE: "TRANSLATE",
  HEALTH_CHECK: "HEALTH_CHECK",
  EXTRACT_CONTENT: "EXTRACT_CONTENT",
} as const;
