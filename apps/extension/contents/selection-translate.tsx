/**
 * Content script — text selection popup (P0).
 *
 * Detects when the user selects text on any page, shows a floating
 * popup with the translation after a 300ms debounce.
 *
 * Features:
 * - 300ms debounce on selection
 * - Fixed positioning with viewport edge avoidance
 * - Shows above selection when space below is insufficient
 * - Fade in/out animation (150ms)
 * - Loading spinner during translation
 * - Error message + retry button on failure
 * - Click translation to copy
 * - Esc key or click outside to close
 * - Dark semi-transparent glass background
 * - Max width 400px, scrollable content
 * - Does not disturb page selection or context menu
 */

import { useCallback, useEffect, useRef, useState } from "react";

import type { BackgroundRequest, TranslateResponse } from "@/lib/messaging";

// ── Plasmo config ───────────────────────────────────────────────
export const config = {
  matches: ["<all_urls>"],
  runAt: "document_idle",
};

// ── Constants ───────────────────────────────────────────────────
const POPUP_WIDTH = 400;
const POPUP_MAX_HEIGHT = 320;
const GAP = 8;
const DEBOUNCE_MS = 300;
const FADE_MS = 150;
const MIN_TEXT_LEN = 2;
const MAX_TEXT_LEN = 500;

