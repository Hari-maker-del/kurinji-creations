"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShoppingBag, Trash2 } from "lucide-react";
import { COUPON, CouponBox } from "@/components/coupon";
import { ForYou } from "@/components/for-you";
import { PetalIcon } from "@/components/petals";
import { Photo } from "@/components/photo";
import { Price } from "@/components/product-card";
import { Stepper } from "@/components/product/buy-box";
import { itemKey, useStore } from "@/components/store-provider";
import { Totals } from "@/components/totals";
import { createClient } from "@/lib/supabase/client";
import { money, plural } from "@/lib/format";
import type { BagLine, ProductCard, SearchResult } from "@/lib/types";
import { useQuote } from "@/lib/use-quote";

export function CartView() {
  const store = useStore();
  const [coupon, setCoupon] = useState("");
  const [saved, setSaved] = useState<ProductCard[]>([]);
  useEffect(() => setCoupon(localStorage.getItem(COUPON) ?? ""), []);
  const active = store.bag.filter(i => !i.saved);
  const later = store.bag.filter(i => i.saved);
  const { quote, error, loading, reload } = useQuote(store.ready ? active : null, { coupon: coupon || undefined });
  const laterIds = later.map(i => i.product_id).join();
  useEffect(() => {
    if (!laterIds) { setSaved([]); return; }
    void createClient().rpc("search_products", { f: { ids: laterIds.split(","), limit: 60 } }).then(({ data }) => setSaved((data as SearchResult | null)?.items ?? []));
  }, [laterIds]);
  const apply = (code: string) => { localStorage.setItem(COUPON, code); setCoupon(code); };

  const remove = (key: string) => { const item = store.bag.find(i => itemKey(i) === key); store.removeFromBag(key); store.toast("Removed from your bag", item && { action: "Undo", onAction: () => store.restoreToBag(item) }); };
  const laterList = later.length > 0 && <section className="mt-10"><h2>Saved for later</h2><ul>{later.map(i => { const p = saved.find(s => s.id === i.product_id); const key = itemKey(i); return (
    <li key={key} className="flex gap-4 border-b py-4"><span className="relative h-24 w-20 shrink-0 overflow-hidden rounded-md bg-mist">{p && <Photo src={p.images[0]} alt="" sizes="80px" />}</span>
      <div className="min-w-0 flex-1">{p ? <><Link href={`/products/${p.slug}`} className="font-medium hover:underline">{p.name}</Link><Price price={p.price_paise} mrp={p.mrp_paise} /></> : <p className="text-slate">This product is no longer sold.</p>}
        <div className="flex gap-5">{p && <button type="button" className="tap link" onClick={() => store.setSaved(key, false)}>Move to bag</button>}<button type="button" className="tap link" onClick={() => remove(key)}>Remove</button></div></div></li>); })}</ul></section>;

  if (!store.ready) return <div className="wrap pt-6"><h1>Your bag</h1><div className="mt-5 grid gap-4">{[1, 2].map(i => <div key={i} className="skeleton h-32" />)}</div></div>;
  if (!active.length) return <div className="wrap pt-6">
    <h1>Your bag</h1>
    <div className="grid justify-items-center gap-3 py-12 text-center"><PetalIcon icon={ShoppingBag} /><h2>Nothing here yet</h2><p className="text-slate">Things you add stay here until you are ready.</p><Link href="/shop" className="btn btn-main mt-2">Start shopping</Link>{!store.user && <Link href="/login?next=/cart" className="tap link">Sign in to see a bag you saved</Link>}</div>
    {laterList}<div className="mt-10 grid gap-10"><ForYou /></div></div>;

  const groups = new Map<string, BagLine[]>();
  for (const line of quote?.lines ?? []) groups.set(line.seller_name, [...(groups.get(line.seller_name) ?? []), line]);
  const gone = quote?.problems.filter(p => p.code === "unavailable") ?? [];
  const blocked = Boolean(quote?.problems.length);
  const toFree = quote?.free_above_paise && quote.shipping_paise > 0 ? quote.free_above_paise - (quote.subtotal_paise - quote.discount_paise) : 0;

  return (
    <div className="wrap pt-6">
      <h1>Your bag <span className="font-normal text-slate">({plural(store.count, "item")})</span></h1>
      {error && <div className="note note-bad mt-4 flex items-center justify-between gap-3">{error}<button type="button" className="tap link" onClick={reload}>Try again</button></div>}
      <div className="mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-14">
        <div>
          {quote?.free_above_paise && quote.standard_paise > 0 ? <div className="rounded-lg bg-mist px-4 py-3">
            <p className="font-medium">{toFree > 0 ? <>Add {money(toFree)} more for free delivery</> : "Your order has free delivery"}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden><div className={`h-full rounded-full transition-[width] duration-300 ${toFree > 0 ? "bg-violet" : "bg-leaf"}`} style={{ width: `${toFree > 0 ? Math.max(4, 100 - toFree / quote.free_above_paise * 100) : 100}%` }} /></div>
          </div> : null}
          {!quote && !error && <div className="grid gap-4">{active.map(i => <div key={itemKey(i)} className="skeleton h-32" />)}</div>}
          {gone.map(g => { const key = itemKey({ product_id: g.product_id!, variant_id: g.variant_id ?? null }); return <div key={key} className="note note-bad mt-3 flex items-center justify-between gap-3"><span>{g.message}</span><button type="button" className="tap link" onClick={() => remove(key)}>Remove</button></div>; })}
          {[...groups].map(([seller, lines]) => (
            <section key={seller} className="mt-5" aria-label={`Items from ${seller}`}>
              {<h2 className="border-b pb-2 text-[1.05rem] font-medium">Sold by {seller}</h2>}
              <ul>{lines.map(l => { const key = itemKey(l); const item = active.find(i => itemKey(i) === key); const problem = quote?.problems.find(p => p.product_id === l.product_id && (p.variant_id ?? null) === l.variant_id); return (
                <li key={key} className="flex gap-4 border-b py-5">
                  <Link href={`/products/${l.slug}`} className="relative h-[124px] w-[98px] shrink-0 overflow-hidden rounded-md bg-mist" aria-hidden tabIndex={-1}><Photo src={l.image} alt="" sizes="98px" /></Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1"><Link href={`/products/${l.slug}`} className="font-medium leading-snug hover:underline">{l.name}</Link>
                      <button type="button" className="icon-btn -mr-3 -mt-2.5 text-slate" onClick={() => remove(key)} aria-label={`Remove ${l.name}`}><Trash2 size={19} /></button></div>
                    {l.variant_title && <p className="text-slate">{l.variant_title}</p>}
                    <Price price={l.unit_price_paise} mrp={l.mrp_paise} />
                    {problem && <p role="alert" className="font-medium text-alert">{problem.message}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-x-4">
                      <Stepper value={item?.quantity ?? l.quantity} max={Math.min(10, l.stock)} onChange={n => store.setQuantity(key, n)} name={l.name} />
                      <button type="button" className="tap link" onClick={() => store.setSaved(key, true)}>Save for later</button>
                    </div>
                  </div>
                </li>); })}</ul>
            </section>
          ))}
        </div>
        {quote && <aside className="mt-8 grid content-start gap-6 lg:sticky lg:top-[150px] lg:mt-0">
          <CouponBox applied={quote.coupon} error={coupon ? quote.coupon_error : null} onApply={apply} busy={loading} />
          <Totals quote={quote} busy={loading} />
          <div className="sticky bottom-[var(--bottom-nav)] z-20 -mx-[var(--gutter)] border-t bg-paper px-[var(--gutter)] py-3 lg:static lg:mx-0 lg:border-0 lg:p-0">
            {blocked ? <button type="button" className="btn btn-main w-full" disabled>Fix the items above to continue</button> : <Link href="/checkout" className="btn btn-main w-full">Go to checkout, {money(quote.total_paise)}</Link>}
          </div>
        </aside>}
      </div>
      {laterList}
    </div>
  );
}
