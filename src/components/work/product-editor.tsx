"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Camera, ImagePlus, Plus, Trash2 } from "lucide-react";
import { errorText } from "@/lib/errors";
import { shrinkImage } from "@/lib/image";
import { createClient } from "@/lib/supabase/client";
import { useStore } from "../store-provider";
import { FormFields, readForm, type FormField } from "./kit";

type V = { id?: string; colour: string; size: string; sku: string; price: string; stock: string; was?: number };
type Pic = { id?: string; src: string; file?: File; alt: string };
export type EditProduct = Record<string, unknown> & { id: string; name: string; category_id: string | null; approval_status: string; stock_quantity: number; is_active: boolean; specs: Record<string, string>; tags: string[]; product_images: { id: string; image_url: string; alt_text: string | null; sort_order: number }[]; product_variants: { id: string; colour: string | null; size: string | null; sku: string | null; price_paise: number | null; stock_quantity: number; sort_order: number }[]; product_category_links: { category_id: string }[] };
export type Options = { categories: { id: string; name: string; parent_id: string | null }[]; brands: { id: string; name: string }[] };

const slugify = (v: string) => v.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
/** Path inside the product-images bucket for a public URL of ours, or null for a photo hosted elsewhere. */
const pathOf = (url: string) => url.split("/product-images/")[1]?.split("?")[0] ?? null;

