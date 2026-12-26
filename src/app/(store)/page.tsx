import Link from "next/link";
import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { getCategoryTree, getHome, type Banner } from "@/lib/catalog";
import { Photo } from "@/components/photo";
import { ProductRail } from "@/components/product-card";
import { ForYou } from "@/components/for-you";
import { JsonLd } from "@/components/json-ld";
import { CategoryRail } from "@/components/category-rail";

export const revalidate = 60;
export const metadata: Metadata = { alternates: { canonical: "/" } };

function Hero({ photos, deals }: { photos: { src: string; href: string; name: string }[]; deals: boolean }) {
  return (
    <section className="overflow-hidden bg-ink text-white">
      <div className="wrap grid items-center gap-7 pb-9 pt-7 lg:grid-cols-[1fr_1.15fr] lg:gap-10 lg:py-14">
        <div className="order-2 lg:order-1">
          <h1 className="max-w-[15ch] text-[clamp(2rem,1.4rem+2.8vw,3.7rem)]">Jewellery, bags and small things made to be kept</h1>
          <p className="mt-3 max-w-[46ch] text-[1.08rem] text-[#c9cfdb]">Pieces from our own studio and independent Indian makers, delivered to your door.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/shop?sort=newest" className="btn bg-white text-ink hover:bg-petal">Shop new arrivals</Link>
            {deals && <Link href="/shop?deals=1&sort=discount" className="btn border-white/60 hover:bg-white/10">See offers</Link>}
          </div>
        </div>
        {/* The logo's flower, with products as its petals. */}
        {photos.length >= 3 && <div className="order-1 mx-auto grid w-full max-w-[560px] grid-cols-[1fr_1.35fr_1fr] items-end lg:order-2 lg:max-w-none">
          {photos.slice(0, 3).map((p, i) => (
            <Link key={p.href} href={p.href} aria-label={p.name} className={`petal relative block ${i === 0 ? "origin-bottom-right -rotate-[14deg] translate-x-[7%]" : i === 2 ? "origin-bottom-left -translate-x-[7%] rotate-[14deg]" : "z-10 mb-[9%]"}`}>
              <Photo src={p.src} alt="" sizes="(max-width: 1024px) 45vw, 330px" priority />
            </Link>
          ))}
        </div>}
      </div>
    </section>
  );
}

function Banners({ banners }: { banners: Banner[] }) {
  return (
    <section aria-label="Offers and stories" className="flex snap-x snap-mandatory overflow-x-auto bg-ink [scrollbar-width:none]">
      {banners.map((b, i) => (
        <article key={b.id} className="w-full shrink-0 snap-start text-white">
          <div className="wrap grid items-center gap-6 px-0 lg:grid-cols-2 lg:gap-12 lg:px-[var(--gutter)] lg:py-10">
            {b.image_url && <div className="relative aspect-[5/4] w-full overflow-hidden lg:order-2 lg:aspect-[4/3] lg:rounded-md"><Photo src={b.image_url} alt="" sizes="(max-width: 1024px) 100vw, 640px" priority={i === 0} /></div>}
            <div className="px-[var(--gutter)] pb-8 pt-1 lg:px-0 lg:py-4">
              {i === 0 ? <h1 className="max-w-[18ch] text-[clamp(1.9rem,1.4rem+2.4vw,3.3rem)]">{b.title}</h1> : <h2 className="max-w-[18ch] text-[clamp(1.9rem,1.4rem+2.4vw,3.3rem)]">{b.title}</h2>}
              {b.body && <p className="mt-3 max-w-[46ch] text-[1.08rem] text-[#c9cfdb]">{b.body}</p>}
              <Link href={b.href} className="btn mt-6 bg-white text-ink hover:bg-petal">{b.cta_label}</Link>
            </div>
          </div>
        </article>
      ))}
    </section>
  );
}

export default async function Home() {
  const [{ banners, shelves }, categories] = await Promise.all([getHome(), getCategoryTree()]);
  const seen = new Set<string>();
  const photos = shelves.flatMap(s => s.items).filter(p => p.images[0] && !seen.has(p.id) && seen.add(p.id)).slice(0, 3).map(p => ({ src: p.images[0], href: `/products/${p.slug}`, name: p.name }));
  const covers = new Map(shelves.flatMap(s => s.items).filter(p => p.category && p.images[0]).map(p => [p.category!, p.images[0]]));
  return <>
    <JsonLd data={{ "@context": "https://schema.org", "@type": "WebSite", name: brand.name, url: brand.siteUrl, potentialAction: { "@type": "SearchAction", target: `${brand.siteUrl}/shop?q={search_term_string}`, "query-input": "required name=search_term_string" } }} />
    <JsonLd data={{ "@context": "https://schema.org", "@type": "Organization", name: brand.name, url: brand.siteUrl, logo: `${brand.siteUrl}/icons/icon-512.png`, sameAs: [brand.instagram] }} />
    {banners.length ? <Banners banners={banners} /> : <Hero photos={photos} deals={shelves.some(s => s.href.includes("deals"))} />}
    <CategoryRail categories={categories} covers={covers} />
    <div className="wrap grid gap-11 pt-4 lg:gap-16 lg:pt-8">
      {shelves.map(s => (
        <section key={s.id} aria-labelledby={`shelf-${s.id}`} className="min-w-0">
          <div className="mb-3 flex items-baseline justify-between gap-4"><h2 id={`shelf-${s.id}`}>{s.title}</h2><Link href={s.href} className="tap link shrink-0">See all<span className="sr-only"> {s.title}</span></Link></div>
          <ProductRail products={s.items} />
        </section>
      ))}
      <ForYou />
      <section className="grid gap-5 rounded-lg bg-petal p-6 sm:p-9 lg:grid-cols-[1fr_auto] lg:items-center">
        <div><h2>Make something people wear? Sell it here.</h2><p className="mt-2 max-w-[60ch]">List your products, ship from your own address and get paid to your bank account. We check every seller before they open.</p></div>
        <Link href="/sell" className="btn btn-main justify-self-start">Start selling</Link>
      </section>
    </div>
  </>;
}
