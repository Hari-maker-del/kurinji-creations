/**
 * next/image only optimises hosts allowed in next.config.ts. Images stored
 * elsewhere (e.g. a URL an admin pasted) are served as-is instead of failing.
 */
const OPTIMISED_HOSTS = new Set(
  [
    "images.unsplash.com",
    (() => {
      try {
        return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : "";
      } catch {
        return "";
      }
    })(),
  ].filter(Boolean),
);

export function shouldOptimise(src: string): boolean {
  if (src.startsWith("/")) return true;
  try {
    return OPTIMISED_HOSTS.has(new URL(src).hostname);
  } catch {
    return false;
  }
}

/** Default editorial imagery used only until the owner uploads banners. */
export const FALLBACK_IMAGERY = {
  hero: "https://images.unsplash.com/photo-1617038220319-276d3cfab638?auto=format&fit=crop&w=1600&q=85",
} as const;
