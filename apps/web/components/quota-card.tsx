"use client";

import { useUserProfile } from "@/lib/hooks/use-user-profile";

export function QuotaCard() {
  const { profile, isLoading, error, refresh } = useUserProfile();

  if (isLoading) {
    return (
      <div className="glass-card animate-pulse p-6">
        <div className="h-4 w-24 rounded bg-gray-200 dark:bg-gray-800" />
        <div className="mt-4 h-8 w-32 rounded bg-gray-200 dark:bg-gray-800" />
        <div className="mt-4 h-3 w-full rounded-full bg-gray-200 dark:bg-gray-800" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="glass-card p-6">
        <p className="text-sm text-red-500">加载额度信息失败: {error}</p>
        <button onClick={refresh} className="btn-ghost mt-2 text-xs">
          重试
        </button>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="glass-card p-6">
        <p className="text-sm text-gray-400">暂无额度信息</p>
      </div>
    );
  }

  const used = profile.used_quota || 0;
  const total = profile.monthly_quota || 100000;
  const percentage = Math.min(100, (used / total) * 100);
  const remaining = Math.max(0, total - used);

  const resetDate = profile.quota_reset_date
    ? new Date(profile.quota_reset_date).toLocaleDateString("zh-CN")
    : "—";

  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300">
          本月翻译额度
        </h3>
        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-700 dark:bg-brand-950 dark:text-brand-300">
          {remaining.toLocaleString()} 字符剩余
        </span>
      </div>

      <div className="mt-4 flex items-baseline gap-1">
        <span className="text-3xl font-bold text-gray-900 dark:text-white">
          {(used / 1000).toFixed(1)}k
        </span>
        <span className="text-sm text-gray-400">
          / {(total / 10000).toFixed(0)} 万 字符
        </span>
      </div>

      {/* Progress bar */}
      <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            percentage > 90
              ? "bg-red-500"
              : percentage > 70
                ? "bg-amber-500"
                : "bg-brand-500"
          }`}
          style={{ width: `${percentage}%` }}
        />
      </div>

      <div className="mt-2 flex items-center justify-between text-xs text-gray-400">
        <span>已用 {used.toLocaleString()} 字符</span>
        <span>额度重置日: {resetDate}</span>
      </div>
    </div>
  );
}
