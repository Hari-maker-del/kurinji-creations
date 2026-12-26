import type { MetadataRoute } from "next";
import { brand } from "@/lib/brand";
import { getCategories } from "@/lib/catalog";
import { topics } from "@/lib/help";
import { publicClient } from "@/lib/supabase/public";
export const revalidate = 3600;
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const db = publicClient(); const url = (path: string) => `${brand.siteUrl}${path}`;
  const [categories, products, sellers] = await Promise.all([getCategories(), db?.from("products").select("slug,updated_at,product_images(image_url)").order("updated_at", { ascending: false }).limit(5000), db?.from("sellers").select("slug")]);
  return [
    ...["", "/shop", "/categories", "/about", "/sell", "/help", "/track", ...Object.keys(topics).map(t => `/help/${t}`)].map(p => ({ url: url(p || "/") })),
    ...categories.map(c => ({ url: url(`/category/${c.slug}`) })), ...(sellers?.data ?? []).map(s => ({ url: url(`/store/${s.slug}`) })),
    ...(products?.data ?? []).map(p => ({ url: url(`/products/${p.slug}`), lastModified: p.updated_at, images: p.product_images.slice(0, 5).map((i: { image_url: string }) => i.image_url.replace(/&/g, "&amp;")) })),
  ];
}
