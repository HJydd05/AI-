"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./theme-toggle";
import { useUser } from "@/lib/hooks/use-user";

const NAV_ITEMS = [
  { href: "/", label: "首页" },
  { href: "/translate", label: "文本翻译" },
  { href: "/document", label: "文档翻译" },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, isLoading, signOut } = useUser();
  const [menuOpen, setMenuOpen] = useState(false);

  // Close mobile menu on route change
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const isAuthed = !!user;
  const userEmail = user?.email || "";

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200/60 bg-white/80 backdrop-blur-xl dark:border-gray-800/60 dark:bg-gray-950/80">
      <nav className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 font-bold text-gray-900 dark:text-white">
          <svg className="h-6 w-6 text-brand-600 dark:text-brand-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
          </svg>
          <span className="text-sm">AI 翻译助手</span>
        </Link>

        {/* Desktop Nav links */}
        <div className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                pathname === item.href
                  ? "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300"
                  : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
              }`}
            >
              {item.label}
            </Link>
          ))}

          {isAuthed && (
            <Link
              href="/dashboard"
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                pathname.startsWith("/dashboard")
                  ? "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300"
                  : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
              }`}
            >
              个人中心
            </Link>
          )}

          <div className="mx-2 h-5 w-px bg-gray-200 dark:bg-gray-700" />
          <ThemeToggle />

          {/* Auth area */}
          <div className="ml-2 flex items-center gap-2">
            {isLoading ? (
              <div className="h-7 w-16 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
            ) : isAuthed ? (
              <div className="flex items-center gap-2">
                <span className="hidden text-xs text-gray-500 dark:text-gray-400 lg:inline">
                  {userEmail}
                </span>
                <button
                  onClick={signOut}
                  className="btn-ghost text-xs"
                  title="退出登录"
                >
                  退出
                </button>
              </div>
            ) : (
              <Link href="/auth/login" className="btn-primary text-xs">
                登录
              </Link>
            )}
          </div>
        </div>

        {/* Mobile menu button */}
        <button
          className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 md:hidden"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="菜单"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            {menuOpen ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            )}
          </svg>
        </button>
      </nav>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="border-t border-gray-200 dark:border-gray-800 md:hidden">
          <div className="space-y-1 px-6 py-3">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  pathname === item.href
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300"
                    : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
                }`}
              >
                {item.label}
              </Link>
            ))}

            {isAuthed && (
              <Link
                href="/dashboard"
                className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  pathname.startsWith("/dashboard")
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300"
                    : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
                }`}
              >
                个人中心
              </Link>
            )}

            <div className="flex items-center justify-between px-3 pt-2">
              <ThemeToggle />
              {isLoading ? null : isAuthed ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {userEmail}
                  </span>
                  <button
                    onClick={signOut}
                    className="btn-ghost text-xs"
                  >
                    退出
                  </button>
                </div>
              ) : (
                <Link href="/auth/login" className="btn-primary text-xs">
                  登录
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
