"use client";

import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface UseUserReturn {
  user: User | null;
  isLoading: boolean;
  /** Sign out and redirect to home */
  signOut: () => Promise<void>;
}

/**
 * React hook that subscribes to Supabase Auth state.
 *
 * - On mount: reads current session via getUser()
 * - Subscribes to onAuthStateChange for real-time updates
 * - Returns null user when logged out
 *
 * Usage:
 *   const { user, isLoading, signOut } = useUser();
 */
export function useUser(): UseUserReturn {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();

    // Get initial session
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user);
      setIsLoading(false);
    });

    // Subscribe to auth state changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setIsLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = useCallback(async () => {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    setUser(null);
    window.location.href = "/";
  }, []);

  return { user, isLoading, signOut };
}
