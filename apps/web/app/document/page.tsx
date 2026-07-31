"use client";

import { Navbar } from "@/components/navbar";
import { AuthGuard } from "@/components/auth-guard";
import { DocumentUpload } from "@/components/document-upload";
import { DocumentProgress } from "@/components/document-progress";
import { DocumentResult } from "@/components/document-result";
import { useDocumentTranslate } from "@/lib/hooks/use-document-translate";

export default function DocumentPage() {
  const { state, uploadProgress, upload, exportDoc, reset } =
    useDocumentTranslate();

  return (
    <>
      <Navbar />
      <AuthGuard>
        <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              文档翻译
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              上传 PDF、Word 或 TXT 文件，AI 自动翻译并生成双语对照
            </p>
          </div>

          {/* Upload state */}
          {state.status === "idle" && (
            <DocumentUpload onUpload={(file) => upload(file, "zh")} />
          )}

          {/* Uploading state */}
          {state.status === "uploading" && (
            <div className="glass-card p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-400">
                  <svg className="h-5 w-5 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    正在上传 {state.fileName}...
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                    <div
                      className="h-full rounded-full bg-brand-500 transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
                <span className="text-xs text-gray-400">{uploadProgress}%</span>
              </div>
            </div>
          )}

          {/* Polling state */}
          {state.status === "polling" && (
            <DocumentProgress
              fileName={state.fileName}
              task={state.task}
            />
          )}

          {/* Completed state */}
          {state.status === "completed" && (
            <DocumentResult
              task={state.task}
              onExport={exportDoc}
              onReset={reset}
            />
          )}

          {/* Failed state */}
          {state.status === "failed" && (
            <div className="glass-card p-8 text-center">
              <svg className="mx-auto mb-3 h-10 w-10 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <p className="text-sm text-red-500">{state.error}</p>
              <button onClick={reset} className="btn-primary mt-4 text-xs">
                重新上传
              </button>
            </div>
          )}
        </main>
      </AuthGuard>
    </>
  );
}
