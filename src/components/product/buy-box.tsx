"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, Heart, MessageCircle, Minus, Plus, Scale, Share2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { whatsappLink } from "@/lib/brand";
import { errorText } from "@/lib/errors";
import { money, shortDay } from "@/lib/format";
import { swatch } from "@/lib/colours";
import { shrinkImage } from "@/lib/image";
import type { Variant } from "@/lib/types";
import { remember } from "../for-you";
import { Price } from "../product-card";
import { Sheet } from "../sheet";
import { readJson, useStore, writeJson } from "../store-provider";

type Product = { id: string; name: string; price: number; mrp: number; stock: number; photo: string | null; saleEnds: string | null; colour: string | null; customisable: boolean; customNotes: string | null };
type Pin = { valid: boolean; serviceable: boolean; known: boolean; min_date?: string; max_date?: string; cod?: boolean; express?: boolean };
export type CustomRequest = { name: string; colour: string; text: string; photo?: string };
export const CUSTOM = "kurinji_custom_v1";

export function BuyBox({ product: p, variants }: { product: Product; variants: Variant[] }) {
  const router = useRouter();
  const store = useStore();
  const colours = useMemo(() => [...new Set(variants.map(v => v.colour).filter((c): c is string => Boolean(c)))], [variants]);
  const sizes = useMemo(() => [...new Set(variants.map(v => v.size).filter((s): s is string => Boolean(s)))], [variants]);
  const [colour, setColour] = useState<string | null>(colours.length === 1 ? colours[0] : null);
  const [size, setSize] = useState<string | null>(sizes.length === 1 ? sizes[0] : null);
  const [quantity, setQuantity] = useState(1);
  const [missing, setMissing] = useState("");
  const [bar, setBar] = useState(false);
  const [custom, setCustom] = useState(false);
  const [saved, setSaved] = useState<CustomRequest | null>(null);
  const [pin, setPin] = useState("");
  const [delivery, setDelivery] = useState<Pin | null>(null);
  const [checking, setChecking] = useState(false);
  const main = useRef<HTMLDivElement>(null);
  const buttons = useRef<HTMLDivElement>(null);

  const variant = variants.find(v => (v.colour ?? null) === (colours.length ? colour : null) && (v.size ?? null) === (sizes.length ? size : null));
  const chosen = !variants.length || Boolean(variant);
  const stock = variants.length ? variant?.stock_quantity ?? variants.reduce((n, v) => n + v.stock_quantity, 0) : p.stock;
  const price = variant?.price_paise ?? p.price;
  const wished = store.wishlist.includes(p.id);
  const comparing = store.compare.includes(p.id);
  const left = (c: string | null, s: string | null) => variants.filter(v => (!c || v.colour === c) && (!s || v.size === s)).reduce((n, v) => n + v.stock_quantity, 0);

  useEffect(() => {
    remember(p.id);
    const viewed = sessionStorage.getItem("kurinji_viewed") ?? "";
    if (!viewed.includes(p.id)) { sessionStorage.setItem("kurinji_viewed", `${viewed},${p.id}`); void createClient().rpc("track_view", { p_id: p.id }).then(() => {}); }
    setSaved(readJson<Record<string, CustomRequest>>(CUSTOM, {})[p.id] ?? null);
    const known = localStorage.getItem("kurinji_pincode");
    if (known) { setPin(known); void check(known); }
  }, [p.id]);

  // The bottom buy bar is there whenever the main buttons are not on screen, so buying is always one tap away.
  useEffect(() => {
    const el = buttons.current; if (!el) return;
    const watch = new IntersectionObserver(([e]) => setBar(!e.isIntersecting), { threshold: 0.5, rootMargin: "0px 0px -20px" });
    watch.observe(el); return () => watch.disconnect();
  }, []);
  useEffect(() => { document.documentElement.style.setProperty("--buy-bar", bar ? "72px" : "0px"); return () => { document.documentElement.style.removeProperty("--buy-bar"); }; }, [bar]);

  async function check(code: string) {
    if (!/^[1-9]\d{5}$/.test(code)) { setDelivery({ valid: false, serviceable: false, known: false }); return; }
    setChecking(true);
    const { data } = await createClient().rpc("check_pincode", { p_pin: code });
    setDelivery(data); setChecking(false);
    try { localStorage.setItem("kurinji_pincode", code); } catch { /* not essential */ }
  }

  const need = () => {
    const what = [colours.length && !colour ? "a colour" : "", sizes.length && !size ? "a size" : ""].filter(Boolean).join(" and ");
    if (chosen) return false;
    setMissing(what ? `Choose ${what} first.` : "That colour and size are not made together. Choose another.");
    main.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    return true;
  };
  const add = () => { if (need()) return; store.addToBag({ product_id: p.id, variant_id: variant?.id ?? null, quantity, photo: p.photo, name: [p.name, variant?.colour, variant?.size].filter(Boolean).join(", ") }); };
  const buyNow = () => {
    if (need()) return;
    sessionStorage.setItem("kurinji_buy_now", JSON.stringify([{ product_id: p.id, variant_id: variant?.id ?? null, quantity, saved: false }]));
    router.push("/checkout?now=1");
  };
  const alertMe = async () => {
    if (!store.user) { router.push(`/login?next=${encodeURIComponent(location.pathname)}`); return; }
    const { error } = await createClient().from("stock_alerts").upsert({ user_id: store.user.id, product_id: p.id }, { ignoreDuplicates: true });
    if (error) store.toast(errorText(error), { bad: true }); else store.toast("We will notify you when it is back");
  };
  const share = async () => {
    const url = location.origin + location.pathname;
    try { if (navigator.share) await navigator.share({ title: p.name, url }); else { await navigator.clipboard.writeText(url); store.toast("Link copied"); } } catch { /* closed the share menu */ }
  };

  const actions = stock === 0
    ? <button type="button" className="btn btn-main col-span-2" onClick={() => void alertMe()}><BellRing size={19} aria-hidden />Tell me when it is back</button>
    : <><button type="button" className="btn btn-line" onClick={add}>Add to bag</button><button type="button" className="btn btn-main" onClick={buyNow}>Buy now</button></>;

  return <>
    <div className="mt-3"><Price price={price} mrp={Math.max(p.mrp, price)} large /><p className="hint">Includes all taxes{p.saleEnds && !variant?.price_paise ? `. Offer ends ${shortDay(p.saleEnds)}` : ""}</p></div>

    <div ref={main}>
      {colours.length > 0 && <fieldset className="mt-5"><legend className="label mb-2">Colour{colour && `: ${colour}`}</legend><div className="flex flex-wrap gap-2">
        {colours.map(c => <button type="button" key={c} className={`chip ${left(c, size) === 0 ? "text-slate line-through" : ""}`} aria-pressed={colour === c} onClick={() => { setColour(c); setMissing(""); }}>{swatch[c.toLowerCase()] && <span className="-ml-1 h-5 w-5 rounded-full border border-silver" style={{ background: swatch[c.toLowerCase()] }} aria-hidden />}{c}</button>)}</div></fieldset>}
      {sizes.length > 0 && <fieldset className="mt-5"><legend className="label mb-2">Size{size && `: ${size}`}</legend><div className="flex flex-wrap gap-2">
        {sizes.map(s => <button type="button" key={s} className={`chip min-w-12 justify-center ${left(colour, s) === 0 ? "text-slate line-through" : ""}`} aria-pressed={size === s} onClick={() => { setSize(s); setMissing(""); }}>{s}</button>)}</div></fieldset>}
      {missing && <p role="alert" className="note note-bad mt-3">{missing}</p>}

      {stock > 0 && <div className="mt-5 flex items-center gap-4">
        <span className="label" id="qty">Quantity</span>
        <Stepper value={quantity} max={Math.min(10, stock)} onChange={setQuantity} name={p.name} />
        {stock <= 3 && <span className="font-medium text-amber">Only {stock} left</span>}
      </div>}
      {p.customisable && stock > 0 && <button type="button" className="tap link mt-3" onClick={() => setCustom(true)}>{saved ? "Edit your custom request" : "Ask for a custom colour or design"}</button>}

      <div ref={buttons} className="mt-5 grid grid-cols-2 gap-3">{actions}</div>
      {stock === 0 && <p className="mt-3 text-slate">This is sold out right now.</p>}
    </div>

    <div className="mt-3 grid grid-cols-3 text-[.95rem]">
      <button type="button" className="tap justify-center gap-2" aria-pressed={wished} onClick={() => store.toggleWish(p.id)}><Heart size={19} className={wished ? "pop fill-violet text-violet" : ""} aria-hidden />{wished ? "Saved" : "Save"}</button>
      <button type="button" className="tap justify-center gap-2" aria-pressed={comparing} onClick={() => store.toggleCompare(p.id)}><Scale size={19} className={comparing ? "text-violet" : ""} aria-hidden />{comparing ? "Comparing" : "Compare"}</button>
      <button type="button" className="tap justify-center gap-2" onClick={() => void share()}><Share2 size={19} aria-hidden />Share</button>
    </div>

    <form className="mt-4 rounded-lg bg-mist p-4" onSubmit={e => { e.preventDefault(); void check(pin); }}>
      <label htmlFor="pin" className="label">Check delivery to your PIN code</label>
      <div className="mt-2 flex gap-2"><input id="pin" className="input min-w-0 flex-1" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={pin} placeholder="6-digit PIN code" onChange={e => { setPin(e.target.value.replace(/\D/g, "")); setDelivery(null); }} /><button className="btn btn-line" disabled={checking}>{checking ? "Checking" : "Check"}</button></div>
      <div aria-live="polite">{delivery && <p className={`mt-2 font-medium ${delivery.serviceable ? "text-leaf" : "text-alert"}`}>
        {!delivery.valid ? "Enter a valid 6-digit PIN code." : !delivery.serviceable ? "We do not deliver to this PIN code yet." : delivery.min_date && delivery.max_date ? `Estimated delivery ${shortDay(delivery.min_date)} to ${shortDay(delivery.max_date)}${delivery.express ? ". Express available" : ""}${delivery.cod ? ". Pay on delivery available" : ""}` : "We deliver here. The date is confirmed when your order is packed."}</p>}</div>
    </form>
    <p className="mt-3 flex flex-wrap gap-x-6"><a className="tap link gap-2" target="_blank" rel="noreferrer" href={whatsappLink(`Hello Kurinji Creations, I have a question about ${p.name}.`, store.whatsapp)}><MessageCircle size={18} aria-hidden />Ask on WhatsApp</a><Link className="tap link" href="#questions">Ask a question</Link></p>

    {bar && <div className="no-print fixed inset-x-0 z-30 border-t bg-paper shadow-[0_-8px_20px_-10px_rgb(16_24_58/.22)]" style={{ bottom: "var(--bottom-nav)" }}>
      <div className="wrap flex h-[71px] items-center gap-3">
        <div className="hidden min-w-0 flex-1 sm:block"><p className="truncate font-medium">{p.name}</p><p className="font-semibold tabular-nums">{money(price)}</p></div>
        <div className="grid w-full grid-cols-2 gap-3 sm:w-[360px]">{actions}</div>
      </div>
    </div>}
    {p.customisable && <CustomSheet open={custom} onClose={() => setCustom(false)} product={p} now={saved} onSave={setSaved} />}
  </>;
}