// ── Component ───────────────────────────────────────────────────
export default function SelectionTranslate() {
  const [visible, setVisible] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [fadeIn, setFadeIn] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const [selectedText, setSelectedText] = useState("");
  const [translation, setTranslation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeOutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copiedRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentTextRef = useRef("");

  // ── Close popup with fade-out animation ──────────────────────
  const closePopup = useCallback(() => {
    if (!visible || fadingOut) return;
    setFadingOut(true);
    setFadeIn(false);
    if (fadeOutRef.current) clearTimeout(fadeOutRef.current);
    fadeOutRef.current = setTimeout(() => {
      setVisible(false);
      setFadingOut(false);
      setTranslation("");
      setError(null);
      setLoading(false);
      setCopied(false);
      currentTextRef.current = "";
    }, FADE_MS);
  }, [visible, fadingOut]);

  // ── Translate text via background ────────────────────────────
  const translate = useCallback(async (text: string) => {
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

      // Ignore stale responses (user selected different text)
      if (currentTextRef.current !== text) return;

      if (response.ok && response.translatedText) {
        setTranslation(response.translatedText);
      } else {
        setError(response.error || "翻译失败");
      }
    } catch {
      if (currentTextRef.current !== text) return;
      setError("无法连接翻译服务");
    } finally {
      if (currentTextRef.current === text) {
        setLoading(false);
      }
    }
  }, []);

  // ── Copy translation to clipboard ────────────────────────────
  const handleCopy = useCallback(async () => {
    if (!translation) return;
    try {
      await navigator.clipboard.writeText(translation);
    } catch {
      // Fallback: execCommand copy
      const textarea = document.createElement("textarea");
      textarea.value = translation;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
      } catch {
        // ignore
      }
      document.body.removeChild(textarea);
    }
    setCopied(true);
    if (copiedRef.current) clearTimeout(copiedRef.current);
    copiedRef.current = setTimeout(() => setCopied(false), 2000);
  }, [translation]);

  // ── Calculate position with viewport edge avoidance ──────────
  const calculatePosition = (rect: DOMRect) => {
    let top = rect.bottom + GAP;
    let left = rect.left;

    // If not enough space below, show above
    if (top + POPUP_MAX_HEIGHT > window.innerHeight) {
      const aboveTop = rect.top - POPUP_MAX_HEIGHT - GAP;
      if (aboveTop > 0) {
        top = aboveTop;
      } else {
        // Not enough space either way — clamp to viewport top
        top = Math.max(GAP, window.innerHeight - POPUP_MAX_HEIGHT - GAP);
      }
    }

    // Horizontal: ensure popup doesn't go off right edge
    if (left + POPUP_WIDTH > window.innerWidth - GAP) {
      left = window.innerWidth - POPUP_WIDTH - GAP;
    }
    left = Math.max(GAP, left);

    return { top, left };
  };

  // ── Trigger fade-in on next frame after becoming visible ─────
  useEffect(() => {
    if (visible && !fadingOut) {
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => setFadeIn(true));
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setFadeIn(false);
    }
  }, [visible, fadingOut]);

  // ── Listen for text selection (debounced 300ms) ──────────────
  useEffect(() => {
    const handleSelection = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        const selection = window.getSelection();
        const text = selection?.toString().trim() || "";

        // Text length check: > 1 char and < 500 chars
        if (text.length < MIN_TEXT_LEN || text.length > MAX_TEXT_LEN) {
          closePopup();
          return;
        }

        const range = selection?.getRangeAt(0);
        if (!range) {
          closePopup();
          return;
        }
        const rect = range.getBoundingClientRect();
        if (!rect || (rect.width === 0 && rect.height === 0)) {
          closePopup();
          return;
        }

        // Clear any pending fade-out
        if (fadeOutRef.current) {
          clearTimeout(fadeOutRef.current);
          setFadingOut(false);
        }

        setSelectedText(text);
        setPosition(calculatePosition(rect));
        setVisible(true);
        translate(text);
      }, DEBOUNCE_MS);
    };

    document.addEventListener("mouseup", handleSelection);
    document.addEventListener("touchend", handleSelection);
    return () => {
      document.removeEventListener("mouseup", handleSelection);
      document.removeEventListener("touchend", handleSelection);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (fadeOutRef.current) clearTimeout(fadeOutRef.current);
      if (copiedRef.current) clearTimeout(copiedRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closePopup, translate]);

  // ── Close on Escape or click outside ─────────────────────────
  useEffect(() => {
    if (!visible) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        closePopup();
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const popup = document.getElementById("ai-translate-popup");
      if (popup && !popup.contains(target)) {
        closePopup();
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);
    document.addEventListener("mousedown", handleMouseDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      document.removeEventListener("mousedown", handleMouseDown);
    };
  }, [visible, closePopup]);

  // Don't render if completely hidden
  if (!visible && !fadingOut) return null;

  // Determine opacity for fade in/out
  const opacity = fadingOut ? 0 : fadeIn ? 1 : 0;

  return (
    <div
      id="ai-translate-popup"
      style={{
        position: "fixed",
        top: `${position.top}px`,
        left: `${position.left}px`,
        zIndex: 2147483647,
        width: `${POPUP_WIDTH}px`,
        maxWidth: `calc(100vw - ${GAP * 2}px)`,
        opacity,
        transition: `opacity ${FADE_MS}ms ease-in-out`,
        pointerEvents: fadingOut ? "none" : "auto",
      }}
      className="plasmo-csui"
      onMouseDown={(e) => {
        // Prevent clearing page selection when interacting with popup
        e.preventDefault();
      }}
    >
      <div
        className="overflow-hidden rounded-xl border border-white/10 bg-gray-900/95 shadow-2xl backdrop-blur-md"
        style={{ maxHeight: `${POPUP_MAX_HEIGHT}px` }}
      >
        {/* ── Header ─────────────────────────────────────────── */}
        <div className="flex items-center justify-between border-b border-white/5 px-4 py-2.5">
          <div className="flex items-center gap-1.5 text-xs text-gray-400">
            <svg
              className="h-3.5 w-3.5 text-blue-400"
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
            <span>AI 翻译</span>
          </div>
          <button
            onClick={closePopup}
            className="text-gray-500 transition-colors hover:text-gray-300"
            title="关闭"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* ── Content area (scrollable) ─────────────────────── */}
        <div
          className="overflow-y-auto px-4 py-3"
          style={{ maxHeight: `${POPUP_MAX_HEIGHT - 44}px` }}
        >
          {/* Original text (top) */}
          <div className="mb-2.5">
            <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-gray-500">
              原文
            </p>
            <p className="text-xs leading-relaxed text-gray-400">
              {selectedText.length > 200
                ? `${selectedText.slice(0, 200)}...`
                : selectedText}
            </p>
          </div>

          {/* Divider */}
          <div className="mb-2.5 border-t border-white/5" />

          {/* Translation area */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <p className="text-[10px] font-medium uppercase tracking-wide text-blue-400">
                译文
              </p>
              {translation && !loading && !error && (
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1 text-[10px] text-gray-500 transition-colors hover:text-gray-300"
                  title="点击复制译文"
                >
                  {copied ? (
                    <>
                      <svg
                        className="h-3 w-3 text-green-400"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                      <span className="text-green-400">已复制</span>
                    </>
                  ) : (
                    <>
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
                          d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                        />
                      </svg>
                      <span>复制</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Loading state */}
            {loading && (
              <div className="flex items-center gap-2 py-2 text-sm text-gray-400">
                <svg
                  className="h-4 w-4 animate-spin text-blue-400"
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
                <span>翻译中...</span>
              </div>
            )}

            {/* Error state with retry */}
            {error && !loading && (
              <div className="py-2">
                <p className="mb-2 text-sm text-red-400">{error}</p>
                <button
                  onClick={() => translate(currentTextRef.current)}
                  className="flex items-center gap-1.5 rounded-md bg-white/5 px-3 py-1.5 text-xs text-gray-300 transition-colors hover:bg-white/10"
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
              </div>
            )}

            {/* Translation result (click to copy) */}
            {translation && !loading && !error && (
              <p
                onClick={handleCopy}
                className="cursor-pointer whitespace-pre-wrap text-sm leading-relaxed text-gray-100 transition-colors hover:text-white"
                title="点击复制"
              >
                {translation}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
