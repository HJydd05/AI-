/**
 * Browser-side Supabase client.
 *
 * Uses @supabase/ssr's createBrowserClient which handles cookie-based
 * session persistence automatically. Safe to call from client components.
 */

import { createBrowserClient } from "@supabase/ssr";

export function createSupabaseBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