export function Stepper({ value, max, onChange, name, busy }: { value: number; max: number; onChange: (n: number) => void; name: string; busy?: boolean }) {
  return <div className="inline-flex items-center rounded-[10px] border-[1.5px] border-silver">
    <button type="button" className="grid h-11 w-11 place-items-center disabled:opacity-35" disabled={value <= 1 || busy} onClick={() => onChange(value - 1)} aria-label={`Fewer of ${name}`}><Minus size={18} /></button>
    <output className="w-8 text-center font-semibold tabular-nums" aria-label="Quantity">{value}</output>
    <button type="button" className="grid h-11 w-11 place-items-center disabled:opacity-35" disabled={value >= max || busy} onClick={() => onChange(value + 1)} aria-label={`More of ${name}`}><Plus size={18} /></button>
  </div>;
}

function CustomSheet({ open, onClose, product, now, onSave }: { open: boolean; onClose: () => void; product: Product; now: CustomRequest | null; onSave: (r: CustomRequest | null) => void }) {
  const { toast } = useStore();
  const [photo, setPhoto] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  useEffect(() => setPhoto(now?.photo), [now]);
  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const body = new FormData(); body.append("file", await shrinkImage(file));
      const res = await fetch("/api/customisation-reference", { method: "POST", body }); const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPhoto(data.url);
    } catch (e) { toast(e instanceof Error ? e.message : "The photo could not be uploaded.", { bad: true }); }
    setBusy(false);
  };
  const save = (request: CustomRequest | null) => { const all = readJson<Record<string, CustomRequest>>(CUSTOM, {}); if (request) all[product.id] = request; else delete all[product.id]; writeJson(CUSTOM, all); onSave(request); onClose(); };
  return <Sheet open={open} onClose={onClose} title="Custom request" foot={<><button type="button" className="btn btn-line" onClick={() => now ? save(null) : onClose()}>{now ? "Remove" : "Cancel"}</button><button form="custom-form" className="btn btn-main" disabled={busy}>Save request</button></>}>
    <form id="custom-form" className="grid gap-4" onSubmit={e => { e.preventDefault(); const d = new FormData(e.currentTarget); const colour = String(d.get("colour")).trim(), text = String(d.get("text")).trim(); if (!colour && !text && !photo) { toast("Describe what you would like.", { bad: true }); return; } save({ name: product.name, colour, text, photo }); toast("Request saved. It goes with your order."); }}>
      <p className="text-slate">{product.customNotes || "Tell the maker what you would like. They confirm it with you before starting."}</p>
      <label className="field"><span>Colour or charm</span><input name="colour" className="input" maxLength={80} defaultValue={now?.colour} /></label>
      <label className="field"><span>What would you like changed?</span><textarea name="text" className="input" maxLength={600} defaultValue={now?.text} /></label>
      <label className="field"><span>Reference photo (optional)</span><input type="file" accept="image/*" className="input" disabled={busy} onChange={e => void upload(e.target.files?.[0])} /><span className="hint">{busy ? "Uploading" : photo ? "Photo attached" : "The maker sees this with your order."}</span></label>
    </form>
  </Sheet>;
}
