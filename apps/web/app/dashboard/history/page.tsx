"use client";

import { HistoryList } from "@/components/history-list";

export default function HistoryPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          翻译历史
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          最近 50 条翻译记录，按时间倒序排列
        </p>
      </div>
      <HistoryList />
    </div>
  );
}
