"use client";

import { useMemo } from "react";
import { CompareView } from "@ai-translation/compare-view";
import type { CompareSegment } from "@ai-translation/compare-view";
import type { DocumentTaskResponse } from "@ai-translation/shared-types";
import { buildSegments } from "@/lib/hooks/use-document-translate";

interface DocumentResultProps {
  task: DocumentTaskResponse;
  onExport: (taskId: string, format: "txt" | "md") => void;
  onReset: () => void;
}

export function DocumentResult({ task, onExport, onReset }: DocumentResultProps) {
  const segments = useMemo<CompareSegment[]>(() => {
    if (!task.extracted_text || !task.translated_text) return [];
    return buildSegments(task.extracted_text, task.translated_text);
  }, [task.extracted_text, task.translated_text]);

  const fileSize = task.extracted_text?.length || 0;

  return (
    <div className="space-y-4">
      {/* Header bar */}
      <div className="glass-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-50 text-green-600 dark:bg-green-950 dark:text-green-400">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-medium text-gray-900 dark:text-white">
              {task.file_name}
            </p>
            <p className="text-xs text-gray-400">
              {task.file_type.toUpperCase()} · {fileSize.toLocaleString()} 字符
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onExport(task.task_id, "txt")}
            className="btn-ghost text-xs"
          >
            <svg className="mr-1 h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            导出 TXT
          </button>
          <button
            onClick={() => onExport(task.task_id, "md")}
            className="btn-ghost text-xs"
          >
            <svg className="mr-1 h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            导出 Markdown
          </button>
          <button onClick={onReset} className="btn-primary text-xs">
            翻译新文档
          </button>
        </div>
      </div>

      {/* Bilingual comparison */}
      {segments.length > 0 ? (
        <CompareView segments={segments} mode="bilingual" />
      ) : (
        <div className="glass-card p-6 text-center text-sm text-gray-400">
          翻译内容为空
        </div>
      )}
    </div>
  );
}
