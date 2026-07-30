/**
 * @ai-translation/shared-types
 *
 * 前后端共享类型单一来源；接口变更先改这里，再让 Web / Extension / API 同步。
 *
 * 命名约定：
 *  - Request / Response：API 请求响应体
 *  - DTO：内部传输对象
 *  - Entity：与数据库表一一对应
 */

// 子模块聚合（每个文件聚焦一类实体，便于按需 import）
export * from "./translate";
export * from "./document";
export * from "./user";

// 通用错误类型（前后端共用）
export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "QUOTA_EXHAUSTED"
  | "MODEL_UNAVAILABLE"
  | "UPSTREAM_TIMEOUT"
  | "INTERNAL_ERROR";

export interface ApiError {
  code: ApiErrorCode;
  message: string;
  request_id?: string;
  details?: Record<string, unknown>;
}

// 通用分页
export interface Page<T> {
  data: T[];
  total: number;
  page: number;
  page_size: number;
}

// 语言方向（与后端 Lang 枚举保持一致）
export type Lang = "en" | "zh";
export type TranslateDirection = "en2zh" | "zh2en" | "auto";