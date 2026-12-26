import "server-only";
import { unstable_cache } from "next/cache";
import { publicClient } from "./supabase/public";
import type { Category, CategoryNode, ProductCard, SearchResult } from "./types";

const noResults: SearchResult = { total: 0, items: [], facets: { brands: [], colours: [], sizes: [], materials: [], sellers: [], min_price: null, max_price: null } };

/** Calls a public database function. A database outage shows an empty shelf, never a crashed page. */
export async function rpc<T>(name: string, args: Record<string, unknown>, fallback: T): Promise<T> {
  const db = publicClient();
  if (!db) return fallback;
  const { data, error } = await db.rpc(name, args);
  if (error) { console.error(`rpc ${name}:`, error.message); return fallback; }
  return (data ?? fallback) as T;
}

export const searchProducts = (filters: Record<string, unknown>) => rpc<SearchResult>("search_products", { f: filters }, noResults);

const cached = <A extends unknown[], T>(key: string, fn: (...args: A) => Promise<T>) => unstable_cache(fn, [key], { revalidate: 60, tags: ["catalogue"] });

export const getCategories = cached("categories", async (): Promise<Category[]> => {
  const { data } = (await publicClient()?.from("product_categories").select("id,name,slug,description,image_url,parent_id,sort_order").eq("is_active", true).order("sort_order").order("name")) ?? {};
  return data ?? [];
});

export async function getCategoryTree(): Promise<CategoryNode[]> {
  const all = await getCategories();
  return all.filter(c => !c.parent_id).map(c => ({ ...c, children: all.filter(x => x.parent_id === c.id) }));
}

export type Announcement = { text: string; href: string };
export const getSettings = cached("settings", async () => {
  const { data } = (await publicClient()?.from("store_settings").select("key,value")) ?? {};
  const all = Object.fromEntries((data ?? []).map(r => [r.key, r.value]));
  return {
    announcement: (all.announcement ?? { text: "", href: "" }) as Announcement,
    shipping: (all.shipping ?? {}) as { standard_paise?: number; free_above_paise?: number | null; express_paise?: number | null; gift_wrap_paise?: number | null },
    cod: (all.cod ?? {}) as { enabled?: boolean; fee_paise?: number; max_order_paise?: number },
  };
});

export type Banner = { id: string; title: string; body: string | null; image_url: string | null; cta_label: string; href: string };
export type Shelf = { id: string; kind: string; title: string; href: string; items: ProductCard[] };

const shelfQuery: Record<string, Record<string, unknown>> = {
  new: { sort: "newest" }, trending: { sort: "popular" }, bestsellers: { sort: "popular" }, featured: { featured: "1", sort: "popular" }, deals: { deals: "1", sort: "discount" },
};

export const getHome = cached("home", async () => {
  const db = publicClient();
  if (!db) return { banners: [] as Banner[], shelves: [] as Shelf[] };
  const now = new Date().toISOString();
  const [{ data: banners }, { data: sections }, categories] = await Promise.all([
    db.from("home_banners").select("id,title,body,image_url,cta_label,href,starts_at,ends_at").eq("is_active", true).order("sort_order"),
    db.from("home_sections").select("id,title,kind,category_id,product_ids").eq("is_active", true).order("sort_order"),
    getCategories(),
  ]);
  const shelves = await Promise.all((sections ?? []).map(async s => {
    const slug = categories.find(c => c.id === s.category_id)?.slug;
    const query = s.kind === "category" ? { category: slug, sort: "popular" } : s.kind === "products" ? { ids: s.product_ids } : shelfQuery[s.kind];
    const found = (s.kind === "category" && !slug) || (s.kind === "products" && !s.product_ids.length) ? noResults : await searchProducts({ ...query, limit: 10 });
    const params = new URLSearchParams(Object.entries(shelfQuery[s.kind] ?? {}).map(([k, v]) => [k, String(v)]));
    return { id: s.id as string, kind: s.kind as string, title: s.title as string, href: s.kind === "category" ? `/category/${slug}` : s.kind === "products" ? "/shop" : `/shop?${params}`, items: found.items };
  }));
  return {
    banners: (banners ?? []).filter(b => (!b.starts_at || b.starts_at <= now) && (!b.ends_at || b.ends_at > now)) as Banner[],
    // A category row with a single product looks like a mistake, so it waits for a second one.
    shelves: shelves.filter(s => s.items.length > (s.kind === "category" ? 1 : 0)),
  };
});
