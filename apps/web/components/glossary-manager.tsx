"use client";

import { useState, useEffect } from "react";
import { useGlossary } from "@/lib/hooks/use-glossary";
import type { GlossaryItem } from "@ai-translation/shared-types";

interface EditState {
  id: string;
  source_term: string;
  target_term: string;
}

export function GlossaryManager() {
  const { items, total, isLoading, error, add, update, remove } = useGlossary();
  const [newSource, setNewSource] = useState("");
  const [newTarget, setNewTarget] = useState("");
  const [editing, setEditing] = useState<EditState | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Clear action error after 3s
  useEffect(() => {
    if (actionError) {
      const timer = setTimeout(() => setActionError(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [actionError]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSource.trim() || !newTarget.trim()) return;

    setIsSubmitting(true);
    setActionError(null);
    try {
      await add({
        source_term: newSource.trim(),
        target_term: newTarget.trim(),
      });
      setNewSource("");
      setNewTarget("");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "添加失败");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.source_term.trim() || !editing.target_term.trim()) return;

    setIsSubmitting(true);
    setActionError(null);
    try {
      await update(editing.id, {
        source_term: editing.source_term.trim(),
        target_term: editing.target_term.trim(),
      });
      setEditing(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "更新失败");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;

    setIsSubmitting(true);
    setActionError(null);
    try {
      await remove(deleteId);
      setDeleteId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "删除失败");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="glass-card animate-pulse p-4">
            <div className="flex gap-4">
              <div className="h-4 w-32 rounded bg-gray-200 dark:bg-gray-800" />
              <div className="h-4 w-32 rounded bg-gray-200 dark:bg-gray-800" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="glass-card p-6 text-center">
        <p className="text-sm text-red-500">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {actionError && (
        <div className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-600 dark:bg-red-950/50 dark:text-red-400">
          {actionError}
        </div>
      )}

      {/* Add new term form */}
      <form onSubmit={handleAdd} className="glass-card p-4">
        <h3 className="mb-3 text-sm font-medium text-gray-700 dark:text-gray-300">
          添加术语
        </h3>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newSource}
            onChange={(e) => setNewSource(e.target.value)}
            placeholder="原文术语 (如: API)"
            className="input-area flex-1"
          />
          <input
            type="text"
            value={newTarget}
            onChange={(e) => setNewTarget(e.target.value)}
            placeholder="译文术语 (如: 应用程序接口)"
            className="input-area flex-1"
          />
          <button
            type="submit"
            disabled={isSubmitting || !newSource.trim() || !newTarget.trim()}
            className="btn-primary whitespace-nowrap"
          >
            添加
          </button>
        </div>
      </form>

      {/* Glossary list */}
      {items.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <svg className="mx-auto mb-3 h-10 w-10 text-gray-300 dark:text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
          <p className="text-sm text-gray-400">术语库为空</p>
          <p className="mt-1 text-xs text-gray-400">
            添加术语可以让翻译结果更专业、更统一
          </p>
        </div>
      ) : (
        <div className="glass-card overflow-hidden">
          <div className="border-b border-gray-100 px-4 py-2.5 dark:border-gray-800">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              共 {total} 条术语
            </span>
          </div>

          {/* Table header (desktop) */}
          <div className="hidden grid-cols-[1fr_1fr_auto] gap-4 border-b border-gray-100 px-4 py-2 text-xs font-medium text-gray-400 dark:border-gray-800 sm:grid">
            <span>原文术语</span>
            <span>译文术语</span>
            <span className="w-20 text-right">操作</span>
          </div>

          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {items.map((item: GlossaryItem) => (
              <div key={item.id} className="grid grid-cols-1 gap-2 px-4 py-3 sm:grid-cols-[1fr_1fr_auto] sm:items-center sm:gap-4">
                {editing?.id === item.id ? (
                  <>
                    <input
                      type="text"
                      value={editing.source_term}
                      onChange={(e) =>
                        setEditing({ ...editing, source_term: e.target.value })
                      }
                      className="input-area"
                      autoFocus
                    />
                    <input
                      type="text"
                      value={editing.target_term}
                      onChange={(e) =>
                        setEditing({ ...editing, target_term: e.target.value })
                      }
                      className="input-area"
                    />
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={handleUpdate}
                        disabled={isSubmitting}
                        className="btn-primary px-3 py-1 text-xs"
                      >
                        保存
                      </button>
                      <button
                        onClick={() => setEditing(null)}
                        className="btn-ghost px-3 py-1 text-xs"
                      >
                        取消
                      </button>
                    </div>
                  </>
                ) : deleteId === item.id ? (
                  <>
                    <div className="col-span-2 text-sm text-red-500">
                      确认删除术语「{item.source_term}」？
                    </div>
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={handleDelete}
                        disabled={isSubmitting}
                        className="rounded-lg bg-red-500 px-3 py-1 text-xs text-white hover:bg-red-600"
                      >
                        确认删除
                      </button>
                      <button
                        onClick={() => setDeleteId(null)}
                        className="btn-ghost px-3 py-1 text-xs"
                      >
                        取消
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="text-sm text-gray-800 dark:text-gray-200">
                      {item.source_term}
                    </span>
                    <span className="text-sm text-brand-600 dark:text-brand-400">
                      {item.target_term}
                    </span>
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() =>
                          setEditing({
                            id: item.id,
                            source_term: item.source_term,
                            target_term: item.target_term,
                          })
                        }
                        className="btn-ghost px-2 py-1 text-xs"
                        title="编辑"
                      >
                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button
                        onClick={() => setDeleteId(item.id)}
                        className="btn-ghost px-2 py-1 text-xs text-red-500 hover:bg-red-50 dark:hover:bg-red-950"
                        title="删除"
                      >
                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
