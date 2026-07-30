/**
 * 用户与额度相关类型 — 见 doc/研发评审材料-MVP-P0.md §5
 */

export interface User {
  id: string;
  email: string;
  created_at: string;
  monthly_quota: number;     // 字符数，默认 100000
  used_quota: number;
  quota_reset_date: string;  // ISO8601
}

export interface Glossary {
  id: string;
  user_id: string;
  source_term: string;
  target_term: string;
  created_at: string;
}

export interface TranslationHistoryItem {
  id: string;
  user_id: string;
  source_text: string;
  translated_text: string;
  source_lang: string;
  target_lang: string;
  type: "text" | "doc" | "image";
  created_at: string;
}

/** 认证响应（注册/登录） */
export interface AuthResponse {
  user: User;
  access_token: string;     // JWT，前端存 httpOnly cookie；此处仅供 SSR / 测试
  expires_in: number;       // 秒（默认 604800 = 7 天）
}