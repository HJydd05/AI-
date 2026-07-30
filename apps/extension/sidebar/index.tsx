/**
 * Side panel — bilingual comparison view.
 *
 * Opens via the extension icon or keyboard shortcut.
 * Shows a text input for manual translation and displays
 * the result in a bilingual comparison layout.
 *
 * Plasmo convention: sidebar/index.tsx is auto-registered as
 * the Chrome side panel page.
 */

import { useState } from "react";

import type { BackgroundRequest, BackgroundResponse } from "@/lib/messaging";

export default function Sidebar() {
  const [input, setInput] = useState("");
  const [translation, setTranslation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleTranslate = async () => {
    if (!input.trim()) return;

    setLoading(true);
    setError(null);
    setTranslation("");

    try {
      const response = await chrome.runtime.sendMessage({
        type: "TRANSLATE",
        text: input,
        sourceLang: "auto",
        targetLang: "zh",
      } as BackgroundRequest) as BackgroundResponse;

      if (response.ok && response.translatedText) {
        setTranslation(response.translatedText);
      } else {
        setError(response.error || "翻译失败");
      }
    } catch {
      setError("无法连接翻译服务");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-screen flex-col bg-white dark:bg-gray-950">
      {/* Header */}
      <header className="border-b border-gray-200 px-4 py-3 dark:border-gray-800">
        <h1 className="text-sm font-semibold text-gray-900 dark:text-white">
          AI 翻译助手
        </h1>
      </header>

      {/* Input */}
      <div className="border-b border-gray-200 p-4 dark:border-gray-800">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="输入英文文本..."
          className="h-24 w-full resize-none rounded-lg border border-gray-200 bg-white p-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") handleTranslate();
          }}
        />
        <button
          onClick={handleTranslate}
          disabled={!input.trim() || loading}
          className="mt-2 w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-700 disabled:opacity-50"
        >
          {loading ? "翻译中..." : "翻译"}
        </button>
      </div>

      {/* Output */}
      <div className="flex-1 overflow-y-auto p-4">
        {error && (
          <p className="text-sm text-red-500">{error}</p>
        )}
        {loading && !translation && (
          <div className="flex items-center gap-2 text-sm text-gray-400">
            <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            正在翻译...
          </div>
        )}
        {translation && (
          <div className="space-y-3">
            <div>
              <p className="mb-1 text-xs font-medium text-gray-400">原文</p>
              <p className="whitespace-pre-wrap text-sm text-gray-600 dark:text-gray-400">
                {input}
              </p>
            </div>
            <div className="border-t border-gray-100 pt-3 dark:border-gray-800">
              <p className="mb-1 text-xs font-medium text-brand-600 dark:text-brand-400">译文</p>
              <p className="whitespace-pre-wrap text-sm text-gray-900 dark:text-gray-100">
                {translation}
              </p>
            </div>
          </div>
        )}
        {!error && !loading && !translation && (
          <p className="text-sm text-gray-300 dark:text-gray-600">
            译文将显示在此处
          </p>
        )}
      </div>
    </div>
  );
}
