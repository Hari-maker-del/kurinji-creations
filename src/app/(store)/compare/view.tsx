"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Scale } from "lucide-react";
import { PetalIcon } from "@/components/petals";
import { Photo } from "@/components/photo";
import { Price, Rating } from "@/components/product-card";
import { useStore } from "@/components/store-provider";
import { createClient } from "@/lib/supabase/client";
import type { ProductCard, SearchResult } from "@/lib/types";

type Row = ProductCard & { extra: { size: string | null; dimensions: string | null; warranty: string | null; return_days: number; care_instructions: string | null; weight_grams: number | null; specs: Record<string, string> | null } };

export function CompareView() {
  const { compare, toggleCompare, clearCompare, addToBag, ready } = useStore();
  const [rows, setRows] = useState<Row[] | null>(null);
  const ids = compare.join();
  useEffect(() => {
    if (!ready) return;
    if (!ids) { setRows([]); return; }
    void (async () => {
      const db = createClient(); const list = ids.split(",");
      const [a, b] = await Promise.all([db.rpc("search_products", { f: { ids: list } }), db.from("products").select("id,size,dimensions,warranty,return_days,care_instructions,weight_grams,specs").in("id", list)]);
      setRows(list.flatMap(id => { const card = (a.data as SearchResult | null)?.items.find(i => i.id === id); const extra = b.data?.find(x => x.id === id); return card && extra ? [{ ...card, extra }] : []; }));
    })();
  }, [ids, ready]);
  if (!rows) return <div className="wrap pt-6"><h1>Compare</h1><div className="skeleton mt-5 h-80" /></div>;
  if (!rows.length) return <div className="wrap grid justify-items-center gap-3 py-16 text-center"><PetalIcon icon={Scale} /><h1>Nothing to compare yet</h1><p className="max-w-[40ch] text-slate">Tap Compare on up to four products to see them side by side.</p><Link href="/shop" className="btn btn-main mt-2">Browse products</Link></div>;
  const specs = [...new Set(rows.flatMap(r => Object.keys(r.extra.specs ?? {})))];
  const facts: [string, (r: Row) => string | number | null | undefined][] = [["Brand", r => r.brand], ["Material", r => r.material], ["Colour", r => r.colour], ["Size", r => r.extra.size], ["Dimensions", r => r.extra.dimensions], ["Weight", r => r.extra.weight_grams && `${r.extra.weight_grams} g`], ["Warranty", r => r.extra.warranty], ["Returns", r => (r.extra.return_days ? `${r.extra.return_days} days` : "Not returnable")], ["Care", r => r.extra.care_instructions], ...specs.map(s => [s, (r: Row) => r.extra.specs?.[s]] as [string, (r: Row) => string | undefined])];
  return (
    <div className="wrap pt-6">
      <div className="flex items-center justify-between gap-4"><h1>Compare</h1><button type="button" className="tap link" onClick={clearCompare}>Clear all</button></div>
      <div className="-mx-[var(--gutter)] mt-4 overflow-x-auto px-[var(--gutter)]" tabIndex={0} role="region" aria-label="Comparison table">
        <table className="w-full table-fixed border-collapse text-left" style={{ minWidth: 100 + rows.length * 165 }}>
          <colgroup><col style={{ width: 100 }} />{rows.map(r => <col key={r.id} />)}</colgroup>
          <thead><tr><td />{rows.map(r => <th key={r.id} scope="col" className="p-2 align-top font-normal">
            <Link href={`/products/${r.slug}`} className="block"><span className="relative block aspect-[4/5] overflow-hidden rounded-md bg-mist"><Photo src={r.images[0]} alt="" sizes="220px" /></span><span className="mt-2 block font-medium leading-snug">{r.name}</span></Link>
            <Price price={r.price_paise} mrp={r.mrp_paise} /><Rating rating={r.rating} count={r.ratings} />
            <div className="mt-2 grid gap-1">{r.stock === 0 ? <span className="tag tag-bad justify-self-start">Sold out</span> : r.has_variants ? <Link href={`/products/${r.slug}`} className="btn btn-line btn-sm">Choose options</Link> : <button type="button" className="btn btn-main btn-sm" onClick={() => addToBag({ product_id: r.id })}>Add to bag</button>}<button type="button" className="tap link justify-self-start" onClick={() => toggleCompare(r.id)}>Remove<span className="sr-only"> {r.name}</span></button></div></th>)}</tr></thead>
          <tbody>{facts.filter(([, get]) => rows.some(r => get(r))).map(([name, get]) => <tr key={name} className="border-t align-top"><th scope="row" className="py-3 pr-2 font-medium text-slate">{name}</th>{rows.map(r => <td key={r.id} className="break-words p-2 py-3">{get(r) || <span className="text-slate">Not given</span>}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
