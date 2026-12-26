"use client";

import Link from "next/link";
import { Heart, Star } from "lucide-react";
import { money, percentOff } from "@/lib/format";
import type { ProductCard as Product } from "@/lib/types";
import { Photo } from "./photo";
import { useStore } from "./store-provider";

export function Price({ price, mrp, large }: { price: number; mrp: number; large?: boolean }) {
  const off = percentOff(price, mrp);
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      <span className={`font-semibold tabular-nums ${large ? "text-[1.7rem] leading-tight" : "text-[1.06rem]"}`}>{money(price)}</span>
      {off > 0 && <>
        <s className="text-slate tabular-nums"><span className="sr-only">Was </span>{money(mrp)}</s>
        <span className="font-semibold text-leaf">{off}% off</span>
      </>}
    </span>
  );
}

export function Rating({ rating, count }: { rating: number | null; count: number }) {
  if (!count || rating == null) return null;
  return <span className="inline-flex items-center gap-1 text-[.95rem] text-slate"><Star size={14} className="fill-amber text-amber" aria-hidden /><span className="font-semibold text-ink">{Number(rating).toFixed(1)}</span><span className="sr-only">out of 5,</span> ({count})</span>;
}

const visitor = () => {
  let id = localStorage.getItem("kurinji_visitor");
  if (!id) { id = crypto.randomUUID(); localStorage.setItem("kurinji_visitor", id); }
  return id;
};

export function ProductCard({ product: p, list = false, priority = false, sizes = "(max-width: 640px) 50vw, (max-width: 1200px) 33vw, 320px" }: { product: Product; list?: boolean; priority?: boolean; sizes?: string }) {
  const { wishlist, toggleWish } = useStore();
  const wished = wishlist.includes(p.id);
  const adClick = p.campaign_id ? () => { navigator.sendBeacon("/api/ads/click", JSON.stringify({ campaign: p.campaign_id, visitor: visitor() })); } : undefined;
  return (
    <article className={`group relative min-w-0 ${list ? "grid grid-cols-[112px_1fr] gap-4 sm:grid-cols-[180px_1fr]" : ""}`}>
      <Link href={`/products/${p.slug}`} onClick={adClick} className="relative block aspect-[4/5] overflow-hidden rounded-md bg-mist" tabIndex={-1} aria-hidden>
        <Photo src={p.images[0]} alt="" sizes={list ? "180px" : sizes} priority={priority} />
        {p.stock === 0 && <span className="absolute inset-x-0 bottom-0 bg-ink/85 py-1.5 text-center text-[.95rem] font-medium text-white">Sold out</span>}
      </Link>
      <div className={list ? "py-1 pr-11" : "pt-2.5"}>
        {p.campaign_id && <span className="text-[.86rem] text-slate">Sponsored</span>}
        {p.brand && <p className="truncate text-[.9rem] text-slate">{p.brand}</p>}
        <h3 className="line-clamp-2 text-[1.02rem] font-medium leading-snug" style={{ fontStretch: "94%", textWrap: "wrap" }}>
          <Link href={`/products/${p.slug}`} onClick={adClick} className="after:absolute after:inset-0 after:content-['']">{p.name}</Link>
        </h3>
        <div className="mt-1"><Price price={p.price_paise} mrp={p.mrp_paise} /></div>
        <Rating rating={p.rating} count={p.ratings} />
        {p.stock > 0 && p.stock <= 3 && <p className="text-[.92rem] font-medium text-amber">Only {p.stock} left</p>}
      </div>
      <button type="button" onClick={() => toggleWish(p.id)} aria-pressed={wished} aria-label={`${wished ? "Remove" : "Save"} ${p.name} ${wished ? "from" : "to"} wishlist`}
        className={`icon-btn absolute z-10 ${list ? "right-0 top-0" : "right-1.5 top-1.5 bg-white/90"}`}>
        <Heart size={20} className={wished ? "fill-violet text-violet" : ""} />
      </button>
    </article>
  );
}

export function ProductRail({ products }: { products: Product[] }) {
  return <div className="rail">{products.map(p => <div key={p.id} className="w-[42vw] max-w-[230px] sm:w-[220px] lg:w-[calc((100%-64px)/5)] lg:max-w-none"><ProductCard product={p} sizes="(max-width: 640px) 42vw, 240px" /></div>)}</div>;
}
