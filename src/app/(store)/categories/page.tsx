import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getCategoryTree } from "@/lib/catalog";

export const revalidate = 60;
export const metadata: Metadata = { title: "All categories", alternates: { canonical: "/categories" } };

export default async function Categories() {
  const tree = await getCategoryTree();
  return (
    <div className="wrap pt-5 lg:pt-8">
      <h1>Shop by category</h1>
      <div className="my-4 flex flex-wrap gap-2"><Link href="/shop" className="chip">All products</Link><Link href="/shop?sort=newest" className="chip">New arrivals</Link><Link href="/shop?deals=1&sort=discount" className="chip">Offers</Link></div>
      <div className="grid gap-x-12 md:grid-cols-2 xl:grid-cols-3">
        {tree.map(c => (
          <section key={c.id} className="border-t py-5">
            <h2><Link href={`/category/${c.slug}`} className="tap w-full justify-between">{c.name}<ChevronRight size={22} className="text-slate" aria-hidden /></Link></h2>
            {c.children.length > 0 && <ul className="mt-2 flex flex-wrap gap-2">{c.children.map(k => <li key={k.id}><Link href={`/category/${k.slug}`} className="chip">{k.name}</Link></li>)}</ul>}
          </section>
        ))}
      </div>
    </div>
  );
}
