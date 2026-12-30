import type { Metadata } from "next";
import Link from "next/link";
import { Photo } from "@/components/photo";
import { KurinjiFlower } from "@/components/petals";
import { PageText } from "@/components/page-text";
import { whatsappLink } from "@/lib/brand";
import { getPage, getSettings, searchProducts } from "@/lib/catalog";
export const metadata: Metadata = { title: "Our story", description: "Why Kurinji Creations is named after a flower that blooms once in twelve years.", alternates: { canonical: "/about" } };
export default async function About() {
  const [{ items }, about, { contact }] = await Promise.all([searchProducts({ sort: "popular", limit: 3 }), getPage("about"), getSettings()]);
  const parts = (about?.body ?? "").split(/^## /m).map(t => t.trim()).filter(Boolean).map(t => { const at = t.indexOf("\n"); return at < 0 ? [t, ""] : [t.slice(0, at), t.slice(at + 1)]; });
  return <>
    <section className="overflow-hidden bg-violet text-white"><div className="wrap grid items-center gap-6 py-9 lg:grid-cols-[1.2fr_1fr] lg:py-16">
      <div><h1 className="max-w-[14ch] !text-[clamp(2.1rem,1.4rem+3.2vw,3.7rem)]">{about?.title}</h1>
        <p className="mt-5 max-w-[52ch] text-[1.1rem]">{about?.summary}</p></div>
      <KurinjiFlower className="mx-auto w-[68%] max-w-[400px] lg:w-full" /></div></section>
    <div className="wrap">
      <div className="divide-y">{parts.map(([t, d]) => <section key={t} className="grid gap-2 py-8 lg:grid-cols-[1fr_1.6fr] lg:gap-10 lg:py-11"><h2>{t}</h2><div className="prose max-w-[62ch] text-[1.08rem]"><PageText text={d} /></div></section>)}</div>
      {items.length === 3 && <div className="mx-auto grid max-w-[640px] grid-cols-3 items-end gap-2 pt-4">{items.map((p, i) => <Link key={p.id} href={`/products/${p.slug}`} aria-label={p.name} className={i === 1 ? "mb-10" : ""}><span className="petal relative block"><Photo src={p.images[0]} alt="" sizes="(min-width:1024px) 220px, 32vw" /></span></Link>)}</div>}
      <div className="mt-8 flex flex-wrap gap-3 lg:justify-center"><Link href="/shop" className="btn btn-main">See the collection</Link><a href={whatsappLink(undefined, contact.whatsapp)} target="_blank" rel="noreferrer" className="btn btn-line">Chat on WhatsApp</a></div>
    </div>
  </>;
}
