/**
 * Background service worker — message router + sidebar control.
 *
 * MV3 constraints:
 * - Service workers are ephemeral (can be killed when idle)
 * - Cannot maintain SSE long connections
 * - This is the ONLY place that makes network requests to the backend
 *
 * Responsibilities:
 * 1. Listen for messages from content scripts and sidebar
 * 2. Call the backend API and return results
 * 3. Open side panel on icon click or keyboard shortcut
 */

import { checkHealth, translateText } from "@/lib/api";
import type { BackgroundRequest, BackgroundResponse } from "@/lib/messaging";

// ── Side Panel: open on extension icon click ───────────────────
// When a popup (default_popup) is configured, it takes precedence
// and openPanelOnActionClick is ignored. But if no popup is set,
// this ensures the icon click opens the sidebar.
chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({
      openPanelOnActionClick: true,
    });
  }
  // Create the right-click "translate selection" context menu entry
  chrome.contextMenus?.create({
    id: "ai-translate",
    title: "用 AI 翻译选中内容",
    contexts: ["selection"],
  });
});

chrome.contextMenus?.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "ai-translate" && tab?.id !== undefined) {
    chrome.tabs.sendMessage(tab.id, { type: "TRANSLATE_SELECTION" });
  }
});

// ── Keyboard shortcut: Ctrl+Shift+L opens sidebar ──────────────
chrome.commands?.onCommand.addListener(async (command) => {
  if (command === "open-sidebar") {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.windowId !== undefined) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
    }
  }
});

// ── Message handler ────────────────────────────────────────────
chrome.runtime.onMessage.addListener(
  (message: BackgroundRequest, _sender, sendResponse) => {
    handleRequest(message)
      .then(sendResponse)
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : "Unknown error",
        } as BackgroundResponse);
      });

    // Return true to keep the message channel open for async response
    return true;
  },
);

async function handleRequest(
  message: BackgroundRequest,
): Promise<BackgroundResponse> {
  switch (message.type) {
    case "TRANSLATE": {
      try {
        const result = await translateText(
          message.text,
          message.sourceLang,
          message.targetLang,
          message.glossary,
        );
        return {
          ok: true,
          translatedText: result.translatedText,
          detectedLang: result.detectedLang,
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "翻译失败",
        };
      }
    }

    case "HEALTH_CHECK": {
      try {
        const result = await checkHealth();
        return { ok: true, status: result.status };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "后端不可达",
        };
      }
    }

    default:
      return { ok: false, error: "Unknown message type" };
  }
}
