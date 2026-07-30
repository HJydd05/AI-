"use client";

import { useState } from "react";
import { useTranslate } from "@/lib/hooks/use-translate";

const MAX_CHARS = 10000;

export function TranslateClient() {
  const [input, setInput] = useState("");
  const { state, translate, cancel } = useTranslate({ targetLang: "zh" });

  const handleTranslate = () => {
    if (input.trim()) {
      translate(input);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Ctrl/Cmd + Enter to translate
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      handleTranslate();
    }
  };

  const charCount = input.length;
  const isStreaming = state.status === "streaming";

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Input Panel */}
      <div className="glass-card flex flex-col p-5">
        <div className="mb-3 flex items-center justify-between">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
            英文原文
          </label>
          <span className={`text-xs ${charCount > MAX_CHARS ? "text-red-500" : "text-gray-400"}`}>
            {charCount} / {MAX_CHARS}
          </span>
        </div>

        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value.slice(0, MAX_CHARS))}
          onKeyDown={handleKeyDown}
          placeholder="在此输入或粘贴英文文本..."
          className="input-area min-h-[300px] flex-1 resize-none font-mono text-sm leading-relaxed scrollbar-thin"
          disabled={isStreaming}
        />

        <div className="mt-4 flex items-center justify-between">
          <p className="text-xs text-gray-400">
            <kbd className="rounded border border-gray-300 px-1.5 py-0.5 font-mono text-[10px] dark:border-gray-600">
              Ctrl+Enter
            </kbd>{" "}
            快速翻译
          </p>

          <div className="flex gap-2">
            {isStreaming ? (
              <button onClick={cancel} className="btn-ghost text-red-500 hover:bg-red-50 dark:hover:bg-red-950">
                停止
              </button>
            ) : null}
            <button
              onClick={handleTranslate}
              disabled={!input.trim() || isStreaming}
              className="btn-primary"
            >
              {isStreaming ? (
                <>
                  <svg className="mr-2 h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  翻译中...
                </>
              ) : (
                "翻译"
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Output Panel */}
      <div className="glass-card flex flex-col p-5">
        <div className="mb-3 flex items-center justify-between">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
            中文译文
          </label>
          {state.detectedLang && state.status === "done" && (
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500 dark:bg-gray-800 dark:text-gray-400">
              检测: {state.detectedLang === "en" ? "英文" : state.detectedLang}
            </span>
          )}
        </div>

        <div className="min-h-[300px] flex-1 overflow-y-auto scrollbar-thin">
          {state.status === "idle" && (
            <div className="flex h-full items-center justify-center text-gray-300 dark:text-gray-600">
              <p className="text-sm">译文将显示在此处</p>
            </div>
          )}

          {state.status === "error" && (
            <div className="flex h-full items-center justify-center">
              <div className="text-center">
                <svg className="mx-auto mb-3 h-8 w-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <p className="text-sm text-red-500">{state.error}</p>
              </div>
            </div>
          )}

          {(state.status === "streaming" || state.status === "done") && (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-800 dark:text-gray-200">
              {state.translatedText}
              {isStreaming && (
                <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-brand-500" />
              )}
            </p>
          )}
        </div>

        {state.status === "done" && (
          <div className="mt-4 flex justify-end">
            <button
              onClick={() => navigator.clipboard.writeText(state.translatedText)}
              className="btn-ghost text-xs"
            >
              <svg className="mr-1 h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
              </svg>
              复制译文
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
