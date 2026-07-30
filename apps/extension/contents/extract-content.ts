/**
 * Content script — page content extraction (P1).
 *
 * Runs on all pages. Listens for EXTRACT_CONTENT messages from the sidebar,
 * uses @mozilla/readability to extract the main article, splits into paragraphs,
 * and returns them for bilingual translation.
 *
 * This is a plain content script (no UI) — it only runs code and handles messages.
 */

import { Readability } from "@mozilla/readability";

import type { ExtractContentRequest, ExtractContentResponse } from "@/lib/messaging";

// ── Plasmo config ───────────────────────────────────────────────
export const config = {
  matches: ["<all_urls>"],
  runAt: "document_idle",
};

// ── Extraction logic ────────────────────────────────────────────

/**
 * Extract page content using Readability and split into paragraphs.
 * Falls back to raw <p> tags if Readability fails.
 */
function extractContent(): ExtractContentResponse {
  try {
    // Clone the document so Readability doesn't modify the original
    const documentClone = document.cloneNode(true) as Document;
    const article = new Readability(documentClone, {
      charThreshold: 100,
      keepClasses: false,
    }).parse();

    let paragraphs: string[] = [];
    let title: string = article?.title || document.title || "";

    // Primary: parse Readability's HTML output for <p> elements
    if (article?.content) {
      const container = document.createElement("div");
      container.innerHTML = article.content;
      paragraphs = Array.from(container.querySelectorAll("p, h1, h2, h3"))
        .map((el) => el.textContent?.trim() || "")
        .filter((text) => text.length >= 20); // Filter out short snippets
    }

    // Fallback: if Readability didn't find enough, grab page <p> tags directly
    if (paragraphs.length === 0) {
      paragraphs = Array.from(document.querySelectorAll("article p, main p, p"))
        .map((p) => p.textContent?.trim() || "")
        .filter((text) => text.length >= 20);
    }

    // Deduplicate consecutive identical paragraphs
    paragraphs = paragraphs.filter(
      (text, i) => i === 0 || text !== paragraphs[i - 1],
    );

    // Limit to 200 paragraphs to avoid overwhelming the translation API
    if (paragraphs.length > 200) {
      paragraphs = paragraphs.slice(0, 200);
    }

    if (paragraphs.length === 0) {
      return {
        ok: false,
        error: "未能提取到页面正文内容",
      };
    }

    return {
      ok: true,
      title,
      paragraphs,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "内容提取失败",
    };
  }
}

// ── Message listener ────────────────────────────────────────────
chrome.runtime.onMessage.addListener(
  (message: ExtractContentRequest, _sender, sendResponse) => {
    if (message?.type === "EXTRACT_CONTENT") {
      const result = extractContent();
      sendResponse(result);
      return true; // Keep channel open
    }
  },
);
