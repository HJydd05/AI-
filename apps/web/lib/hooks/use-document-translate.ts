"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import {
  uploadDocument,
  getDocumentTask,
  exportDocument,
} from "@/lib/api-client";
import type { DocumentTaskResponse } from "@ai-translation/shared-types";

const POLL_INTERVAL = 2000; // 2 seconds
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ACCEPTED_TYPES = [".pdf", ".docx", ".txt"];

type DocState =
  | { status: "idle" }
  | { status: "uploading"; fileName: string }
  | { status: "polling"; taskId: string; fileName: string; task?: DocumentTaskResponse }
  | { status: "completed"; task: DocumentTaskResponse }
  | { status: "failed"; error: string };

function validateFile(file: File): string | null {
  if (file.size > MAX_FILE_SIZE) {
    return "文件大小不能超过 10MB";
  }
  const ext = "." + (file.name.split(".").pop() || "").toLowerCase();
  if (!ACCEPTED_TYPES.includes(ext)) {
    return "仅支持 PDF、DOCX、TXT 格式";
  }
  return null;
}

/**
 * Document translation hook — manages upload → poll → result lifecycle.
 */
export function useDocumentTranslate() {
  const [state, setState] = useState<DocState>({ status: "idle" });
  const [uploadProgress, setUploadProgress] = useState(0);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => stopPolling, [stopPolling]);

  const pollTask = useCallback(
    async (taskId: string, fileName: string) => {
      const poll = async () => {
        try {
          const task = await getDocumentTask(taskId);

          if (task.status === "completed") {
            setState({ status: "completed", task });
            return;
          }

          if (task.status === "failed") {
            setState({
              status: "failed",
              error: task.error || "翻译失败",
            });
            return;
          }

          // Still pending or processing — store task data and schedule next poll
          setState({ status: "polling", taskId, fileName, task });
          pollTimerRef.current = setTimeout(poll, POLL_INTERVAL);
        } catch (err) {
          setState({
            status: "failed",
            error: err instanceof Error ? err.message : "查询任务状态失败",
          });
        }
      };

      await poll();
    },
    [],
  );

  const upload = useCallback(
    async (file: File, targetLang: string = "zh", glossaryId?: string) => {
      const validationError = validateFile(file);
      if (validationError) {
        setState({ status: "failed", error: validationError });
        return;
      }

      stopPolling();
      setUploadProgress(0);
      setState({ status: "uploading", fileName: file.name });

      try {
        // Simulate upload progress (fetch API doesn't support upload progress events)
        const progressInterval = setInterval(() => {
          setUploadProgress((prev) => Math.min(prev + 10, 90));
        }, 200);

        const response = await uploadDocument(file, targetLang, glossaryId);

        clearInterval(progressInterval);
        setUploadProgress(100);

        // Start polling
        setState({ status: "polling", taskId: response.task_id, fileName: file.name });
        await pollTask(response.task_id, file.name);
      } catch (err) {
        setState({
          status: "failed",
          error: err instanceof Error ? err.message : "上传失败",
        });
      }
    },
    [stopPolling, pollTask],
  );

  const handleExport = useCallback(
    async (taskId: string, format: "txt" | "md") => {
      const blob = await exportDocument(taskId, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `translation.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },
    [],
  );

  const reset = useCallback(() => {
    stopPolling();
    setState({ status: "idle" });
    setUploadProgress(0);
  }, [stopPolling]);

  return {
    state,
    uploadProgress,
    upload,
    exportDoc: handleExport,
    reset,
  };
}

/**
 * Split extracted_text and translated_text into CompareSegments.
 * Splits by newlines and maps paragraphs by index.
 */
export function buildSegments(
  extractedText: string,
  translatedText: string,
): { id: string; source: string; target: string; level?: "h1" | "h2" | "h3" | "p" }[] {
  const sourceParts = extractedText
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const targetParts = translatedText
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // If paragraph counts match, pair them; otherwise, use whole text as single segment
  if (sourceParts.length === targetParts.length && sourceParts.length > 0) {
    return sourceParts.map((source, i) => ({
      id: `seg-${i}`,
      source,
      target: targetParts[i] ?? "",
      level: "p" as const,
    }));
  }

  // Fallback: if no newlines, or mismatched counts, show as single segments
  return [
    {
      id: "seg-0",
      source: extractedText.trim() || extractedText,
      target: translatedText.trim() || translatedText,
      level: "p" as const,
    },
  ];
}
