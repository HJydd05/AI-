/**
 * Side panel — bilingual comparison view (P1).
 *
 * Opens via the extension icon (configured in background).
 * Provides two modes:
 * 1. Page translation: extracts page content via Readability, translates
 *    paragraph by paragraph, shows side-by-side bilingual view
 * 2. Manual input: user pastes text, gets translation
 *
 * Features:
 * - Sequential paragraph translation (one at a time)
 * - Progress indicator (X/Y segments translated)
 * - Scroll-synced left/right columns via CSS grid
 * - Manual text input with Ctrl+Enter to translate
 */

import { useCallback, useEffect, useRef, useState } from "react";

import type {
  BackgroundRequest,
  ExtractContentResponse,
  TranslateResponse,
} from "@/lib/messaging";

// ── Types ───────────────────────────────────────────────────────
type TabMode = "page" | "manual";

// ── Component ───────────────────────────────────────────────────
export default function Sidebar() {
  const [tab, setTab] = useState<TabMode>("page");

  // ── Page translation state ────────────────────────────────────
  const [title, setTitle] = useState("");
  const [paragraphs, setParagraphs] = useState<string[]>([]);
  const [translations, setTranslations] = useState<(string | null)[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [translatingIndex, setTranslatingIndex] = useState(-1);
  const [autoExtracted, setAutoExtracted] = useState(false);

  // ── Manual translation state ──────────────────────────────────
  const [input, setInput] = useState("");
  const [manualTranslation, setManualTranslation] = useState("");
  const [manualLoading, setManualLoading] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const translateCancelRef = useRef(false);

  // ── Extract content from active tab ───────────────────────────
  const extractContent = useCallback(async () => {
    setExtracting(true);
    setExtractError(null);
    setParagraphs([]);
    setTranslations([]);
    setTitle("");
    translateCancelRef.current = true; // Cancel any ongoing translation

    try {
      const [activeTab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });

      if (!activeTab?.id) {
        setExtractError("无法获取当前标签页");
        return;
      }

      // Check if the tab URL is accessible (chrome:// pages etc. are not)
      if (
        activeTab.url &&
        (activeTab.url.startsWith("chrome://") ||
          activeTab.url.startsWith("chrome-extension://"))
      ) {
        setExtractError("不支持在此页面提取内容");
        return;
      }

      let response: ExtractContentResponse;

      try {
        response = (await chrome.tabs.sendMessage(activeTab.id, {
          type: "EXTRACT_CONTENT",
        })) as ExtractContentResponse;
      } catch {
        // Content script might not be injected yet — retry once after delay
        await new Promise((r) => setTimeout(r, 800));
        response = (await chrome.tabs.sendMessage(activeTab.id, {
          type: "EXTRACT_CONTENT",
        })) as ExtractContentResponse;
      }

      if (response?.ok && response.paragraphs && response.paragraphs.length > 0) {
        setTitle(response.title || "");
        setParagraphs(response.paragraphs);
        setTranslations(new Array(response.paragraphs.length).fill(null));
        // Start sequential translation
        translateCancelRef.current = false;
        translateAll(response.paragraphs);
      } else {
        setExtractError(response?.error || "未能提取到页面内容");
      }
    } catch {
      setExtractError("无法连接到内容脚本，请刷新页面后重试");
    } finally {
      setExtracting(false);
    }
  }, []);

  // ── Translate all paragraphs sequentially ─────────────────────
  const translateAll = useCallback(async (paras: string[]) => {
    const results: (string | null)[] = new Array(paras.length).fill(null);

    for (let i = 0; i < paras.length; i++) {
      if (translateCancelRef.current) return;

      setTranslatingIndex(i);

      try {
        const response = (await chrome.runtime.sendMessage({
          type: "TRANSLATE",
          text: paras[i],
          sourceLang: "auto",
          targetLang: "zh",
        } as BackgroundRequest)) as TranslateResponse;

        if (response?.ok && response.translatedText) {
          results[i] = response.translatedText;
        } else {
          results[i] = null; // Will show retry option
        }
      } catch {
        results[i] = null;
      }

      // Update state incrementally so UI shows progress
      setTranslations([...results]);
    }

    setTranslatingIndex(-1);
  }, []);

  // ── Retry a single paragraph ──────────────────────────────────
  const retryParagraph = useCallback(
    async (index: number) => {
      if (index < 0 || index >= paragraphs.length) return;

      setTranslatingIndex(index);

      try {
        const response = (await chrome.runtime.sendMessage({
          type: "TRANSLATE",
          text: paragraphs[index],
          sourceLang: "auto",
          targetLang: "zh",
        } as BackgroundRequest)) as TranslateResponse;

        setTranslations((prev) => {
          const next = [...prev];
          if (response?.ok && response.translatedText) {
            next[index] = response.translatedText;
          }
          return next;
        });
      } catch {
        // Translation failed again — leave as null
      } finally {
        setTranslatingIndex(-1);
      }
    },
    [paragraphs],
  );

  // ── Manual translation ────────────────────────────────────────
  const handleManualTranslate = useCallback(async () => {
    if (!input.trim()) return;

    setManualLoading(true);
    setManualError(null);
    setManualTranslation("");

    try {
      const response = (await chrome.runtime.sendMessage({
        type: "TRANSLATE",
        text: input,
        sourceLang: "auto",
        targetLang: "zh",
      } as BackgroundRequest)) as TranslateResponse;

      if (response?.ok && response.translatedText) {
        setManualTranslation(response.translatedText);
      } else {
        setManualError(response?.error || "翻译失败");
      }
    } catch {
      setManualError("无法连接翻译服务");
    } finally {
      setManualLoading(false);
    }
  }, [input]);

  // ── Auto-extract on first open ────────────────────────────────
  useEffect(() => {
    if (tab === "page" && !autoExtracted && paragraphs.length === 0 && !extracting) {
      setAutoExtracted(true);
      extractContent();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, autoExtracted]);

  // ── Cancel translation on unmount ─────────────────────────────
  useEffect(() => {
    return () => {
      translateCancelRef.current = true;
    };
  }, []);

  // ── Calculate progress ────────────────────────────────────────
  const completedCount = translations.filter((t) => t !== null).length;
  const totalCount = paragraphs.length;
  const progressPercent =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  // ═══════════════════════════════════════════════════════════════
  // Render
  // ═══════════════════════════════════════════════════════════════

  return (
    <div className="flex h-screen flex-col bg-white dark:bg-gray-950">
      {/* ── Header ──────────────────────────────────────────── */}
      <header className="flex shrink-0 items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-800">
        <h1 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
          <svg
            className="h-4 w-4 text-brand-600 dark:text-brand-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129"
            />
          </svg>
          AI 翻译助手
        </h1>
        <button
          onClick={() => extractContent()}
          disabled={extracting}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50 dark:hover:bg-gray-800 dark:hover:text-gray-300"
          title="重新提取页面内容"
        >
          <svg
            className={`h-3 w-3 ${extracting ? "animate-spin" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          刷新
        </button>
      </header>

      {/* ── Tab switcher ────────────────────────────────────── */}
      <div className="flex shrink-0 border-b border-gray-200 dark:border-gray-800">
        <button
          onClick={() => setTab("page")}
          className={`flex-1 px-4 py-2 text-xs font-medium transition-colors ${
            tab === "page"
              ? "border-b-2 border-brand-600 text-brand-600 dark:text-brand-400 dark:border-brand-400"
              : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300"
          }`}
        >
          页面翻译
        </button>
        <button
          onClick={() => setTab("manual")}
          className={`flex-1 px-4 py-2 text-xs font-medium transition-colors ${
            tab === "manual"
              ? "border-b-2 border-brand-600 text-brand-600 dark:text-brand-400 dark:border-brand-400"
              : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300"
          }`}
        >
          手动输入
        </button>
      </div>

      {/* ── Page Translation Tab ────────────────────────────── */}
      {tab === "page" && (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Extracting state */}
          {extracting && (
            <div className="flex flex-col items-center justify-center gap-3 p-8 text-gray-400">
              <svg
                className="h-8 w-8 animate-spin text-brand-500"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
              <p className="text-sm">正在提取页面内容...</p>
            </div>
          )}

          {/* Extract error */}
          {extractError && !extracting && (
            <div className="flex flex-col items-center justify-center gap-4 p-8">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 dark:bg-red-950/30">
                <svg
                  className="h-6 w-6 text-red-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
              </div>
              <p className="text-center text-sm text-gray-500 dark:text-gray-400">
                {extractError}
              </p>
              <button
                onClick={() => extractContent()}
                className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-brand-700"
              >
                重新提取
              </button>
            </div>
          )}

          {/* Bilingual content */}
          {paragraphs.length > 0 && !extracting && (
            <>
              {/* Progress bar */}
              <div className="shrink-0 border-b border-gray-200 px-4 py-2 dark:border-gray-800">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="truncate font-medium text-gray-700 dark:text-gray-300">
                    {title || "页面翻译"}
                  </span>
                  <span className="shrink-0 text-gray-400">
                    {completedCount}/{totalCount} 段
                  </span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                  <div
                    className="h-full rounded-full bg-brand-500 transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Paragraph pairs (scrollable) */}
              <div
                ref={scrollContainerRef}
                className="flex-1 overflow-y-auto"
              >
                <div className="divide-y divide-gray-100 dark:divide-gray-800/50">
                  {paragraphs.map((original, i) => {
                    const translated = translations[i];
                    const isTranslating = translatingIndex === i;
                    const isPending =
                      translated === null && translatingIndex < i;

                    return (
                      <div
                        key={i}
                        className="grid grid-cols-2 gap-px bg-gray-100 dark:bg-gray-800/50"
                      >
                        {/* Original (left) */}
                        <div className="bg-white p-3 dark:bg-gray-950">
                          <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-400">
                            {original}
                          </p>
                        </div>

                        {/* Translation (right) */}
                        <div className="bg-white p-3 dark:bg-gray-950">
                          {translated ? (
                            <p className="text-xs leading-relaxed text-gray-900 dark:text-gray-100">
                              {translated}
                            </p>
                          ) : isTranslating ? (
                            <div className="flex items-center gap-1.5 text-xs text-gray-400">
                              <svg
                                className="h-3 w-3 animate-spin text-brand-500"
                                fill="none"
                                viewBox="0 0 24 24"
                              >
                                <circle
                                  className="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  strokeWidth="4"
                                />
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                                />
                              </svg>
                              翻译中...
                            </div>
                          ) : isPending ? (
                            <p className="text-xs text-gray-300 dark:text-gray-600">
                              等待翻译...
                            </p>
                          ) : (
                            <button
                              onClick={() => retryParagraph(i)}
                              className="flex items-center gap-1 text-xs text-gray-400 transition-colors hover:text-brand-500"
                            >
                              <svg
                                className="h-3 w-3"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2}
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                                />
                              </svg>
                              重试
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Bottom spacer for scroll */}
                <div className="h-4" />
              </div>
            </>
          )}

          {/* Empty state */}
          {!extracting && !extractError && paragraphs.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-4 p-8">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 dark:bg-brand-950/30">
                <svg
                  className="h-6 w-6 text-brand-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
              </div>
              <p className="text-center text-sm text-gray-400">
                点击下方按钮提取当前页面内容并翻译
              </p>
              <button
                onClick={() => extractContent()}
                className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-brand-700"
              >
                提取页面内容
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Manual Input Tab ────────────────────────────────── */}
      {tab === "manual" && (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Input area */}
          <div className="shrink-0 border-b border-gray-200 p-4 dark:border-gray-800">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="输入英文文本..."
              className="h-24 w-full resize-none rounded-lg border border-gray-200 bg-white p-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  handleManualTranslate();
                }
              }}
            />
            <button
              onClick={handleManualTranslate}
              disabled={!input.trim() || manualLoading}
              className="mt-2 w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-700 disabled:opacity-50"
            >
              {manualLoading ? "翻译中..." : "翻译 (Ctrl+Enter)"}
            </button>
          </div>

          {/* Output area */}
          <div className="flex-1 overflow-y-auto p-4">
            {manualError && (
              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600 dark:bg-red-950/30 dark:text-red-400">
                {manualError}
              </div>
            )}
            {manualLoading && !manualTranslation && (
              <div className="flex items-center gap-2 text-sm text-gray-400">
                <svg
                  className="h-4 w-4 animate-spin text-brand-500"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
                正在翻译...
              </div>
            )}
            {manualTranslation && (
              <div className="space-y-3">
                <div>
                  <p className="mb-1 text-xs font-medium text-gray-400">原文</p>
                  <p className="whitespace-pre-wrap text-sm text-gray-600 dark:text-gray-400">
                    {input}
                  </p>
                </div>
                <div className="border-t border-gray-100 pt-3 dark:border-gray-800">
                  <p className="mb-1 text-xs font-medium text-brand-600 dark:text-brand-400">
                    译文
                  </p>
                  <p className="whitespace-pre-wrap text-sm text-gray-900 dark:text-gray-100">
                    {manualTranslation}
                  </p>
                </div>
              </div>
            )}
            {!manualError && !manualLoading && !manualTranslation && (
              <p className="text-sm text-gray-300 dark:text-gray-600">
                译文将显示在此处
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
