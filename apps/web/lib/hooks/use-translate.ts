"use client";

import { useCallback, useRef, useState } from "react";
import { streamTranslate } from "@/lib/api-client";
import type { GlossaryPair, TranslateDirection, Lang } from "@ai-translation/shared-types";

interface UseTranslateOptions {
  sourceLang?: TranslateDirection | "auto";
  targetLang?: Lang;
  glossary?: GlossaryPair[];
}

interface TranslateState {
  status: "idle" | "streaming" | "done" | "error";
  translatedText: string;
  detectedLang: string;
  error: string | null;
}

/**
 * SSE streaming translation hook.
 *
 * Usage:
 *   const { state, translate, cancel } = useTranslate({ targetLang: "zh" });
 *   translate("Hello, world!");
 */
export function useTranslate(options: UseTranslateOptions = {}) {
  const { sourceLang = "auto", targetLang = "zh", glossary = [] } = options;
  const [state, setState] = useState<TranslateState>({
    status: "idle",
    translatedText: "",
    detectedLang: "",
    error: null,
  });
  const controllerRef = useRef<AbortController | null>(null);

  const translate = useCallback(
    (text: string) => {
      if (!text.trim()) return;

      // Cancel any ongoing request
      controllerRef.current?.abort();

      // Reset state for new translation
      setState({
        status: "streaming",
        translatedText: "",
        detectedLang: "",
        error: null,
      });

      controllerRef.current = streamTranslate(
        {
          text,
          source_lang: sourceLang,
          target_lang: targetLang,
          glossary,
          stream: true,
        },
        {
          onDelta: (chunk) => {
            setState((prev) => ({
              ...prev,
              translatedText: prev.translatedText + chunk,
            }));
          },
          onDone: (translatedText, detectedLang) => {
            setState({
              status: "done",
              translatedText,
              detectedLang,
              error: null,
            });
          },
          onError: (code, message) => {
            setState({
              status: "error",
              translatedText: "",
              detectedLang: "",
              error: message,
            });
          },
        },
      );
    },
    [sourceLang, targetLang, glossary],
  );

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    setState((prev) => ({
      ...prev,
      status: prev.status === "streaming" ? "idle" : prev.status,
    }));
  }, []);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    setState({
      status: "idle",
      translatedText: "",
      detectedLang: "",
      error: null,
    });
  }, []);

  return { state, translate, cancel, reset };
}
