"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowDownUp, LayoutGrid, List, SlidersHorizontal, X } from "lucide-react";
import type { Facet, SearchResult } from "@/lib/types";
import { listFilters, sorts } from "@/lib/filters";
import { money, plural } from "@/lib/format";
import { Sheet } from "./sheet";

type Facets = SearchResult["facets"];
const names: Record<string, string> = { brand: "Brand", colour: "Colour", size: "Size", material: "Material", sellers: "Seller" };
const facetOf = (f: Facets, key: string): Facet[] => ({ brand: f.brands, colour: f.colours, size: f.sizes, material: f.materials, sellers: f.sellers })[key] ?? [];
const swatch: Record<string, string> = { violet: "#6158bd", black: "#111", navy: "#1c2a5e", blue: "#2b62c9", brown: "#6b4226", green: "#2f7d4f", maroon: "#7a1f2e", rose: "#e3a1ad", tan: "#c79a6b", teal: "#1d7d80", white: "#fff", red: "#c2272d", gold: "#c9a227", silver: "#c0c5cf", pink: "#ee8fb0", yellow: "#efc72c", orange: "#e8792b", grey: "#8a8f9c", beige: "#e3d5bd", purple: "#7a3ea1" };

export function Filters({ facets, total, path }: { facets: Facets; total: number; path: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [open, setOpen] = useState<"filter" | "sort" | null>(null);
  const [pending, start] = useTransition();

  const change = (edit: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(params); edit(next); next.delete("page");
    start(() => router.push(`${path}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };
  const set = (key: string, value: string | null) => change(p => (value ? p.set(key, value) : p.delete(key)));
  const chosen = (key: string) => params.get(key)?.split(",").filter(Boolean) ?? [];
  const toggle = (key: string, value: string) => { const now = chosen(key); set(key, (now.includes(value) ? now.filter(v => v !== value) : [...now, value]).join(",") || null); };

  const active: { label: string; remove: () => void }[] = [
    ...listFilters.flatMap(k => chosen(k).map(v => ({ label: facetOf(facets, k).find(f => f.value === v)?.label ?? v, remove: () => toggle(k, v) }))),
    ...(params.get("min") || params.get("max") ? [{ label: `${params.get("min") ? `₹${params.get("min")}` : "₹0"} to ${params.get("max") ? `₹${params.get("max")}` : "any"}`, remove: () => change(p => { p.delete("min"); p.delete("max"); }) }] : []),
    ...(params.get("rating") ? [{ label: `${params.get("rating")} stars and up`, remove: () => set("rating", null) }] : []),
    ...(params.get("discount") ? [{ label: `${params.get("discount")}% off or more`, remove: () => set("discount", null) }] : []),
    ...(params.get("audience") ? [{ label: { women: "Women", men: "Men", kids: "Kids" }[params.get("audience")!] ?? "", remove: () => set("audience", null) }] : []),
    ...(params.get("in_stock") ? [{ label: "In stock", remove: () => set("in_stock", null) }] : []),
    ...(params.get("deals") ? [{ label: "On offer", remove: () => set("deals", null) }] : []),
  ];
  const clear = () => { const keep = new URLSearchParams(); for (const k of ["q", "sort", "view"]) if (params.get(k)) keep.set(k, params.get(k)!); start(() => router.push(`${path}${keep.size ? `?${keep}` : ""}`, { scroll: false })); };
  const sort = params.get("sort") ?? "relevance";
  const list = params.get("view") === "list";

  const body = <FilterFields facets={facets} chosen={chosen} toggle={toggle} set={set} params={params} change={change} />;
  return <>
    <div className="sticky top-[var(--header,113px)] z-30 -mx-[var(--gutter)] mb-4 border-b bg-paper px-[var(--gutter)] lg:hidden">
      <div className="grid grid-cols-[1fr_1fr_auto] divide-x">
        <button type="button" className="tap justify-center gap-2 font-medium" onClick={() => setOpen("sort")}><ArrowDownUp size={18} aria-hidden />Sort</button>
        <button type="button" className="tap justify-center gap-2 font-medium" onClick={() => setOpen("filter")}><SlidersHorizontal size={18} aria-hidden />Filter{active.length > 0 && ` (${active.length})`}</button>
        <button type="button" className="tap w-14 justify-center" onClick={() => set("view", list ? null : "list")} aria-label={list ? "Show as grid" : "Show as list"}>{list ? <LayoutGrid size={19} /> : <List size={20} />}</button>
      </div>
    </div>
    <p className="mb-3 text-slate lg:hidden" aria-live="polite">{pending ? "Updating" : plural(total, "product")}</p>
    {active.length > 0 && <div className="rail mb-4 lg:col-start-2 lg:row-start-1 lg:mx-0 lg:flex-wrap lg:px-0">
      {active.map(a => <button type="button" key={a.label} className="chip" onClick={a.remove} aria-label={`Remove filter ${a.label}`}>{a.label}<X size={16} aria-hidden /></button>)}
      <button type="button" className="tap link px-2" onClick={clear}>Clear all</button>
    </div>}
    <aside aria-label="Filters" className="hidden lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:block">
      <label className="field mb-6"><span>Sort by</span><select className="input" value={sort} onChange={e => set("sort", e.target.value === "relevance" ? null : e.target.value)}>{sorts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <div className="mb-4 flex gap-2"><button type="button" className="chip" aria-pressed={!list} onClick={() => set("view", null)}><LayoutGrid size={17} aria-hidden />Grid</button><button type="button" className="chip" aria-pressed={list} onClick={() => set("view", "list")}><List size={18} aria-hidden />List</button></div>
      {body}
    </aside>
    <Sheet open={open === "sort"} onClose={() => setOpen(null)} title="Sort by">
      {sorts.map(([v, l]) => <label key={v} className="check"><input type="radio" name="sort" checked={sort === v} onChange={() => { set("sort", v === "relevance" ? null : v); setOpen(null); }} />{l}</label>)}
    </Sheet>
    <Sheet open={open === "filter"} onClose={() => setOpen(null)} title="Filter" foot={<><button type="button" className="btn btn-line" onClick={clear} disabled={!active.length}>Clear</button><button type="button" className="btn btn-main" onClick={() => setOpen(null)}>{pending ? "Updating" : `Show ${plural(total, "product")}`}</button></>}>
      {body}
    </Sheet>
  </>;
}

function FilterFields({ facets, chosen, toggle, set, params, change }: { facets: Facets; chosen: (k: string) => string[]; toggle: (k: string, v: string) => void; set: (k: string, v: string | null) => void; params: URLSearchParams; change: (e: (p: URLSearchParams) => void) => void }) {
  const group = "border-b py-1 last:border-0";
  const head = "tap w-full list-none justify-between text-[1.06rem] font-semibold after:text-xl after:font-normal after:content-['+'] [[open]>&]:after:content-['−'] [&::-webkit-details-marker]:hidden";
  const radio = (key: string, options: [string, string][]) => options.map(([v, l]) => <button type="button" key={v} className="chip" aria-pressed={params.get(key) === v} onClick={() => set(key, params.get(key) === v ? null : v)}>{l}</button>);
  return <div>
    <details open className={group}>
      <summary className={head}>Price</summary>
      <form className="flex items-end gap-2 pb-4" key={`${params.get("min")}-${params.get("max")}`} onSubmit={e => { e.preventDefault(); const d = new FormData(e.currentTarget); change(p => { for (const k of ["min", "max"]) { const v = String(d.get(k) ?? "").replace(/\D/g, ""); if (v) p.set(k, v); else p.delete(k); } }); }}>
        <label className="field flex-1"><span className="hint">From ₹</span><input name="min" inputMode="numeric" className="input" defaultValue={params.get("min") ?? ""} placeholder={facets.min_price != null ? String(Math.floor(facets.min_price / 100)) : "0"} /></label>
        <label className="field flex-1"><span className="hint">To ₹</span><input name="max" inputMode="numeric" className="input" defaultValue={params.get("max") ?? ""} placeholder={facets.max_price != null ? money(facets.max_price).replace(/[₹,]/g, "") : ""} /></label>
        <button className="btn btn-line px-3">Set</button>
      </form>
    </details>
    {listFilters.map((key, i) => { const options = facetOf(facets, key); return options.length > 0 && (
      <details key={key} open={i < 2 || chosen(key).length > 0} className={group}>
        <summary className={head}>{names[key]}</summary>
        <div className="max-h-[300px] overflow-y-auto pb-3">
          {options.map(o => <label key={o.value} className="check"><input type="checkbox" checked={chosen(key).includes(o.value)} onChange={() => toggle(key, o.value)} />
            {key === "colour" && swatch[o.value] && <span className="mt-0.5 h-5 w-5 rounded-full border border-silver" style={{ background: swatch[o.value] }} aria-hidden />}
            <span className="flex-1">{o.label}</span><span className="text-slate">{o.count}</span></label>)}
        </div>
      </details>); })}
    <details open={Boolean(params.get("audience"))} className={group}><summary className={head}>For</summary><div className="flex flex-wrap gap-2 pb-4">{radio("audience", [["women", "Women"], ["men", "Men"], ["kids", "Kids"]])}</div></details>
    <details open={Boolean(params.get("rating"))} className={group}><summary className={head}>Rating</summary><div className="flex flex-wrap gap-2 pb-4">{radio("rating", [["4", "4 stars and up"], ["3", "3 stars and up"]])}</div></details>
    <details open={Boolean(params.get("discount"))} className={group}><summary className={head}>Discount</summary><div className="flex flex-wrap gap-2 pb-4">{radio("discount", [["10", "10% or more"], ["25", "25% or more"], ["50", "50% or more"]])}</div></details>
    <div className="pt-2">
      <label className="check"><input type="checkbox" checked={params.get("in_stock") === "1"} onChange={e => set("in_stock", e.target.checked ? "1" : null)} />Only show products in stock</label>
      <label className="check"><input type="checkbox" checked={params.get("deals") === "1"} onChange={e => set("deals", e.target.checked ? "1" : null)} />Only show offers</label>
    </div>
  </div>;
}
