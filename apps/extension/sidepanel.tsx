/**
 * Side panel — bilingual comparison view (P1).
 */

import { useCallback, useEffect, useRef, useState } from "react";

import "./style.css";

import type {
  BackgroundRequest,
  ExtractContentResponse,
  TranslateResponse,
} from "@/lib/messaging";

type TabMode = "page" | "manual";

const BUILD_LABEL = "v2026.07.31-2";

const ICONS = {
  translate: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
    </svg>
  ),
  refresh: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
    </svg>
  ),
  page: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  edit: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
    </svg>
  ),
  spinner: (
    <svg className="h-5 w-5 animate-spin" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  ),
  alert: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
    </svg>
  ),
  document: (
    <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  retry: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
    </svg>
  ),
  arrowRight: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
    </svg>
  ),
  check: (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  ),
};

export default function Sidebar() {
  const [tab, setTab] = useState<TabMode>("page");

  const [title, setTitle] = useState("");
  const [paragraphs, setParagraphs] = useState<string[]>([]);
  const [translations, setTranslations] = useState<(string | null)[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [translatingIndex, setTranslatingIndex] = useState(-1);
  const [autoExtracted, setAutoExtracted] = useState(false);
  const [needsConfirm, setNeedsConfirm] = useState(false);

  const [input, setInput] = useState("");
  const [manualTranslation, setManualTranslation] = useState("");
  const [manualLoading, setManualLoading] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const translateCancelRef = useRef(false);

  const extractContent = useCallback(async () => {
    setExtracting(true);
    setExtractError(null);
    setParagraphs([]);
    setTranslations([]);
    setTitle("");
    setNeedsConfirm(false);
    translateCancelRef.current = true;

    try {
      const [activeTab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!activeTab?.id) {
        setExtractError("无法获取当前标签页");
        return;
      }
      if (
        activeTab.url &&
        (activeTab.url.startsWith("chrome://") ||
          activeTab.url.startsWith("chrome-extension://") ||
          activeTab.url.startsWith("edge://"))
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
        await new Promise((r) => setTimeout(r, 800));
        response = (await chrome.tabs.sendMessage(activeTab.id, {
          type: "EXTRACT_CONTENT",
        })) as ExtractContentResponse;
      }

      if (response?.ok && response.paragraphs && response.paragraphs.length > 0) {
        setTitle(response.title || "");
        setParagraphs(response.paragraphs);
        setTranslations(new Array(response.paragraphs.length).fill(null));
        if (response.paragraphs.length > 100) {
          setNeedsConfirm(true);
        } else {
          translateCancelRef.current = false;
          translateAll(response.paragraphs);
        }
      } else {
        setExtractError(response?.error || "未能提取到页面内容");
      }
    } catch {
      setExtractError("无法连接到内容脚本，请刷新页面后重试");
    } finally {
      setExtracting(false);
    }
  }, []);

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
        }
      } catch {
        /* leave null */
      }
      setTranslations([...results]);
    }
    setTranslatingIndex(-1);
  }, []);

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
          if (response?.ok && response.translatedText) next[index] = response.translatedText;
          return next;
        });
      } catch {
        /* leave null */
      } finally {
        setTranslatingIndex(-1);
      }
    },
    [paragraphs],
  );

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

  useEffect(() => {
    if (tab === "page" && !autoExtracted && paragraphs.length === 0 && !extracting) {
      setAutoExtracted(true);
      extractContent();
    }
  }, [tab, autoExtracted, extracting, extractContent]);

  useEffect(() => {
    return () => {
      translateCancelRef.current = true;
    };
  }, []);

  const completedCount = translations.filter((t) => t !== null).length;
  const totalCount = paragraphs.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="fixed inset-0 flex flex-col bg-gray-50 text-gray-900">
      {/* Header */}
      <header className="shrink-0 border-b border-gray-200/80 bg-white px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-500/25">
              {ICONS.translate}
            </div>
            <div>
              <h1 className="text-sm font-semibold text-gray-900">AI 翻译助手</h1>
              <p className="text-[10px] text-gray-400">网页双语翻译 · {BUILD_LABEL}</p>
            </div>
          </div>
          <button
            onClick={() => extractContent()}
            disabled={extracting}
            className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-600 shadow-sm transition-all hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900 disabled:opacity-50"
            title="重新提取页面内容"
          >
            <span className={extracting ? "animate-spin" : ""}>{ICONS.refresh}</span>
            <span>刷新</span>
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="shrink-0 border-b border-gray-200/80 bg-white px-4 py-2.5">
        <div className="inline-flex rounded-xl bg-gray-100 p-1">
          <button
            onClick={() => setTab("page")}
            className={`flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-medium transition-all ${
              tab === "page"
                ? "bg-white text-brand-600 shadow-sm"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {ICONS.page}
            <span>页面翻译</span>
          </button>
          <button
            onClick={() => setTab("manual")}
            className={`flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-medium transition-all ${
              tab === "manual"
                ? "bg-white text-brand-600 shadow-sm"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {ICONS.edit}
            <span>手动输入</span>
          </button>
        </div>
      </div>

      {/* Page translation tab */}
      {tab === "page" && (
        <div className="flex flex-1 flex-col overflow-hidden">
          {extracting && (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                {ICONS.spinner}
              </div>
              <div>
                <p className="text-sm font-medium text-gray-700">正在提取页面内容</p>
                <p className="mt-1 text-xs text-gray-400">请稍候，正在分析页面正文…</p>
              </div>
            </div>
          )}

          {extractError && !extracting && (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-500">
                {ICONS.alert}
              </div>
              <div>
                <p className="text-sm font-medium text-gray-700">提取失败</p>
                <p className="mt-1 max-w-[240px] text-xs text-gray-500">{extractError}</p>
              </div>
              <button
                onClick={() => extractContent()}
                className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-5 py-2 text-xs font-medium text-white shadow-md shadow-brand-500/20 transition-all hover:bg-brand-700 active:scale-[0.98]"
              >
                {ICONS.retry}
                <span>重新提取</span>
              </button>
            </div>
          )}

          {paragraphs.length > 0 && !extracting && (
            <>
              <div className="sticky top-0 z-10 shrink-0 border-b border-gray-200/80 bg-white/95 px-4 py-3 backdrop-blur">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="truncate text-xs font-medium text-gray-700" title={title || "页面翻译"}>
                    {title || "页面翻译"}
                  </span>
                  <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-semibold text-brand-600">
                    {completedCount}/{totalCount} 段
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-600 transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                {needsConfirm && (
                  <div className="mt-3 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-800 sm:flex-row sm:items-center sm:justify-between">
                    <span>本页内容较多（{totalCount} 段），确认开始翻译？</span>
                    <button
                      onClick={() => {
                        setNeedsConfirm(false);
                        translateCancelRef.current = false;
                        translateAll(paragraphs);
                      }}
                      className="rounded-lg bg-brand-600 px-3 py-1.5 font-medium text-white transition-colors hover:bg-brand-700"
                    >
                      开始翻译
                    </button>
                  </div>
                )}
              </div>

              <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">
                <div className="divide-y divide-gray-100">
                  {paragraphs.map((original, i) => {
                    const translated = translations[i];
                    const isTranslating = translatingIndex === i;
                    const isPending = translated === null && translatingIndex < i;
                    return (
                      <div key={i} className="grid grid-cols-2 gap-px bg-gray-100">
                        <div className="bg-white p-4">
                          <p className="text-[13px] leading-relaxed text-gray-700">{original}</p>
                        </div>
                        <div className="bg-white p-4">
                          {translated ? (
                            <p className="text-[13px] leading-relaxed text-gray-900">{translated}</p>
                          ) : isTranslating ? (
                            <div className="flex items-center gap-2 text-xs text-gray-400">
                              <span className="text-brand-500">{ICONS.spinner}</span>
                              <span>翻译中…</span>
                            </div>
                          ) : isPending ? (
                            <p className="text-xs text-gray-300">等待翻译…</p>
                          ) : (
                            <button
                              onClick={() => retryParagraph(i)}
                              className="flex items-center gap-1 text-xs text-gray-400 transition-colors hover:text-brand-600"
                            >
                              {ICONS.retry}
                              <span>重试</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="h-6" />
              </div>
            </>
          )}

          {!extracting && !extractError && paragraphs.length === 0 && (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-500">
                {ICONS.document}
              </div>
              <div>
                <p className="text-sm font-medium text-gray-700">开始整页翻译</p>
                <p className="mt-1 text-xs text-gray-400">点击下方按钮提取当前页面内容并翻译</p>
              </div>
              <button
                onClick={() => extractContent()}
                className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-6 py-2.5 text-xs font-medium text-white shadow-md shadow-brand-500/20 transition-all hover:bg-brand-700 active:scale-[0.98]"
              >
                {ICONS.arrowRight}
                <span>提取页面内容</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Manual input tab */}
      {tab === "manual" && (
        <div className="flex flex-1 flex-col overflow-hidden p-4">
          <div className="shrink-0 rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm">
            <label className="mb-2 block text-xs font-semibold text-gray-700">输入文本</label>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="在此输入或粘贴要翻译的文本…"
              className="h-28 w-full resize-none rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-900 placeholder:text-gray-400 transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") handleManualTranslate();
              }}
            />
            <button
              onClick={handleManualTranslate}
              disabled={!input.trim() || manualLoading}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white shadow-md shadow-brand-500/20 transition-all hover:bg-brand-700 active:scale-[0.98] disabled:opacity-50"
            >
              {manualLoading ? (
                <>
                  {ICONS.spinner}
                  <span>翻译中…</span>
                </>
              ) : (
                <>
                  {ICONS.translate}
                  <span>翻译</span>
                  <span className="rounded-md bg-white/20 px-1.5 py-0.5 text-[10px]">Ctrl+Enter</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-4 flex-1 overflow-y-auto rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm">
            {manualError && (
              <div className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-600">
                {ICONS.alert}
                <span>{manualError}</span>
              </div>
            )}

            {manualLoading && !manualTranslation && (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                {ICONS.spinner}
                <span>正在翻译…</span>
              </div>
            )}

            {manualTranslation && (
              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-gray-400">
                    {ICONS.page}
                    <span>原文</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-700">{input}</p>
                </div>
                <div className="border-t border-gray-100 pt-4">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-brand-600">
                    {ICONS.check}
                    <span>译文</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-900">{manualTranslation}</p>
                </div>
              </div>
            )}

            {!manualError && !manualLoading && !manualTranslation && (
              <div className="flex h-full flex-col items-center justify-center text-center text-gray-400">
                <span className="text-brand-200">{ICONS.translate}</span>
                <p className="mt-2 text-sm">译文将显示在此处</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
