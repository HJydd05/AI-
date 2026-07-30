/**
 * 文档翻译接口契约 — 见 doc/研发评审材料-MVP-P0.md §4.2 / §4.3
 * 后端：apps/api（FastAPI）
 */

export type DocumentType = "pdf" | "docx" | "txt";
export type DocumentTaskStatus = "pending" | "processing" | "completed" | "failed";

/** 文档上传请求（multipart/form-data，POST /api/documents） */
export interface DocumentUploadRequest {
  file: File | Blob;
  target_lang: "zh" | "en";
  /** 已登录时附带 */
  glossary_id?: string;
}

/** 文档上传响应 */
export interface DocumentUploadResponse {
  task_id: string;
  status: DocumentTaskStatus;
}

/** 任务轮询响应（GET /api/documents/:id） */
export interface DocumentTaskResponse {
  task_id: string;
  file_name: string;
  file_type: DocumentType;
  status: DocumentTaskStatus;
  progress: number; // 0-100
  extracted_text?: string;
  translated_text?: string;
  error?: string;
  created_at: string;
  completed_at?: string;
}