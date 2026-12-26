"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Sheet } from "../sheet";
import { FormFields, readForm, useRun, type FormField } from "./kit";

export function CouponForm({ button, title, id, fields, extra = {}, tone }: { button: string; title: string; id?: string; fields: FormField[]; extra?: Record<string, unknown>; tone: "main" | "link" }) {
  const { run, busy, toast } = useRun(); const [open, setOpen] = useState(false); const formId = `coupon-${id ?? "new"}`;
  return <><button type="button" className={tone === "link" ? "tap link" : "btn btn-main"} onClick={() => setOpen(true)}>{button}</button><Sheet open={open} onClose={() => setOpen(false)} title={title} foot={<button form={formId} className="btn btn-main" disabled={busy}>Save coupon</button>}>
    <form id={formId} onSubmit={async e => { e.preventDefault(); const { scope_key, ...v } = readForm(e.currentTarget, fields) as Record<string, any>;
      if (v.discount_type === "percent" && v.discount_value > 90) { toast("Percent off can be 90 at most.", { bad: true }); return; }
      if (v.starts_at && v.ends_at && v.starts_at >= v.ends_at) { toast("The end must be after the start.", { bad: true }); return; }
      const scope = scope_key ? (scope_key === "all" ? { scope: "all", scope_id: null } : { scope: scope_key.split(":")[0], scope_id: scope_key.split(":")[1] }) : {};
      const row: Record<string, unknown> = { ...v, code: String(v.code).replace(/\s/g, ""), min_order_paise: v.min_order_paise ?? 0, discount_value: v.discount_type === "fixed" ? Math.round(v.discount_value * 100) : v.discount_value, ...scope, ...extra };
      const t = createClient().from("promo_codes"); if (await run(id ? t.update(row).eq("id", id) : t.insert(row), "Coupon saved")) setOpen(false); }}><FormFields fields={fields} /></form></Sheet></>;
}
export function AdForm({ products }: { products: [string, string][] }) {
  const { run, busy } = useRun(); const [open, setOpen] = useState(false);
  const fields: FormField[] = [{ name: "product", label: "Product", type: "select", options: products, wide: true }, { name: "budget", label: "Total budget (₹)", type: "rupees", min: 100, required: true, value: 50000 }, { name: "cpc", label: "Pay per click (₹)", type: "rupees", min: 1, max: 100, required: true, value: 300, hint: "Higher bids show first" }, { name: "ends", label: "Ends", type: "datetime" }];
  return <><button type="button" className="btn btn-main" onClick={() => setOpen(true)}>Create an ad</button><Sheet open={open} onClose={() => setOpen(false)} title="Create an ad" foot={<button form="ad-form" className="btn btn-main" disabled={busy}>Send for approval</button>}><form id="ad-form" onSubmit={async e => { e.preventDefault(); const v = readForm(e.currentTarget, fields); if (await run(createClient().rpc("save_campaign", { p_product: v.product, p_budget: v.budget, p_cpc: v.cpc, p_ends: v.ends }), "Ad sent for approval")) setOpen(false); }}><FormFields fields={fields} /></form></Sheet></>;
}
