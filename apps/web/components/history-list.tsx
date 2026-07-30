"use client";

import { useState } from "react";
import { useTranslationHistory } from "@/lib/hooks/use-user-profile";
import type { TranslationHistoryItem } from "@ai-translation/shared-types";

const TYPE_LABELS: Record<string, string> = {
  text: "文本翻译",
  doc: "文档翻译",
  image: "图片翻译",
};

function formatTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffMin < 1) return "刚刚";
  if (diffMin < 60) return `${diffMin} 分钟前`;
  if (diffHr < 24) return `${diffHr} 小时前`;
  if (diffDay < 7) return `${diffDay} 天前`;
  return date.toLocaleDateString("zh-CN");
}

export function HistoryList() {
  const { history, isLoading, error } = useTranslationHistory(50);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="glass-card divide-y divide-gray-100 dark:divide-gray-800">
        {[1, 2, 3].map((i) => (
          <div key={i} className="animate-pulse p-4">
            <div className="h-4 w-32 rounded bg-gray-200 dark:bg-gray-800" />
            <div className="mt-2 h-3 w-48 rounded bg-gray-200 dark:bg-gray-800" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="glass-card p-6 text-center">
        <p className="text-sm text-red-500">加载历史记录失败: {error}</p>
      </div>
    );
  }

  if (!history.length) {
    return (
      <div className="glass-card p-12 text-center">
        <svg className="mx-auto mb-3 h-10 w-10 text-gray-300 dark:text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
        </svg>
        <p className="text-sm text-gray-400">暂无翻译历史</p>
        <p className="mt-1 text-xs text-gray-400">
          开始翻译后，历史记录将显示在这里
        </p>
      </div>
    );
  }

  return (
    <div className="glass-card divide-y divide-gray-100 dark:divide-gray-800">
      {history.map((item) => (
        <HistoryRow
          key={item.id}
          item={item}
          isExpanded={expandedId === item.id}
          onToggle={() =>
            setExpandedId(expandedId === item.id ? null : item.id)
          }
        />
      ))}
    </div>
  );
}

function HistoryRow({
  item,
  isExpanded,
  onToggle,
}: {
  item: TranslationHistoryItem;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const typeLabel = TYPE_LABELS[item.type] || item.type;
  const previewText = item.source_text.slice(0, 80);

  return (
    <div className="p-4">
      <button
        onClick={onToggle}
        className="flex w-full items-center justify-between text-left"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-500 dark:bg-gray-800 dark:text-gray-400">
              {typeLabel}
            </span>
            <span className="text-xs text-gray-400">
              {formatTime(item.created_at)}
            </span>
          </div>
          <p className="mt-1 truncate text-sm text-gray-700 dark:text-gray-300">
            {previewText}
            {item.source_text.length > 80 ? "..." : ""}
          </p>
        </div>
        <svg
          className={`ml-2 h-4 w-4 flex-shrink-0 text-gray-400 transition-transform ${
            isExpanded ? "rotate-180" : ""
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isExpanded && (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-xs font-medium text-gray-400">原文</p>
            <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-sm leading-relaxed text-gray-700 scrollbar-thin dark:bg-gray-800/50 dark:text-gray-300">
              {item.source_text}
            </p>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-brand-500">译文</p>
            <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-brand-50/50 p-3 text-sm leading-relaxed text-gray-700 scrollbar-thin dark:bg-brand-950/20 dark:text-gray-300">
              {item.translated_text}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
