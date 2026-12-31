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
