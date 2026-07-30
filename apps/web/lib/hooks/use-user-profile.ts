"use client";

import { useCallback, useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useUser } from "./use-user";
import type { UserProfile, TranslationHistoryItem } from "@ai-translation/shared-types";

/**
 * Fetch the current user's profile (quota data) from Supabase.
 * The user_profile table is protected by RLS — users can only see their own row.
 */
export function useUserProfile() {
  const { user } = useUser();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      setIsLoading(false);
      return;
    }

    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase
      .from("user_profile")
      .select("*")
      .eq("user_id", user.id)
      .single();

    if (error) {
      setError(error.message);
      setProfile(null);
    } else {
      setProfile(data as UserProfile);
      setError(null);
    }
    setIsLoading(false);
  }, [user]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  return { profile, isLoading, error, refresh: fetchProfile };
}

/**
 * Fetch translation history from Supabase.
 * Protected by RLS — users can only see their own history.
 */
export function useTranslationHistory(limit: number = 50) {
  const { user } = useUser();
  const [history, setHistory] = useState<TranslationHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHistory = useCallback(async () => {
    if (!user) {
      setHistory([]);
      setIsLoading(false);
      return;
    }

    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase
      .from("translation_history")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      setError(error.message);
      setHistory([]);
    } else {
      setHistory((data || []) as TranslationHistoryItem[]);
      setError(null);
    }
    setIsLoading(false);
  }, [user, limit]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  return { history, isLoading, error, refresh: fetchHistory };
}
