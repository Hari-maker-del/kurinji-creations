import type { MetadataRoute } from "next";
import { getAllProductSlugs, getCategories, NEW_ARRIVALS_SLUG } from "@/lib/catalog";
import { CONTENT_PAGES, getContentPage } from "@/lib/site";
import { SITE_URL } from "@/lib/env";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const [products, { data: categories }, pages] = await Promise.all([
    getAllProductSlugs(),
    getCategories(),
    Promise.all(CONTENT_PAGES.map(async (page) => ({ page, content: await getContentPage(page.slug) }))),
  ]);
  return [
    { url: SITE_URL, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/shop`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/category/${NEW_ARRIVALS_SLUG}`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    ...categories.map((category) => ({ url: `${SITE_URL}/category/${category.slug}`, lastModified: now, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...products.map((product) => ({ url: `${SITE_URL}/products/${product.slug}`, lastModified: new Date(product.updatedAt), changeFrequency: "weekly" as const, priority: 0.7 })),
    { url: `${SITE_URL}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/track-order`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    // Only published policy pages are listed.
    ...pages
      .filter(({ content }) => content?.isPublished && content.body.trim())
      .map(({ page, content }) => ({ url: `${SITE_URL}/${page.slug}`, lastModified: new Date(content!.updatedAt), changeFrequency: "monthly" as const, priority: 0.4 })),
  ];
}
