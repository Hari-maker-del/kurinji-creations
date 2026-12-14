import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Anonymous Supabase client for server-side catalogue reads. It carries no
 * user session, so responses are identical for every visitor and can be
 * cached. Row Level Security limits it to published data.
 */
let cached: SupabaseClient | null = null;

/** Adds a timeout and logs failed reads (status and path only — never query values). */
const timeoutFetch: typeof fetch = async (input, init) => {
  const path = (() => {
    try {
      return new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url).pathname;
    } catch {
      return "unknown";
    }
  })();
  try {
    const response = await fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(8000) });
    if (!response.ok) {
      const body = await response.clone().text().catch(() => "");
      const code = body.match(/"code"\s*:\s*"([^"]+)"/)?.[1] ?? "";
      console.error(`[catalog] Supabase read failed: ${response.status} ${code} ${path}`);
    }
    return response;
  } catch (error) {
    console.error(`[catalog] Supabase read error: ${(error as Error).name} ${path}`);
    throw error;
  }
};

export function createPublicClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  if (!cached) {
    cached = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: timeoutFetch },
    });
  }
  return cached;
}
