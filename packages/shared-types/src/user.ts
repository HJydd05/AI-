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

/** 术语库条目 — 匹配后端 API 响应（不含 user_id） */
export interface GlossaryItem {
  id: string;
  source_term: string;
  target_term: string;
  created_at: string;
}

/** 术语库列表响应（GET /api/glossary） */
export interface GlossaryListResponse {
  items: GlossaryItem[];
  total: number;
}

/** 术语库创建/更新请求体 */
export interface GlossaryUpsertRequest {
  source_term: string;
  target_term: string;
}

/** 用户额度信息 — 来自 Supabase user_profile 表 */
export interface UserProfile {
  id: string;
  user_id: string;
  email: string;
  monthly_quota: number;
  used_quota: number;
  quota_reset_date: string;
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