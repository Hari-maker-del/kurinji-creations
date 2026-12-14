import "server-only";
import { cacheOrDefault } from "@/lib/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { BRAND } from "@/lib/env";
import type { ShippingSettings } from "@/lib/pricing";
import { CATALOG_TAG } from "@/lib/catalog";

export type StoreSettings = {
  name: string;
  tagline: string;
  legal_name: string | null;
  address: string | null;
  gstin: string | null;
  support_email: string | null;
  support_phone: string | null;
  whatsapp_number: string;
};
export type SocialSettings = {
  instagram_url: string | null;
  instagram_handle: string | null;
  facebook_url: string | null;
  youtube_url: string | null;
  gallery: { image_url: string; link_url?: string | null; alt?: string | null }[];
};
export type AnnouncementSettings = { enabled: boolean; messages: string[] };
export type TaxSettings = { prices_include_tax: boolean | null; gst_rate_percent: number | null };

export type PublicSettings = {
  store: StoreSettings;
  social: SocialSettings;
  announcement: AnnouncementSettings;
  shipping: ShippingSettings & { configured_by_owner?: boolean };
  tax: TaxSettings;
};

export const DEFAULT_SETTINGS: PublicSettings = {
  store: {
    name: BRAND.name,
    tagline: BRAND.tagline,
    legal_name: null,
    address: null,
    gstin: null,
    support_email: null,
    support_phone: null,
    whatsapp_number: BRAND.whatsappNumber,
  },
  social: { instagram_url: BRAND.instagramUrl, instagram_handle: "kurinji_creations_", facebook_url: null, youtube_url: null, gallery: [] },
  announcement: { enabled: true, messages: ["Thoughtfully chosen · Beautifully yours"] },
  shipping: { flat_rate_paise: 0, free_shipping_threshold_paise: null, estimate_text: null, serviceable_pin_prefixes: [] },
  tax: { prices_include_tax: null, gst_rate_percent: null },
};

export const SETTINGS_TAG = "site-settings";

export const getPublicSettings = cacheOrDefault(
  async (): Promise<PublicSettings> => {
    const supabase = createPublicClient();
    if (!supabase) return DEFAULT_SETTINGS;
    const { data, error } = await supabase.from("site_settings").select("key,value").eq("is_public", true);
    if (error) throw new Error("read failed");
    if (!data) return DEFAULT_SETTINGS;
    const map = Object.fromEntries(data.map((row) => [row.key, row.value ?? {}]));
    return {
      store: { ...DEFAULT_SETTINGS.store, ...(map.store ?? {}), whatsapp_number: (map.store?.whatsapp_number || BRAND.whatsappNumber).replace(/\D/g, "") },
      social: { ...DEFAULT_SETTINGS.social, ...(map.social ?? {}), gallery: Array.isArray(map.social?.gallery) ? map.social.gallery : [] },
      announcement: { ...DEFAULT_SETTINGS.announcement, ...(map.announcement ?? {}) },
      shipping: { ...DEFAULT_SETTINGS.shipping, ...(map.shipping ?? {}) },
      tax: { ...DEFAULT_SETTINGS.tax, ...(map.tax ?? {}) },
    };
  },
  ["site-settings-v1"],
  { revalidate: 300, tags: [SETTINGS_TAG] },
  DEFAULT_SETTINGS
);

export type Banner = {
  id: string;
  placement: "hero" | "promo";
  eyebrow: string | null;
  title: string;
  subtitle: string | null;
  imageUrl: string;
  imageAlt: string | null;
  linkUrl: string | null;
  ctaLabel: string | null;
};

export const getBanners = cacheOrDefault(
  async (): Promise<Banner[]> => {
    const supabase = createPublicClient();
    if (!supabase) return [];
    const { data, error } = await supabase
      .from("banners")
      .select("id,placement,eyebrow,title,subtitle,image_url,image_alt,link_url,cta_label,sort_order")
      .order("sort_order");
    if (error) throw new Error("read failed");
    if (!data) return [];
    return data.map((row) => ({
      id: String(row.id),
      placement: row.placement === "promo" ? "promo" : "hero",
      eyebrow: row.eyebrow ?? null,
      title: String(row.title),
      subtitle: row.subtitle ?? null,
      imageUrl: String(row.image_url),
      imageAlt: row.image_alt ?? null,
      linkUrl: row.link_url ?? null,
      ctaLabel: row.cta_label ?? null,
    }));
  },
  ["site-banners-v1"],
  { revalidate: 120, tags: [SETTINGS_TAG, CATALOG_TAG] },
  []
);

export type ContentPage = { slug: string; title: string; body: string; isPublished: boolean; updatedAt: string };

export const getContentPage = cacheOrDefault(
  async (slug: string): Promise<ContentPage | null> => {
    const supabase = createPublicClient();
    if (!supabase) return null;
    const { data, error } = await supabase.from("content_pages").select("slug,title,body,is_published,updated_at").eq("slug", slug).maybeSingle();
    if (error) throw new Error("read failed");
    if (!data) return null;
    return { slug: data.slug, title: data.title, body: data.body, isPublished: data.is_published, updatedAt: data.updated_at };
  },
  ["content-page-v1"],
  { revalidate: 300, tags: [SETTINGS_TAG] },
  null
);

/** Policy / information pages with clean URLs. Content is owner-managed. */
export const CONTENT_PAGES: { slug: string; title: string; group: "help" | "policy" }[] = [
  { slug: "contact", title: "Contact Us", group: "help" },
  { slug: "faq", title: "FAQ", group: "help" },
  { slug: "jewellery-care", title: "Jewellery Care Guide", group: "help" },
  { slug: "shipping-policy", title: "Shipping Policy", group: "policy" },
  { slug: "return-refund-policy", title: "Return & Refund Policy", group: "policy" },
  { slug: "cancellation-policy", title: "Cancellation Policy", group: "policy" },
  { slug: "privacy-policy", title: "Privacy Policy", group: "policy" },
  { slug: "terms-and-conditions", title: "Terms & Conditions", group: "policy" },
];
