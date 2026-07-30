import type { Metadata } from "next";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI 英文资料翻译助手",
  description: "精准、流畅的 AI 驱动英文翻译工具 — 支持划词翻译、文档翻译、双语对照",
  keywords: ["翻译", "AI翻译", "英文翻译", "文档翻译", "双语对照"],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="font-sans">
        <ThemeProvider>
          <div className="min-h-screen flex flex-col">
            {children}
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
