/**
 * Extension popup — quick settings, status, and sidebar launcher.
 *
 * Shows backend connection status, allows the user to configure
 * the API base URL, and provides a button to open the sidebar.
 */

import { useEffect, useState } from "react";
import { Storage } from "@plasmohq/storage";

import type { BackgroundRequest, BackgroundResponse } from "@/lib/messaging";

const storage = new Storage();

export default function Popup() {
  const [apiBase, setApiBase] = useState("");
  const [healthStatus, setHealthStatus] = useState<"checking" | "ok" | "fail">(
    "checking",
  );
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    storage.get("api_base_url").then((url) => {
      setApiBase(url || "http://localhost:8000");
    });

    // Check backend health
    chrome.runtime
      .sendMessage({ type: "HEALTH_CHECK" } as BackgroundRequest)
      .then((res: BackgroundResponse) => {
        setHealthStatus(res.ok ? "ok" : "fail");
      })
      .catch(() => setHealthStatus("fail"));
  }, []);

  const handleSave = () => {
    storage.set("api_base_url", apiBase);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const openSidebar = async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.windowId !== undefined) {
        await chrome.sidePanel.open({ windowId: tab.windowId });
        window.close();
      }
    } catch {
      // Fallback: open via keyboard shortcut hint
      console.error("Failed to open sidebar");
    }
  };

  return (
    <div className="w-72 bg-white p-4 dark:bg-gray-950">
      <h1 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
        <svg
          className="h-5 w-5 text-brand-600"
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

      {/* Open sidebar button */}
      <button
        onClick={openSidebar}
        className="mb-4 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-700"
      >
        <svg
          className="h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
        打开侧边栏
        <kbd className="ml-1 rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-normal">
          Ctrl+Shift+L
        </kbd>
      </button>

      {/* Health status */}
      <div className="mb-4 flex items-center gap-2 text-xs">
        <span
          className={`h-2 w-2 rounded-full ${
            healthStatus === "ok"
              ? "bg-green-500"
              : healthStatus === "fail"
                ? "bg-red-500"
                : "animate-pulse bg-yellow-500"
          }`}
        />
        <span className="text-gray-500 dark:text-gray-400">
          {healthStatus === "ok"
            ? "后端已连接"
            : healthStatus === "fail"
              ? "后端未连接"
              : "检查中..."}
        </span>
      </div>

      {/* API URL setting */}
      <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400">
        后端 API 地址
      </label>
      <input
        type="text"
        value={apiBase}
        onChange={(e) => setApiBase(e.target.value)}
        className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
        placeholder="http://localhost:8000"
      />
      <button
        onClick={handleSave}
        className="mt-2 w-full rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700"
      >
        {saved ? "已保存" : "保存"}
      </button>

      {/* Usage tips */}
      <div className="mt-4 border-t border-gray-100 pt-3 dark:border-gray-800">
        <p className="text-xs leading-relaxed text-gray-400">
          划词翻译：在任意网页选中英文文本，自动弹出翻译浮层。
        </p>
        <p className="mt-1 text-xs leading-relaxed text-gray-400">
          页面翻译：打开侧边栏，自动提取并翻译当前页面。
        </p>
      </div>
    </div>
  );
}
