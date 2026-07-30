/**
 * 文本翻译接口契约 — 见 doc/研发评审材料-MVP-P0.md §4.1
 * 后端：apps/web/app/api/translate/route.ts
 * 前端：apps/web 与 apps/extension 都引用此处的类型
 */

import type { Lang, TranslateDirection } from "./index";

/** 文本翻译请求（POST /api/translate） */
export interface TranslateRequest {
  /** 待翻译文本，≤ 10000 字符 */
  text: string;
  /** 源语言：auto 自动判断（默认） / en / zh */
  source_lang?: TranslateDirection | "auto";
  /** 目标语言 */
  target_lang: Lang;
  /** 已登录时附带，注入模型以指导术语统一 */
  glossary?: GlossaryPair[];
  /** 流式输出（SSE），默认 true；文档翻译强制 true */
  stream?: boolean;
}

/** 术语对（注入 Prompt） */
export interface GlossaryPair {
  source: string;
  target: string;
}

/** 非流式响应 */
export interface TranslateResponse {
  translated_text: string;
  detected_lang: Lang;
  request_id: string;
}

/** 流式 SSE 事件块（基于 Vercel AI SDK Data Stream Protocol 简化版） */
export type TranslateStreamEvent =
  | { type: "delta"; text: string }
  | { type: "done"; translated_text: string; detected_lang: Lang; request_id: string }
  | { type: "error"; code: string; message: string };