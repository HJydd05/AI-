"use client";

import { GlossaryManager } from "@/components/glossary-manager";

export default function GlossaryPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          术语库
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          管理您的专业术语，翻译时自动应用以确保术语统一
        </p>
      </div>
      <GlossaryManager />
    </div>
  );
}
