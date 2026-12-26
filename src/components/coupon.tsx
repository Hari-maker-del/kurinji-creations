"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { money } from "@/lib/format";

type Offer = { code: string; description: string | null; discount_type: string; discount_value: number; min_order_paise: number; max_discount_paise: number | null };
export const COUPON = "kurinji_coupon_v1";
export const offerText = (o: Offer) => o.description || `${o.discount_type === "percent" ? `${o.discount_value}% off` : `${money(o.discount_value)} off`}${o.max_discount_paise && o.discount_type === "percent" ? ` up to ${money(o.max_discount_paise)}` : ""}${o.min_order_paise ? ` on orders over ${money(o.min_order_paise)}` : ""}`;

export function CouponBox({ applied, error, onApply, busy }: { applied: string | null; error: string | null; onApply: (code: string) => void; busy: boolean }) {
  const [code, setCode] = useState("");
  const [offers, setOffers] = useState<Offer[]>([]);
  useEffect(() => { void createClient().rpc("public_offers").then(({ data }) => setOffers(data ?? [])); }, []);
  return <section aria-label="Coupons">
    {applied ? <div className="note note-good flex items-center justify-between gap-3"><span><b>{applied}</b> is applied</span><button type="button" className="tap link" onClick={() => onApply("")}>Remove</button></div>
      : <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (code.trim()) onApply(code.trim().toUpperCase()); }}><input className="input min-w-0 flex-1 uppercase placeholder:normal-case" aria-label="Coupon code" placeholder="Coupon code" value={code} maxLength={40} autoCapitalize="characters" autoComplete="off" onChange={e => setCode(e.target.value)} /><button className="btn btn-line" disabled={busy || !code.trim()}>Apply</button></form>}
    {error && <p role="alert" className="mt-2 font-medium text-alert">{error}</p>}
    {!applied && offers.length > 0 && <ul className="mt-2">{offers.map(o => <li key={o.code} className="flex items-center justify-between gap-3 border-b last:border-0"><span className="py-2"><b>{o.code}</b><br /><span className="text-slate">{offerText(o)}</span></span><button type="button" className="tap link" onClick={() => onApply(o.code)}>Apply<span className="sr-only"> {o.code}</span></button></li>)}</ul>}
  </section>;
}
