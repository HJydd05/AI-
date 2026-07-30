/**
 * Background service worker — message router.
 *
 * MV3 constraint: service workers are ephemeral. This script:
 * 1. Listens for messages from content scripts and sidebar
 * 2. Calls the backend API (the only place that makes network requests)
 * 3. Returns results to the caller
 *
 * Plasmo auto-registers this as the background script.
 */

import { Messaging } from "@plasmohq/messaging";

import { checkHealth, translateText } from "@/lib/api";
import type { BackgroundRequest, BackgroundResponse } from "@/lib/messaging";

const handler: Messaging.Handler<BackgroundRequest, BackgroundResponse> = async (req) => {
  if (!req.body) {
    return { ok: false, error: "No request body" } as BackgroundResponse;
  }

  switch (req.body.type) {
    case "TRANSLATE": {
      try {
        const result = await translateText(
          req.body.text,
          req.body.sourceLang,
          req.body.targetLang,
          req.body.glossary,
        );
        return {
          ok: true,
          translatedText: result.translatedText,
          detectedLang: result.detectedLang,
        } as BackgroundResponse;
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "翻译失败",
        } as BackgroundResponse;
      }
    }

    case "HEALTH_CHECK": {
      try {
        const result = await checkHealth();
        return { ok: true, status: result.status } as BackgroundResponse;
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "后端不可达",
        } as BackgroundResponse;
      }
    }

    default:
      return { ok: false, error: "Unknown message type" } as BackgroundResponse;
  }
};

export default handler;

// Keep service worker alive during active translation (MV3 best practice)
self.addEventListener("message", (event) => {
  if (event.data?.type === "KEEP_ALIVE") {
    event.preventDefault();
  }
});
