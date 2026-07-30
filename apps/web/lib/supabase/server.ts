/**
 * Server-side Supabase client for Next.js App Router.
 *
 * Use in Server Components, Route Handlers, and Server Actions.
 * Cookie-based session — setAll is wrapped in try/catch because
 * Server Components can't set cookies (middleware handles that).
 */

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component — middleware will refresh the session
          }
        },
      },
    },
  );
}
