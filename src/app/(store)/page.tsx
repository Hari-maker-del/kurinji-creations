import Link from "next/link";
import type { Metadata } from "next";
import { Banknote, RotateCcw, Truck } from "lucide-react";
import { brand, whatsappLink } from "@/lib/brand";
import { getCategoryTree, getHome, getSettings, type Banner, type Shelf } from "@/lib/catalog";
import { money } from "@/lib/format";
import type { ProductCard as Product } from "@/lib/types";
import { CategoryArt } from "@/components/category-art";
import { CategoryRail } from "@/components/category-rail";
import { ForYou } from "@/components/for-you";
import { JsonLd } from "@/components/json-ld";
import { Photo } from "@/components/photo";
import { ProductCard, ProductRail } from "@/components/product-card";

export const revalidate = 60;
export const metadata: Metadata = { alternates: { canonical: "/" } };

type Petal = { src?: string; slug?: string; href: string; name: string };

function Hero({ photos, deals, open }: { photos: Petal[]; deals: boolean; open: boolean }) {
  // The logo's flower, with products as its petals. Until there are three photos the petals carry drawings.
  const petals: Petal[] = photos.length >= 3 ? photos.slice(0, 3) : ["earrings", "necklaces", "handbags"].map(slug => ({ slug, href: `/category/${slug}`, name: slug }));
  const turn = ["origin-bottom-right -rotate-[14deg] translate-x-[7%]", "z-10 mb-[9%]", "origin-bottom-left -translate-x-[7%] rotate-[14deg]"];
  return (
    <section className="overflow-hidden bg-ink text-white">
      <div className="wrap grid items-center gap-6 pb-8 pt-6 lg:grid-cols-[1fr_1.15fr] lg:gap-10 lg:py-14">
        <div className="order-2 lg:order-1">
          <h1 className="max-w-[15ch] text-[clamp(2rem,1.4rem+2.8vw,3.7rem)]">Jewellery, bags and small things made to be kept</h1>
          <p className="mt-3 max-w-[46ch] text-[1.08rem] text-[#c9cfdb]">Pieces from our own studio and independent Indian makers, delivered to your door.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            {open ? <Link href="/shop?sort=newest" className="btn bg-white text-ink hover:bg-petal">Shop new arrivals</Link> : <Link href="/categories" className="btn bg-white text-ink hover:bg-petal">Browse categories</Link>}
            {deals && <Link href="/shop?deals=1&sort=discount" className="btn border-white/60 hover:bg-white/10">See offers</Link>}
          </div>
        </div>
        <div className="order-1 mx-auto grid w-full max-w-[560px] grid-cols-[1fr_1.35fr_1fr] items-end lg:order-2 lg:max-w-none">
          {petals.map((p, i) => (
            <Link key={p.href} href={p.href} aria-label={p.name} className={`petal relative block ${turn[i]}`}>
              {p.slug ? <span className="absolute inset-0 grid place-items-center pt-[14%]"><CategoryArt slug={p.slug} className="w-[56%]" /></span> : <Photo src={p.src} alt="" sizes="(max-width: 1024px) 45vw, 330px" priority />}
            </Link>
          ))}
        </div>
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

/** What delivery, returns and payment look like, straight from the store's own settings. */
function Promises({ settings }: { settings: Awaited<ReturnType<typeof getSettings>> }) {
  const { shipping, cod } = settings;
  const items = [
    ...(shipping.standard_paise === undefined ? [] : [{ icon: Truck, href: "/help/delivery", text: !shipping.standard_paise ? "Free delivery" : shipping.free_above_paise ? `Free delivery over ${money(shipping.free_above_paise)}` : `Delivery ${money(shipping.standard_paise)}` }]),
    { icon: RotateCcw, href: "/help/returns", text: "Return or exchange" },
    ...(cod.enabled ? [{ icon: Banknote, href: "/help/delivery", text: "Pay on delivery" }] : []),
  ];
  return <ul className="wrap flex justify-between gap-3 border-b py-1 sm:justify-center sm:gap-14">{items.map(({ icon: Icon, href, text }) =>
    <li key={text}><Link href={href} className="flex min-h-12 items-center gap-2 text-[.92rem] font-medium leading-tight hover:underline sm:text-[1rem]"><Icon size={20} className="shrink-0 text-sapphire" aria-hidden />{text}</Link></li>)}</ul>;
}

/** Price ranges, each shown with a real product from inside it. */
function Budgets({ products }: { products: Product[] }) {
  const used = new Set<string>();
  const steps = [500, 1000, 2000].flatMap((max, i, all) => {
    const from = i ? all[i - 1] * 100 : 0;
    const p = products.find(x => x.images[0] && x.stock > 0 && !used.has(x.id) && x.price_paise <= max * 100 && x.price_paise > from);
    if (p) used.add(p.id);
    return p ? [{ max, p }] : [];
  });
  if (steps.length < 2) return null;
  return (
    <section aria-labelledby="budgets">
      <h2 id="budgets" className="mb-4">Shop by budget</h2>
      <ul className="grid gap-3 sm:grid-cols-3 sm:gap-5">
        {steps.map(({ max, p }) => <li key={max}><Link href={`/shop?max=${max}`} className="group/b flex items-center justify-between overflow-hidden rounded-md bg-petal pl-5 hover:bg-petal-deep sm:pl-7">
          <span className="leading-none"><span className="block font-medium">Under</span><span className="mt-1 block text-[2.1rem] font-semibold tabular-nums [font-stretch:86%] lg:text-[2.7rem]">{money(max * 100)}</span></span>
          <span className="petal relative -mb-5 mr-4 mt-3 block w-[92px] !bg-white lg:mr-7 lg:w-[128px]"><Photo src={p.images[0]} alt="" sizes="128px" /></span>
        </Link></li>)}
      </ul>
    </section>
  );
}

function ShelfView({ shelf: s }: { shelf: Shelf }) {
  return (
    <section aria-labelledby={`shelf-${s.id}`} className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between gap-4"><h2 id={`shelf-${s.id}`}>{s.title}</h2><Link href={s.href} className="tap link shrink-0">See all<span className="sr-only"> {s.title}</span></Link></div>
      {s.kind === "featured" && s.items.length >= 5
        ? <div className="grid-feature">{s.items.slice(0, 5).map((p, i) => <div key={p.id} className="min-w-0"><ProductCard product={p} sizes={i ? "(max-width: 900px) 50vw, 320px" : "(max-width: 900px) 100vw, 680px"} /></div>)}</div>
        : <ProductRail products={s.items} />}
    </section>
  );
}

export default async function Home() {
  const [{ banners, shelves }, categories, settings] = await Promise.all([getHome(), getCategoryTree(), getSettings()]);
  const seen = new Set<string>();
  const all = shelves.flatMap(s => s.items).filter(p => !seen.has(p.id) && seen.add(p.id));
  // The studio's own picks lead the hero, one from each category so the three petals differ.
  const kinds = new Set<string | null>();
  const photos = [...(shelves.find(s => s.kind === "featured")?.items ?? []), ...all].filter(p => p.images[0] && !kinds.has(p.category) && kinds.add(p.category)).slice(0, 3).map(p => ({ src: p.images[0], href: `/products/${p.slug}`, name: p.name }));
  const covers = new Map(all.filter(p => p.category && p.images[0]).map(p => [p.category!, p.images[0]]));
  const open = shelves.length > 0;
  return <>
    <JsonLd data={{ "@context": "https://schema.org", "@type": "WebSite", name: brand.name, url: brand.siteUrl, potentialAction: { "@type": "SearchAction", target: `${brand.siteUrl}/shop?q={search_term_string}`, "query-input": "required name=search_term_string" } }} />
    <JsonLd data={{ "@context": "https://schema.org", "@type": "Organization", name: brand.name, url: brand.siteUrl, logo: `${brand.siteUrl}/icons/icon-512.png`, sameAs: [brand.instagram] }} />
    {banners.length ? <Banners banners={banners} /> : <Hero photos={photos} deals={shelves.some(s => s.kind === "deals")} open={open} />}
    <Promises settings={settings} />
    <CategoryRail categories={categories} covers={covers} />
    <div className="wrap grid gap-12 pt-5 lg:gap-18 lg:pt-8">
      {!open && <section className="grid gap-5 border-y py-8 lg:grid-cols-[1fr_auto] lg:items-center">
        <div><h2>New pieces are on their way</h2><p className="mt-2 max-w-[56ch] text-slate">Nothing is on sale here this minute. See our latest work on Instagram, or message us to have something made for you.</p></div>
        <div className="flex flex-wrap gap-3"><a href={brand.instagram} target="_blank" rel="noreferrer" className="btn btn-main">See our Instagram</a><a href={whatsappLink("Hello Kurinji Creations, I would like to have something made.")} target="_blank" rel="noreferrer" className="btn btn-line">Message us on WhatsApp</a></div>
      </section>}
      {shelves.slice(0, 2).map(s => <ShelfView key={s.id} shelf={s} />)}
      {open && <Budgets products={all} />}
      {shelves.slice(2).map(s => <ShelfView key={s.id} shelf={s} />)}
      <ForYou />
      <section className="grid items-center gap-5 overflow-hidden rounded-lg bg-petal p-6 sm:grid-cols-[1fr_auto] sm:p-9">
        <div><h2>Make something people wear? Sell it here.</h2><p className="mt-2 max-w-[60ch]">List your products, ship from your own address and get paid to your bank account. We check every seller before they open.</p><Link href="/sell" className="btn btn-main mt-5">Start selling</Link></div>
        <div className="hidden gap-2 sm:flex" aria-hidden>{["scrunchies", "brooches", "wallets"].map((slug, i) => <span key={slug} className={`petal grid w-24 place-items-center !bg-white pt-3 lg:w-32 ${i === 1 ? "-translate-y-3" : "translate-y-2"}`}><CategoryArt slug={slug} className="w-[56%]" /></span>)}</div>
      </section>
    </div>
  </>;
}
