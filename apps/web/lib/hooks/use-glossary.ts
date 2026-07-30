"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getGlossary,
  createGlossary,
  updateGlossary,
  deleteGlossary,
} from "@/lib/api-client";
import { useUser } from "./use-user";
import type { GlossaryItem, GlossaryUpsertRequest } from "@ai-translation/shared-types";

/**
 * Glossary CRUD hook — wraps backend API with React state.
 * Uses the current user's ID as X-User-ID header.
 */
export function useGlossary() {
  const { user } = useUser();
  const [items, setItems] = useState<GlossaryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchGlossary = useCallback(async () => {
    if (!user) {
      setItems([]);
      setTotal(0);
      setIsLoading(false);
      return;
    }

    try {
      const data = await getGlossary(user.id);
      setItems(data.items);
      setTotal(data.total);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载术语库失败");
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchGlossary();
  }, [fetchGlossary]);

  const add = useCallback(
    async (data: GlossaryUpsertRequest) => {
      if (!user) throw new Error("请先登录");
      const item = await createGlossary(user.id, data);
      setItems((prev) => [item, ...prev]);
      setTotal((prev) => prev + 1);
      return item;
    },
    [user],
  );

  const update = useCallback(
    async (id: string, data: GlossaryUpsertRequest) => {
      if (!user) throw new Error("请先登录");
      const item = await updateGlossary(user.id, id, data);
      setItems((prev) => prev.map((it) => (it.id === id ? item : it)));
      return item;
    },
    [user],
  );

  const remove = useCallback(
    async (id: string) => {
      if (!user) throw new Error("请先登录");
      await deleteGlossary(user.id, id);
      setItems((prev) => prev.filter((it) => it.id !== id));
      setTotal((prev) => Math.max(0, prev - 1));
    },
    [user],
  );

  return {
    items,
    total,
    isLoading,
    error,
    refresh: fetchGlossary,
    add,
    update,
    remove,
  };
}
