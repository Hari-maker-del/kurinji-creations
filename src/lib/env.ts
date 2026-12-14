/** Public, non-secret configuration that is safe to read in any environment. */

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://kurinji-creations.vercel.app").replace(/\/+$/, "");

export const BRAND = {
  name: "Kurinji Creations",
  tagline: "Little details. Lasting meaning.",
  logo: "/brand/IMG-20261119-WA0000.jpg.jpeg",
  /** Fallback when site_settings has not been configured. */
  whatsappNumber: (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "919345858353").replace(/\D/g, ""),
  instagramUrl: "https://www.instagram.com/kurinji_creations_/",
} as const;

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

export function whatsappLink(message: string, number: string = BRAND.whatsappNumber): string {
  return `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}