export function ProductEditor({ product: p, options, staff, sellerId, base, ai }: { product: EditProduct | null; options: Options; staff: boolean; sellerId: string; base: string; ai: boolean }) {
  const router = useRouter(); const { toast } = useStore(); const form = useRef<HTMLFormElement>(null);
  const [pics, setPics] = useState<Pic[]>([...(p?.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order).map(i => ({ id: i.id, src: i.image_url, alt: i.alt_text ?? "" })));
  const [variants, setVariants] = useState<V[]>([...(p?.product_variants ?? [])].sort((a, b) => a.sort_order - b.sort_order).map(v => ({ id: v.id, colour: v.colour ?? "", size: v.size ?? "", sku: v.sku ?? "", price: v.price_paise ? String(v.price_paise / 100) : "", stock: String(v.stock_quantity), was: v.stock_quantity })));
  const [busy, setBusy] = useState(""); const [error, setError] = useState("");
  const g = (k: string) => p?.[k];
  const tree = options.categories.filter(c => !c.parent_id).flatMap(c => [[c.id, c.name] as [string, string], ...options.categories.filter(x => x.parent_id === c.id).map(x => [x.id, `${c.name}: ${x.name}`] as [string, string])]);
  const basics: FormField[] = [
    { name: "name", label: "Product name", required: true, maxLength: 140, value: p?.name, wide: true, hint: "What it is, then what makes it different. For example: Oxidised silver jhumkas with pearl drops" },
    { name: "category_id", label: "Category", type: "select", options: [["", "Choose"], ...tree], value: p?.category_id, required: true }, { name: "brand_id", label: "Brand", type: "select", options: [["", "No brand"], ...options.brands.map(b => [b.id, b.name] as [string, string])], value: g("brand_id") },
    { name: "short_description", label: "One-line summary", maxLength: 200, value: g("short_description"), wide: true }, { name: "description", label: "Description", type: "textarea", maxLength: 5000, value: g("description") },
  ];
  const price: FormField[] = [
    { name: "price_paise", label: "Selling price (₹)", type: "rupees", required: true, min: 1, value: g("price_paise") }, { name: "compare_at_price_paise", label: "MRP (₹)", type: "rupees", value: g("compare_at_price_paise"), hint: "Leave empty if there is no discount" },
    { name: "sale_price_paise", label: "Timed offer price (₹)", type: "rupees", value: g("sale_price_paise") }, { name: "sale_ends_at", label: "Offer ends", type: "datetime", value: g("sale_ends_at") },
    ...(variants.length ? [] : [{ name: "stock", label: "Stock", type: "number", required: true, value: p?.stock_quantity ?? 1 } as FormField]), { name: "low_stock_threshold", label: "Warn me when stock reaches", type: "number", value: g("low_stock_threshold") ?? 3 }, { name: "sku", label: "SKU", maxLength: 60, value: g("sku") },
  ];
  const details: FormField[] = [
    { name: "colour", label: "Main colour", maxLength: 40, value: g("colour") }, { name: "material", label: "Material", maxLength: 80, value: g("material") }, { name: "size", label: "Size", maxLength: 60, value: g("size") }, { name: "dimensions", label: "Dimensions", maxLength: 80, value: g("dimensions"), hint: "For example 4 × 2 cm" },
    { name: "weight_grams", label: "Weight (g)", type: "number", min: 1, value: g("weight_grams") }, { name: "audience", label: "For", type: "select", options: [["everyone", "Everyone"], ["women", "Women"], ["men", "Men"], ["kids", "Kids"]], value: g("audience") ?? "everyone" }, { name: "warranty", label: "Warranty", maxLength: 100, value: g("warranty") },
    { name: "tags", label: "Search words", value: (p?.tags ?? []).join(", "), hint: "Separate with commas. Other words shoppers use, such as earring, kammal" },
    { name: "specs", label: "More details, one per line", type: "textarea", value: Object.entries(p?.specs ?? {}).map(([k, v]) => `${k}: ${v}`).join("\n"), hint: "For example Country of origin: India" }, { name: "care_instructions", label: "Care", type: "textarea", value: g("care_instructions") }, { name: "video_url", label: "YouTube video link", value: g("video_url"), wide: true },
  ];
  const selling: FormField[] = [
    { name: "return_days", label: "Days to return", type: "number", max: 60, value: g("return_days") ?? 7, hint: "0 means it cannot be returned" }, { name: "hsn_code", label: "HSN code", maxLength: 8, value: g("hsn_code") }, { name: "gst_percent", label: "GST included in the price (%)", type: "number", max: 40, value: Number(g("gst_bps") ?? 0) / 100 },
    { name: "cod_allowed", label: "Allow pay on delivery", type: "check", value: g("cod_allowed") ?? true }, { name: "allows_customization", label: "Shoppers can ask for a custom version", type: "check", value: g("allows_customization") }, { name: "customization_notes", label: "What can be customised?", type: "textarea", value: g("customization_notes") },
    ...(staff ? [{ name: "is_featured", label: "Show in Picked by the studio", type: "check", value: g("is_featured") } as FormField] : []), { name: "is_active", label: "Show in the shop", type: "check", value: p?.is_active ?? true },
  ];

  const addPics = (files: FileList | null) => void (async () => { if (!files?.length) return; setBusy("Preparing photos"); const next: Pic[] = []; try { for (const f of [...files].slice(0, 10 - pics.length)) { const small = await shrinkImage(f); next.push({ src: URL.createObjectURL(small), file: small, alt: "" }); } } catch (e) { toast((e as Error).message, { bad: true }); } setPics(x => [...x, ...next]); setBusy(""); })();
  const move = (i: number, by: number) => setPics(x => { const n = [...x]; const [one] = n.splice(i, 1); n.splice(i + by, 0, one); return n; });
  const setV = (i: number, k: keyof V, v: string) => setVariants(x => x.map((r, n) => (n === i ? { ...r, [k]: v } : r)));
  const fill = async () => {
    const pic = pics[0]; if (!pic) return; setBusy("Reading your photo");
    try {
      const body = new FormData(); body.append("photo", pic.file ?? await shrinkImage(new File([await (await fetch(pic.src)).blob()], "p", { type: "image/webp" }), 1200));
      const res = await fetch("/api/ai/listing", { method: "POST", body }); const d = await res.json(); if (!res.ok) throw new Error(d.error);
      for (const [k, v] of Object.entries(d as Record<string, string>)) { const el = form.current?.elements.namedItem(k) as HTMLInputElement | null; if (el && !el.value && v) el.value = v; }
      toast("Draft added to the empty fields. Check every detail before you save.");
    } catch (e) { toast((e as Error).message, { bad: true }); } setBusy("");
  };

  const save = async (draft: boolean) => {
    const el = form.current!; if (!draft && !el.reportValidity()) return; setError("");
    const all = [...basics, ...price, ...details, ...selling]; const { stock, gst_percent, specs, tags, ...v } = readForm(el, all) as Record<string, any>;
    if (!v.name) { setError("Add a product name first."); return; }
    if (!draft && !pics.length) { setError("Add at least one photo."); return; }
    if (v.compare_at_price_paise && v.compare_at_price_paise < (v.price_paise ?? 0)) { setError("The MRP cannot be lower than the selling price."); return; }
    if (variants.some(x => !x.colour.trim() && !x.size.trim())) { setError("Give every option a colour or a size."); return; }
    const db = createClient();
    const row = { ...v, price_paise: v.price_paise ?? 0, low_stock_threshold: v.low_stock_threshold ?? 0, return_days: v.return_days ?? 0, gst_bps: Math.round((gst_percent ?? 0) * 100), tags: String(tags ?? "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 20), specs: Object.fromEntries(String(specs ?? "").split("\n").map(l => { const at = l.indexOf(":"); return at < 0 ? [] : [l.slice(0, at), l.slice(at + 1)]; }).filter(x => x[0]?.trim() && x[1]?.trim()).map(x => [x[0].trim().slice(0, 60), x[1].trim().slice(0, 200)])) };
    const check = <T extends { error: unknown }>(r: T) => { if (r.error) throw r.error; return r; };
    try {
      setBusy("Saving"); let id = p?.id;
      if (id) check(await db.from("products").update(row).eq("id", id));
      else id = check(await db.from("products").insert({ ...row, seller_id: sellerId, slug: `${slugify(v.name)}-${crypto.randomUUID().slice(0, 5)}`, approval_status: "draft", stock_quantity: variants.length ? 0 : stock ?? 0 }).select("id").single()).data!.id as string;
      // Options first: removed ones go, the rest are added or changed. Stock on existing ones moves by the difference, so a sale made meanwhile is not lost.
      const gone = (p?.product_variants ?? []).filter(x => !variants.some(y => y.id === x.id)).map(x => x.id);
      if (gone.length) check(await db.from("product_variants").delete().in("id", gone));
      for (const [n, x] of variants.entries()) {
        const vr = { colour: x.colour.trim() || null, size: x.size.trim() || null, sku: x.sku.trim() || null, price_paise: x.price ? Math.round(Number(x.price) * 100) : null, sort_order: n };
        if (x.id) { check(await db.from("product_variants").update(vr).eq("id", x.id)); const by = Number(x.stock || 0) - (x.was ?? 0); if (by) check(await db.rpc("adjust_stock", { p_product: id, p_variant: x.id, p_delta: by, p_reason: "Edited in product form" })); }
        else check(await db.from("product_variants").insert({ ...vr, product_id: id, stock_quantity: Number(x.stock || 0) }));
      }
      if (p && !variants.length && stock !== null && stock !== p.stock_quantity) check(await db.rpc("adjust_stock", { p_product: id, p_variant: null, p_delta: stock - p.stock_quantity, p_reason: "Edited in product form" }));
      const removed = (p?.product_images ?? []).filter(x => !pics.some(y => y.id === x.id));
      if (removed.length) { check(await db.from("product_images").delete().in("id", removed.map(x => x.id))); const paths = removed.map(x => pathOf(x.image_url)).filter((x): x is string => Boolean(x)); if (paths.length) await db.storage.from("product-images").remove(paths); }
      for (const [n, pic] of pics.entries()) {
        const alt_text = (pic.alt || `${v.name}, photo ${n + 1}`).slice(0, 200);
        if (pic.id) check(await db.from("product_images").update({ sort_order: n, is_primary: n === 0, alt_text }).eq("id", pic.id));
        else { setBusy(`Uploading photo ${n + 1} of ${pics.length}`); const path = `${id}/${crypto.randomUUID()}.${pic.file!.name.split(".").pop()}`; check(await db.storage.from("product-images").upload(path, pic.file!, { contentType: pic.file!.type, cacheControl: "31536000" })); check(await db.from("product_images").insert({ product_id: id, image_url: db.storage.from("product-images").getPublicUrl(path).data.publicUrl, sort_order: n, is_primary: n === 0, alt_text })); }
      }
      if (!draft && (!p || p.approval_status === "draft" || p.approval_status === "rejected")) check(await db.from("products").update({ approval_status: staff ? "approved" : "pending" }).eq("id", id));
      toast(draft ? "Draft saved" : staff ? "Product saved" : "Product saved. New listings and changed descriptions are checked before shoppers see them.");
      router.push(base); router.refresh();
    } catch (e) { setError(errorText(e)); setBusy(""); }
  };

  const block = "panel mb-4"; const isDraft = !p || p.approval_status === "draft";
  return <form ref={form} className="max-w-[860px]" onSubmit={e => { e.preventDefault(); void save(false); }}>
    <section className={block}><h2>Photos</h2><p className="mt-1 text-slate">Up to 10. The first one is the cover. Use daylight and a plain background.</p>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{pics.map((pic, i) => <li key={pic.src}><div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-mist">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={pic.src} alt={pic.alt || `Photo ${i + 1}`} className="h-full w-full object-cover" />{i === 0 && <span className="tag absolute left-2 top-2 bg-white">Cover</span>}</div>
        <div className="flex justify-between"><button type="button" className="icon-btn disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move photo ${i + 1} earlier`}><ArrowLeft size={18} /></button><button type="button" className="icon-btn" onClick={() => setPics(x => x.filter((_, n) => n !== i))} aria-label={`Remove photo ${i + 1}`}><Trash2 size={18} /></button><button type="button" className="icon-btn disabled:opacity-30" disabled={i === pics.length - 1} onClick={() => move(i, 1)} aria-label={`Move photo ${i + 1} later`}><ArrowRight size={18} /></button></div></li>)}</ul>
      <div className="mt-2 flex flex-wrap gap-3">{pics.length < 10 && <><label className="btn btn-line cursor-pointer focus-within:outline-3 focus-within:outline-violet"><Camera size={19} aria-hidden />Take a photo<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={e => { addPics(e.target.files); e.target.value = ""; }} /></label><label className="btn btn-line cursor-pointer focus-within:outline-3 focus-within:outline-violet"><ImagePlus size={19} aria-hidden />Choose photos<input type="file" accept="image/*" multiple className="sr-only" aria-label="Choose photos" onChange={e => { addPics(e.target.files); e.target.value = ""; }} /></label></>}
        {ai && pics.length > 0 && <button type="button" className="btn btn-soft" disabled={Boolean(busy)} onClick={() => void fill()}>Draft details from the cover photo</button>}</div></section>
    <section className={block}><h2 className="mb-4">About the product</h2><FormFields fields={basics} /></section>
    <section className={block}><h2 className="mb-4">Price and stock</h2><FormFields fields={price} />
      <h3 className="mt-7">Colours and sizes</h3><p className="text-slate">Add these only if shoppers must choose. Each one has its own stock.</p>
      <ul className="mt-3 grid gap-4">{variants.map((x, i) => <li key={x.id ?? i} className="grid grid-cols-2 gap-3 rounded-lg bg-mist p-3 sm:grid-cols-[1fr_1fr_1fr_1fr_90px_44px]">{([["colour", "Colour", "text"], ["size", "Size", "text"], ["sku", "SKU", "text"], ["price", "Price if different", "number"], ["stock", "Stock", "number"]] as const).map(([k, l, t]) => <label key={k} className="field"><span>{l}</span><input className="input" type={t} min={0} step={k === "price" ? "0.01" : undefined} maxLength={40} value={x[k]} onChange={e => setV(i, k, e.target.value)} /></label>)}<button type="button" className="icon-btn self-end justify-self-end" onClick={() => setVariants(v => v.filter((_, n) => n !== i))} aria-label={`Remove option ${i + 1}`}><Trash2 size={19} /></button></li>)}</ul>
      <button type="button" className="btn btn-line btn-sm mt-3" onClick={() => setVariants(v => [...v, { colour: "", size: "", sku: "", price: "", stock: "1" }])}><Plus size={18} aria-hidden />Add an option</button></section>
    <section className={block}><h2 className="mb-4">Details</h2><FormFields fields={details} /></section>
    <section className={block}><h2 className="mb-4">Selling</h2><FormFields fields={selling} /></section>
    <div className="sticky bottom-[var(--bottom-nav)] z-20 -mx-[var(--gutter)] border-t bg-paper px-[var(--gutter)] py-3 lg:bottom-4 lg:mx-0 lg:rounded-xl lg:border lg:px-5 lg:shadow-lift">{error && <p role="alert" className="note note-bad mb-3">{error}</p>}
      <div className="flex gap-3"><button className="btn btn-main flex-1 sm:flex-none" disabled={Boolean(busy)}>{busy || (isDraft ? (staff ? "Publish product" : "Send for approval") : "Save changes")}</button>{isDraft && <button type="button" className="btn btn-line" disabled={Boolean(busy)} onClick={() => void save(true)}>Save draft</button>}</div></div>
  </form>;
}
