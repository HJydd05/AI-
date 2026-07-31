/**
 * Content script — select-to-translate.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Readability } from "@mozilla/readability";

import "../style.css";
import cssText from "raw:../style.css";

// Plasmo CSUI style-injection contract: without this, injectAnchor() in
// @plasmo-static-common/csui skips the style block (Mount.getStyle is never a function)
// and the popup renders as unstyled native elements.
export const getSfcStyleContent = () => cssText;

export const getStyle = ({ sfcStyleContent }: { sfcStyleContent: string }) => {
  const element = document.createElement("style");
  element.textContent = sfcStyleContent;
  return element;
};

export const getLayout = ({ children }: { children: React.ReactNode }) => {
  const host = React.useRef<HTMLDivElement | null>(null);
  if (host.current === null) {
    const el = document.createElement("div");
    el.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = cssText;
    el.shadowRoot!.appendChild(style);
    host.current = el;
  }
  return host.current!;
};

import type {
  BackgroundRequest,
  ExtractContentResponse,
  TranslateResponse,
} from "@/lib/messaging";

export const config = {
  matches: ["<all_urls>"],
  run_at: "document_idle",
};

const BUILD_LABEL = "v2026.07.31-2";

async function extractPageContent(): Promise<ExtractContentResponse> {
  try {
    const documentClone = document.cloneNode(true) as Document;
    const article = new Readability(documentClone, {
      charThreshold: 100,
      keepClasses: false,
    }).parse();

    let paragraphs: string[] = [];
    const title: string = article?.title || document.title || "";

    if (article?.content) {
      const container = document.createElement("div");
      container.innerHTML = article.content;
      paragraphs = Array.from(container.querySelectorAll("p, h1, h2, h3"))
        .map((el) => el.textContent?.trim() || "")
        .filter((text) => text.length >= 20);
    }

    if (paragraphs.length === 0) {
      paragraphs = Array.from(document.querySelectorAll("article p, main p, p"))
        .map((p) => p.textContent?.trim() || "")
        .filter((text) => text.length >= 20);
    }

    if (paragraphs.length === 0) {
      const bodyText = (document.body?.innerText || "")
        .split(/\n+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 20);
      paragraphs = bodyText;
    }

    paragraphs = paragraphs.filter(
      (text, i) => i === 0 || text !== paragraphs[i - 1],
    );

    if (paragraphs.length > 200) {
      paragraphs = paragraphs.slice(0, 200);
    }

    if (paragraphs.length === 0) {
      return { ok: false, error: "未能提取到页面正文内容" };
    }

    return { ok: true, title, paragraphs };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "内容提取失败",
    };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "EXTRACT_CONTENT") {
    extractPageContent().then(sendResponse);
    return true;
  }
  if (message?.type === "TRANSLATE_SELECTION") {
    const sel = (window.getSelection()?.toString() || "").trim();
    if (sel) {
      window.dispatchEvent(
        new CustomEvent("ai-translate-request", { detail: sel }),
      );
    }
    return false;
  }
  return false;
});

const ICONS = {
  translate: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
    </svg>
  ),
  close: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
  copy: (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
    </svg>
  ),
  check: (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  ),
  spinner: (
    <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  ),
  refresh: (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
    </svg>
  ),
  settings: (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export default function SelectionTranslate() {
  const [anchor, setAnchor] = useState<{ top: number; left: number } | null>(null);
  const [selectedText, setSelectedText] = useState("");
  const [translation, setTranslation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCard, setShowCard] = useState(false);
  const [autoTranslate, setAutoTranslate] = useState(true);
  const [copied, setCopied] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const currentTextRef = useRef("");

  useEffect(() => {
    chrome.storage.local.get("autoTranslate", (r) => {
      setAutoTranslate(r.autoTranslate !== false);
    });
  }, []);

  const persistAuto = useCallback((value: boolean) => {
    setAutoTranslate(value);
    chrome.storage.local.set({ autoTranslate: value });
  }, []);

  const doTranslate = useCallback(async (text: string) => {
    setLoading(true);
    setError(null);
    setTranslation("");
    currentTextRef.current = text;
    try {
      const response = (await chrome.runtime.sendMessage({
        type: "TRANSLATE",
        text,
        sourceLang: "auto",
        targetLang: "zh",
      } as BackgroundRequest)) as TranslateResponse;

      if (currentTextRef.current !== text) return;

      if (response.ok && response.translatedText) {
        setTranslation(response.translatedText);
      } else {
        setError(response.error || "翻译失败");
      }
    } catch {
      setError("无法连接翻译服务");
    } finally {
      if (currentTextRef.current === text) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const text = (e as CustomEvent).detail as string;
      if (typeof text === "string" && text) {
        setSelectedText(text);
        const sel = window.getSelection();
        const rect = sel?.getRangeAt(0)?.getBoundingClientRect();
        if (rect) {
          setAnchor({ top: rect.bottom + 10, left: rect.right - 140 });
        }
        setShowCard(true);
        void doTranslate(text);
      }
    };
    window.addEventListener("ai-translate-request", handler);
    return () => window.removeEventListener("ai-translate-request", handler);
  }, [doTranslate]);

  const handleSelection = useCallback(() => {
    const sel = window.getSelection();
    const text = sel?.toString().trim() || "";
    if (text.length < 2 || text.length > 2000) return;
    const range = sel?.getRangeAt(0);
    if (!range) return;
    const rect = range.getBoundingClientRect();
    setSelectedText(text);
    setAnchor({ top: rect.bottom + 10, left: rect.right - 140 });
    setShowCard(autoTranslate);
    if (autoTranslate) {
      void doTranslate(text);
    }
  }, [autoTranslate, doTranslate]);

  useEffect(() => {
    const onSel = () => handleSelection();
    document.addEventListener("mouseup", onSel);
    document.addEventListener("touchend", onSel);
    return () => {
      document.removeEventListener("mouseup", onSel);
      document.removeEventListener("touchend", onSel);
    };
  }, [handleSelection]);

  const copy = useCallback(async () => {
    if (!translation) return;
    try {
      await navigator.clipboard.writeText(translation);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = translation;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        /* ignore */
      }
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [translation]);

  const close = useCallback(() => {
    setAnchor(null);
    setShowCard(false);
    setTranslation("");
    setError(null);
    setLoading(false);
    setCopied(false);
    setShowSettings(false);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest(".ai-translate-float")) {
        close();
      }
    };
    if (anchor) {
      document.addEventListener("mousedown", onClickOutside);
    }
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [anchor, close]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, [close]);

  if (!anchor) return null;

  const left = clamp(anchor.left, 12, window.innerWidth - 316);

  return (
    <div
      style={{
        position: "fixed",
        top: anchor.top,
        left,
        zIndex: 2147483647,
      }}
      className="ai-translate-float plasmo-csui animate-fade-in"
    >
      {!showCard ? (
        <button
          onClick={() => {
            setShowCard(true);
            void doTranslate(selectedText);
          }}
          className="group flex items-center gap-1.5 rounded-full border border-gray-200/80 bg-white/95 px-3.5 py-2 text-sm font-medium text-brand-600 shadow-lg shadow-black/5 ring-1 ring-black/5 backdrop-blur transition-all hover:scale-105 hover:bg-white hover:shadow-xl"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white">
            {ICONS.translate}
          </span>
          <span>翻译</span>
        </button>
      ) : (
        <div className="w-[300px] overflow-hidden rounded-2xl border border-gray-200/80 bg-white/95 shadow-2xl shadow-black/10 ring-1 ring-black/5 backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand-600 text-white">
                {ICONS.translate}
              </span>
              <span>AI 翻译</span>
              <span className="rounded bg-gray-100 px-1 py-0.5 text-[9px] font-medium text-gray-400">{BUILD_LABEL}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setShowSettings((s) => !s)}
                className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
                title="设置"
              >
                {ICONS.settings}
              </button>
              <button
                onClick={close}
                className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
                title="关闭"
              >
                {ICONS.close}
              </button>
            </div>
          </div>

          {showSettings && (
            <div className="border-b border-gray-100 bg-gray-50/80 px-4 py-3">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-sm text-gray-700">选中后自动翻译</span>
                <button
                  onClick={() => persistAuto(!autoTranslate)}
                  className={`relative h-5 w-9 rounded-full transition-colors ${autoTranslate ? "bg-brand-600" : "bg-gray-300"}`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${autoTranslate ? "translate-x-4" : "translate-x-0.5"}`}
                  />
                </button>
              </label>
              <p className="mt-1 text-xs text-gray-400">
                关闭后，选中文字需点击浮窗或右键菜单触发翻译。
              </p>
            </div>
          )}

          <div className="max-h-[360px] overflow-y-auto p-4">
            <div className="mb-3">
              <p className="mb-1 text-xs font-medium text-gray-400">原文</p>
              <p className="text-sm leading-relaxed text-gray-700">{selectedText}</p>
            </div>

            <div className="border-t border-gray-100 pt-3">
              <div className="mb-1 flex items-center justify-between">
                <p className="text-xs font-medium text-brand-600">译文</p>
                {translation && !loading && !error && (
                  <button
                    onClick={copy}
                    className="flex items-center gap-1 text-xs text-gray-400 transition-colors hover:text-brand-600"
                  >
                    {copied ? ICONS.check : ICONS.copy}
                    <span>{copied ? "已复制" : "复制"}</span>
                  </button>
                )}
              </div>

              {loading && (
                <div className="flex items-center gap-2 py-2 text-sm text-gray-500">
                  {ICONS.spinner}
                  <span>翻译中…</span>
                </div>
              )}

              {error && !loading && (
                <div className="rounded-lg bg-red-50 px-3 py-2">
                  <p className="text-sm text-red-600">{error}</p>
                  <button
                    onClick={() => doTranslate(selectedText)}
                    className="mt-2 flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-medium text-red-600 shadow-sm ring-1 ring-red-100 transition-colors hover:bg-red-50"
                  >
                    {ICONS.refresh}
                    <span>重试</span>
                  </button>
                </div>
              )}

              {translation && !loading && !error && (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-900">
                  {translation}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
