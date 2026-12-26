import type { Metadata } from "next";
import Link from "next/link";
import { Photo } from "@/components/photo";
import { KurinjiFlower } from "@/components/petals";
import { whatsappLink } from "@/lib/brand";
import { searchProducts } from "@/lib/catalog";
export const metadata: Metadata = { title: "Our story", description: "Why Kurinji Creations is named after a flower that blooms once in twelve years.", alternates: { canonical: "/about" } };
export default async function About() {
  const { items } = await searchProducts({ sort: "popular", limit: 3 });
  const parts = [["Things you wear can hold meaning", "Personal style does not need to be loud. Sometimes it is a delicate detail, a favourite colour, or a piece chosen for a reason only you know. That is what we want Kurinji Creations to stand for."],
    ["Room for your own ideas", "Many of our pieces can be changed. If you have a colour in mind, or a design you have drawn, send it with your order and the maker will see it."],
    ["More makers, one place", "We started with our own jewellery. Now other independent makers sell their accessories here too. We check each seller and approve every product before you see it."]];
  return <>
    <section className="overflow-hidden bg-violet text-white"><div className="wrap grid items-center gap-6 py-9 lg:grid-cols-[1.2fr_1fr] lg:py-16">
      <div><h1 className="max-w-[14ch] !text-[clamp(2.1rem,1.4rem+3.2vw,3.7rem)]">Named after a flower that waits twelve years to bloom</h1>
        <p className="mt-5 max-w-[52ch] text-[1.1rem]">Kurinji covers the hills of the south in violet once every twelve years. We borrowed the name for the feeling behind it: something small, chosen with care, worth the wait.</p></div>
      <KurinjiFlower className="mx-auto w-[68%] max-w-[400px] lg:w-full" /></div></section>
    <div className="wrap">
      <div className="divide-y">{parts.map(([t, d]) => <section key={t} className="grid gap-2 py-8 lg:grid-cols-[1fr_1.6fr] lg:gap-10 lg:py-11"><h2>{t}</h2><p className="max-w-[62ch] text-[1.08rem]">{d}</p></section>)}</div>
      {items.length === 3 && <div className="mx-auto grid max-w-[640px] grid-cols-3 items-end gap-2 pt-4">{items.map((p, i) => <Link key={p.id} href={`/products/${p.slug}`} aria-label={p.name} className={i === 1 ? "mb-10" : ""}><span className="petal relative block"><Photo src={p.images[0]} alt="" sizes="(min-width:1024px) 220px, 32vw" /></span></Link>)}</div>}
      <div className="mt-8 flex flex-wrap gap-3 lg:justify-center"><Link href="/shop" className="btn btn-main">See the collection</Link><a href={whatsappLink()} target="_blank" rel="noreferrer" className="btn btn-line">Chat on WhatsApp</a></div>
    </div>
  </>;
}
