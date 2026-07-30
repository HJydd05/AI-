"use client";

import { Navbar } from "@/components/navbar";
import { TranslateClient } from "@/components/translate-client";

export default function TranslatePage() {
  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">文本翻译</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            输入英文文本，AI 实时翻译为中文。支持术语表。
          </p>
        </div>
        <TranslateClient />
      </main>
    </>
  );
}
