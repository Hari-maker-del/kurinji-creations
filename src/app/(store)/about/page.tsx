import type { Metadata } from "next";
import Link from "next/link";
import { Photo } from "@/components/photo";
import { whatsappLink } from "@/lib/brand";
import { searchProducts } from "@/lib/catalog";
export const metadata: Metadata = { title: "Our story", description: "Why Kurinji Creations is named after a flower that blooms once in twelve years.", alternates: { canonical: "/about" } };
export default async function About() {
  const { items } = await searchProducts({ sort: "popular", limit: 3 });
  return <div className="wrap pt-6 lg:pt-12">
    <div className="grid items-center gap-10 lg:grid-cols-2"><div>
      <h1 className="max-w-[14ch] !text-[clamp(2.1rem,1.4rem+3.2vw,3.7rem)]">Named after a flower that waits twelve years to bloom</h1>
      <p className="mt-5 max-w-[56ch] text-[1.1rem]">Kurinji covers the hills of the south in violet once every twelve years. We borrowed the name for the feeling behind it: something small, chosen with care, worth the wait.</p></div>
      {items.length === 3 && <div className="grid grid-cols-3 items-end gap-2">{items.map((p, i) => <Link key={p.id} href={`/products/${p.slug}`} aria-label={p.name} className={i === 1 ? "mb-10" : ""}><span className="petal relative block"><Photo src={p.images[0]} alt="" sizes="(min-width:1024px) 220px, 32vw" /></span></Link>)}</div>}</div>
    <div className="prose mt-12 text-[1.05rem]"><h2>Things you wear can hold meaning</h2><p>Personal style does not need to be loud. Sometimes it is a delicate detail, a favourite colour, or a piece chosen for a reason only you know. That is what we want Kurinji Creations to stand for.</p>
      <h2>Room for your own ideas</h2><p>Many of our pieces can be changed. If you have a colour in mind, or a design you have drawn, send it with your order and the maker will see it.</p>
      <h2>More makers, one place</h2><p>We started with our own jewellery. Now other independent makers sell their accessories here too. We check each seller and approve every product before you see it.</p></div>
    <div className="mt-8 flex flex-wrap gap-3"><Link href="/shop" className="btn btn-main">See the collection</Link><a href={whatsappLink()} target="_blank" rel="noreferrer" className="btn btn-line">Chat on WhatsApp</a></div></div>;
}
