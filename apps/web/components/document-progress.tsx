"use client";

import type { DocumentTaskResponse } from "@ai-translation/shared-types";

interface DocumentProgressProps {
  fileName: string;
  task?: DocumentTaskResponse;
}

const STATUS_LABELS: Record<string, string> = {
  pending: "排队中...",
  processing: "翻译中...",
  completed: "已完成",
  failed: "翻译失败",
};

export function DocumentProgress({ fileName, task }: DocumentProgressProps) {
  const status = task?.status || "pending";
  const progress = task?.progress || 0;

  return (
    <div className="glass-card p-6">
      {/* File info */}
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-400">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0011.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
            {fileName}
          </p>
          <p className="text-xs text-gray-400">
            {STATUS_LABELS[status] || status}
          </p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="mt-4">
        <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
          <div
            className="h-full rounded-full bg-brand-500 transition-all duration-500"
            style={{
              width: status === "processing" ? `${progress}%` : status === "completed" ? "100%" : "100%",
            }}
          />
        </div>

        {status === "processing" && (
          <div className="mt-2 flex items-center gap-2 text-xs text-gray-400">
            <svg className="h-3 w-3 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span>正在翻译... {progress}%</span>
          </div>
        )}

        {status === "pending" && (
          <div className="mt-2 flex items-center gap-2 text-xs text-gray-400">
            <div className="flex gap-1">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-400 [animation-delay:0ms]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-400 [animation-delay:150ms]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-400 [animation-delay:300ms]" />
            </div>
            <span>等待处理...</span>
          </div>
        )}
      </div>
    </div>
  );
}
