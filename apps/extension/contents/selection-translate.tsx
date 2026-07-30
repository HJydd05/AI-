/**
 * Content script — text selection popup.
 *
 * Detects when the user selects text on any page, shows a small floating
 * popup with the translation. Uses Plasmo's content script UI pattern.
 *
 * Plasmo convention: files in contents/ with default export become
 * content script UIs. The `getConfig` export controls matching rules.
 */

import { useEffect, useState } from "react";

import type { BackgroundRequest, BackgroundResponse } from "@/lib/messaging";

// ── Plasmo config ───────────────────────────────────────────────
export const config = {
  matches: ["<all_urls>"],
  runAt: "document_idle",
};

// ── Component ───────────────────────────────────────────────────

export default function SelectionTranslate() {
  const [selectedText, setSelectedText] = useState("");
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [visible, setVisible] = useState(false);
  const [translation, setTranslation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Listen for text selection
  useEffect(() => {
    const handleSelection = () => {
      const selection = window.getSelection();
      const text = selection?.toString().trim() || "";

      if (text.length < 2 || text.length > 5000) {
        setVisible(false);
        return;
      }

      // Get selection position
      const range = selection?.getRangeAt(0);
      const rect = range?.getBoundingClientRect();

      if (rect) {
        setPosition({
          x: rect.left + window.scrollX,
          y: rect.bottom + window.scrollY + 8,
        });
        setSelectedText(text);
        setVisible(true);
        translate(text);
      }
    };

    document.addEventListener("mouseup", handleSelection);
    return () => document.removeEventListener("mouseup", handleSelection);
  }, []);

  // Close on Escape or click outside
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setVisible(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest("#ai-translate-popup")) {
        setVisible(false);
      }
    };

    document.addEventListener("keydown", handleEscape);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const translate = async (text: string) => {
    setLoading(true);
    setError(null);
    setTranslation("");

    try {
      const response = await chrome.runtime.sendMessage({
        type: "TRANSLATE",
        text,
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

  if (!visible) return null;

  return (
    <div
      id="ai-translate-popup"
      style={{
        position: "absolute",
        left: `${position.x}px`,
        top: `${position.y}px`,
        zIndex: 2147483647,
        maxWidth: "400px",
      }}
      className="plasmo-csui"
    >
      <div className="glass-card p-4 text-sm">
        {/* Header */}
        <div className="mb-2 flex items-center gap-2 text-xs text-gray-400">
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
          </svg>
          AI 翻译
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex items-center gap-2 text-gray-400">
            <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            翻译中...
          </div>
        )}

        {/* Error */}
        {error && <p className="text-red-500">{error}</p>}

        {/* Result */}
        {translation && (
          <p className="whitespace-pre-wrap text-gray-800 dark:text-gray-200">
            {translation}
          </p>
        )}

        {/* Source text preview */}
        {!loading && !error && translation && (
          <div className="mt-2 border-t border-gray-100 pt-2 text-xs text-gray-400 dark:border-gray-700">
            {selectedText.slice(0, 100)}
            {selectedText.length > 100 ? "..." : ""}
          </div>
        )}
      </div>
    </div>
  );
}
