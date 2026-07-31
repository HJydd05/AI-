import { useEffect, useState } from "react";

import "./style.css";

const BUILD_LABEL = "v2026.07.31-2";

const ICONS = {
  translate: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
    </svg>
  ),
  info: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
};

export default function OptionsPage() {
  const [autoTranslate, setAutoTranslate] = useState(true);

  useEffect(() => {
    chrome.storage.local.get("autoTranslate", (r) => {
      setAutoTranslate(r.autoTranslate !== false);
    });
  }, []);

  const onChange = (value: boolean) => {
    setAutoTranslate(value);
    chrome.storage.local.set({ autoTranslate: value });
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xl shadow-black/5">
        <div className="border-b border-gray-100 bg-gradient-to-r from-brand-600 to-brand-500 px-6 py-6 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
              {ICONS.translate}
            </div>
            <div>
              <h1 className="text-lg font-semibold">AI 翻译助手</h1>
              <p className="text-xs text-white/80">浏览器插件设置 · {BUILD_LABEL}</p>
            </div>
          </div>
        </div>

        <div className="px-6 py-6">
          <label className="flex cursor-pointer items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-900">选中后自动翻译</p>
              <p className="mt-0.5 text-xs text-gray-500">
                开启时，选中文字立即展示译文；关闭时，可点击浮窗或右键菜单触发。
              </p>
            </div>
            <button
              onClick={() => onChange(!autoTranslate)}
              className={`relative h-6 w-11 rounded-full transition-colors ${autoTranslate ? "bg-brand-600" : "bg-gray-300"}`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${autoTranslate ? "translate-x-5" : "translate-x-0.5"}`}
              />
            </button>
          </label>
        </div>

        <div className="border-t border-gray-100 bg-gray-50/60 px-6 py-4">
          <div className="flex items-start gap-2 text-xs text-gray-500">
            {ICONS.info}
            <p>快捷键 Ctrl+Shift+L 可快速打开/关闭翻译侧边栏。整页翻译请到侧边栏中操作。</p>
          </div>
        </div>
      </div>
    </div>
  );
}
