import type { Metadata } from "next";
import Link from "next/link";
import { getCategoryTree } from "@/lib/catalog";
import { PetalLink } from "@/components/petal-link";

export const revalidate = 60;
export const metadata: Metadata = { title: "All categories", alternates: { canonical: "/categories" } };

export default async function Categories() {
  const tree = await getCategoryTree();
  return (
    <div className="wrap pt-5 lg:pt-8">
      <h1>Shop by category</h1>
      <div className="my-4 flex flex-wrap gap-2"><Link href="/shop" className="chip">All products</Link><Link href="/shop?sort=newest" className="chip">New arrivals</Link><Link href="/shop?deals=1&sort=discount" className="chip">Offers</Link></div>
      {tree.map(c => (
        <section key={c.id} aria-labelledby={`c-${c.slug}`} className="border-t py-6 lg:grid lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-8 lg:py-9">
          <div className="mb-4 flex items-baseline justify-between gap-4 lg:block"><h2 id={`c-${c.slug}`}>{c.name}</h2><Link href={`/category/${c.slug}`} className="tap link shrink-0">See all<span className="sr-only"> {c.name}</span></Link></div>
          {c.children.length > 0 && <ul className="grid grid-cols-4 gap-x-3 gap-y-5 sm:grid-cols-[repeat(auto-fill,96px)] sm:gap-x-6">{c.children.map(k => <li key={k.id} className="min-w-0 text-[.92rem] sm:text-[1rem]"><PetalLink slug={k.slug} name={k.name} photo={k.image_url} /></li>)}</ul>}
        </section>
      ))}
    </div>
  );
}
