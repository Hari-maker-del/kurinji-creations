import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BadgeCheck, Banknote, RotateCcw, Truck } from "lucide-react";
import { brand } from "@/lib/brand";
import { getCategories, getSettings, rpc } from "@/lib/catalog";
import { money, percentOff } from "@/lib/format";
import { publicClient } from "@/lib/supabase/public";
import type { ProductCard, Variant } from "@/lib/types";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ForYou } from "@/components/for-you";
import { JsonLd } from "@/components/json-ld";
import { ProductRail, Rating } from "@/components/product-card";
import { BuyBox } from "@/components/product/buy-box";
import { Gallery } from "@/components/product/gallery";
import { Questions } from "@/components/product/questions";
import { Reviews, type Review } from "@/components/product/reviews";

export const revalidate = 60;

const getProduct = cache(async (slug: string) => {
  const db = publicClient();
  if (!db) return null;
  const { data: p, error } = await db.from("products").select("*,brands(name,slug),sellers(id,business_name,slug,rating_avg,rating_count,is_house),product_images(image_url,alt_text,sort_order,is_primary),product_variants(id,colour,size,sku,price_paise,stock_quantity,is_active,sort_order)").eq("slug", slug).eq("is_active", true).maybeSingle();
  if (error) throw new Error("The product could not be loaded.");
  if (!p) return null;
  const card = await rpc<ProductCard | null>("product_card", { p_id: p.id }, null);
  if (!card) return null;
  const images = [...p.product_images].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order).map(i => ({ src: i.image_url as string, alt: (i.alt_text as string) || p.name }));
  const variants = [...p.product_variants].filter(v => v.is_active).sort((a, b) => a.sort_order - b.sort_order) as Variant[];
  return { ...p, card, images, variants };
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p) return { title: "Product not found" };
  const description = (p.short_description || p.description || `${p.name} from ${p.sellers?.business_name}.`).slice(0, 155);
  return { title: p.name, description, alternates: { canonical: `/products/${p.slug}` }, openGraph: { title: p.name, description, images: p.images[0] ? [p.images[0].src] : undefined } };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProduct((await params).slug);
  if (!p) notFound();
  const db = publicClient()!;
  const [categories, settings, { data: reviews }, { data: spread }, { data: questions }, similar, together] = await Promise.all([
    getCategories(), getSettings(),
    db.from("product_reviews").select("id,author,rating,title,body,photos,seller_reply,helpful_count,created_at").eq("product_id", p.id).eq("status", "published").order("helpful_count", { ascending: false }).order("created_at", { ascending: false }).limit(50),
    db.from("product_reviews").select("rating").eq("product_id", p.id).eq("status", "published").limit(1000),
    db.from("product_questions").select("id,question,answer,answered_at").eq("product_id", p.id).not("answer", "is", null).eq("is_hidden", false).order("answered_at", { ascending: false }).limit(20),
    rpc<ProductCard[]>("recommend", { p_product: p.id, p_kind: "similar" }, []),
    rpc<ProductCard[]>("recommend", { p_product: p.id, p_kind: "together" }, []),
  ]);
  const category = categories.find(c => c.id === p.category_id);
  const parent = categories.find(c => c.id === category?.parent_id);
  const { card } = p;
  const facts: [string, string][] = ([["Material", p.material], ["Colour", p.colour], ["Size", p.size], ["Dimensions", p.dimensions], ["Weight", p.weight_grams ? `${p.weight_grams} g` : null], ["Warranty", p.warranty], ["Care", p.care_instructions], ...Object.entries((p.specs ?? {}) as Record<string, string>), ["Product code", p.sku]] as [string, string | null][]).filter((f): f is [string, string] => Boolean(f[1]));
  const freeAbove = settings.shipping.free_above_paise;
  const counts = [5, 4, 3, 2, 1].map(n => (spread ?? []).filter(r => r.rating === n).length);
  const video = /(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/.exec(p.video_url ?? "")?.[1];

  return (
    <div className="product-page wrap pt-1 lg:pt-4">
      <Breadcrumbs trail={[...(parent ? [{ name: parent.name, href: `/category/${parent.slug}` }] : []), ...(category ? [{ name: category.name, href: `/category/${category.slug}` }] : []), { name: p.name, href: `/products/${p.slug}` }]} />
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "Product", name: p.name, image: p.images.map((i: { src: string }) => i.src), description: p.description || p.short_description || p.name, sku: p.sku || p.id, ...(p.brands ? { brand: { "@type": "Brand", name: p.brands.name } } : {}),
        ...(card.ratings ? { aggregateRating: { "@type": "AggregateRating", ratingValue: Number(card.rating), reviewCount: card.ratings } } : {}),
        offers: { "@type": "Offer", url: `${brand.siteUrl}/products/${p.slug}`, priceCurrency: "INR", price: (card.price_paise / 100).toFixed(2), availability: `https://schema.org/${card.stock > 0 ? "InStock" : "OutOfStock"}`, itemCondition: "https://schema.org/NewCondition", seller: { "@type": "Organization", name: p.sellers?.business_name } },
      }} />
      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
        <Gallery images={p.images} name={p.name} />
        <div className="min-w-0">
          {p.brands && <Link href={`/shop?brand=${p.brands.slug}`} className="tap text-slate hover:underline">{p.brands.name}</Link>}
          <h1 className="text-[clamp(1.5rem,1.3rem+1vw,2.1rem)]">{p.name}</h1>
          {card.ratings > 0 && <a href="#reviews" className="tap"><Rating rating={card.rating} count={card.ratings} /></a>}
          {p.short_description && <p className="mt-1 text-slate">{p.short_description}</p>}
          <BuyBox product={{ id: p.id, name: p.name, price: card.price_paise, mrp: card.mrp_paise, stock: card.stock, photo: p.images[0]?.src ?? null, saleEnds: card.sale_ends_at, colour: p.colour, customisable: p.allows_customization, customNotes: p.customization_notes }} variants={p.variants} />
          <ul className="mt-6 grid gap-3 border-t pt-5">
            <li className="flex gap-3"><Truck size={21} className="mt-0.5 shrink-0 text-sapphire" aria-hidden /><span>{!settings.shipping.standard_paise ? "Free delivery" : freeAbove ? `Free delivery on orders over ${money(freeAbove)}, otherwise ${money(settings.shipping.standard_paise)}` : `Delivery ${money(settings.shipping.standard_paise)}`}</span></li>
            <li className="flex gap-3"><RotateCcw size={21} className="mt-0.5 shrink-0 text-sapphire" aria-hidden /><span>{p.return_days ? `Return or exchange within ${p.return_days} days of delivery` : "This item cannot be returned"}. <Link href="/help/returns" className="link">How returns work</Link></span></li>
            {settings.cod.enabled && <li className="flex gap-3"><Banknote size={21} className="mt-0.5 shrink-0 text-sapphire" aria-hidden /><span>{p.cod_allowed ? "Pay on delivery at eligible PIN codes" : "Online payment only for this item"}</span></li>}
            {p.sellers && <li className="flex gap-3"><BadgeCheck size={21} className="mt-0.5 shrink-0 text-sapphire" aria-hidden /><span>Sold by <Link href={`/store/${p.sellers.slug}`} className="link">{p.sellers.business_name}</Link></span></li>}
          </ul>
        </div>
      </div>

      <div className="mt-10 grid gap-10 border-t pt-8 lg:mt-14 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
        <section><h2>About this product</h2><div className="mt-3 max-w-[68ch] whitespace-pre-line">{p.description || p.short_description || "The seller has not added a description yet. Ask a question below."}</div>
          {video && <div className="mt-5 aspect-video overflow-hidden rounded-md bg-mist"><iframe title={`Video of ${p.name}`} src={`https://www.youtube-nocookie.com/embed/${video}`} loading="lazy" allowFullScreen className="h-full w-full" /></div>}</section>
        {facts.length > 0 && <section><h2>Details</h2><dl className="mt-3">{facts.map(([k, v]) => <div key={k} className="grid grid-cols-[minmax(110px,1fr)_2fr] gap-4 border-b py-2.5"><dt className="text-slate">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>)}</dl></section>}
      </div>

      <div className="mt-12 grid gap-12 lg:gap-16">
        {together.length > 0 && <section className="min-w-0"><h2 className="mb-4">Often bought with this</h2><ProductRail products={together} /></section>}
        <Reviews reviews={(reviews ?? []) as Review[]} rating={card.rating} count={card.ratings} spread={counts} />
        <Questions productId={p.id} answered={questions ?? []} />
        {similar.length > 0 && <section className="min-w-0"><h2 className="mb-4">Similar products</h2><ProductRail products={similar} /></section>}
        <ForYou exclude={p.id} />
      </div>
      {percentOff(card.price_paise, card.mrp_paise) > 0 && <p className="mt-10 text-[.95rem] text-slate">The crossed-out price is the MRP set by the seller, inclusive of all taxes.</p>}
    </div>
  );
}
