import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Listing } from "@/components/listing";
import { getCategories } from "@/lib/catalog";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const p = await searchParams;
  const q = typeof p.q === "string" ? p.q : "";
  // Only the plain shop page is worth indexing; filtered and searched versions repeat the same products.
  return { title: q ? `Results for “${q}”` : p.deals ? "Offers" : "Shop all jewellery and accessories", alternates: { canonical: "/shop" }, robots: Object.keys(p).length ? { index: false, follow: true } : undefined };
}

export default async function Shop({ searchParams }: Props) {
  const params = await searchParams;
  // Links from the earlier store used ?category=slug.
  if (typeof params.category === "string" && (await getCategories()).some(c => c.slug === params.category)) redirect(`/category/${params.category}`);
  const q = typeof params.q === "string" ? params.q : "";
  const title = q ? `Results for “${q}”` : params.deals ? "Offers" : params.sort === "newest" ? "New arrivals" : "All products";
  return <div className="wrap pt-5 lg:pt-8"><h1 className="mb-3 break-words lg:mb-6">{title}</h1><Listing params={params} path="/shop" sponsoredIn={q ? undefined : null} /></div>;
}
