"use client";

import { useCallback, useEffect, useState } from "react";
import { SectionHeading, paiseToRupees, revalidateStorefront, rupeesToPaise, useAdmin } from "./shared";

type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

export function SettingsSection() {
  const { supabase, notify } = useAdmin();
  const [values, setValues] = useState<Record<string, Json>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from("site_settings").select("key,value").in("key", ["store", "social", "shipping", "tax"]);
    setValues(Object.fromEntries((data ?? []).map((row) => [row.key, (row.value ?? {}) as Json])));
  }, [supabase]);
  useEffect(() => {
    void load();
  }, [load]);

  const set = (key: string, field: string, value: unknown) => setValues((v) => ({ ...v, [key]: { ...(v[key] ?? {}), [field]: value } }));
  const store = values.store ?? {};
  const social = values.social ?? {};
  const shipping = values.shipping ?? {};
  const tax = values.tax ?? {};

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const flat = rupeesToPaise(String(shipping.flat_rate_rupees ?? paiseToRupees(shipping.flat_rate_paise as number)));
    const threshold = rupeesToPaise(String(shipping.free_threshold_rupees ?? paiseToRupees(shipping.free_shipping_threshold_paise as number | null)));
    if (Number.isNaN(flat) || Number.isNaN(threshold)) return notify("Enter valid shipping amounts.");
    const whatsapp = str(store.whatsapp_number).replace(/\D/g, "");
    if (whatsapp && !/^91[6-9]\d{9}$/.test(whatsapp)) return notify("WhatsApp number must be an Indian mobile with country code, e.g. 919876543210.");
    for (const url of [social.instagram_url, social.facebook_url, social.youtube_url]) {
      if (url && !/^https:\/\//.test(String(url))) return notify("Social links must start with https://.");
    }
    const gst = tax.gst_rate_percent === "" || tax.gst_rate_percent === null || tax.gst_rate_percent === undefined ? null : Number(tax.gst_rate_percent);
    if (gst !== null && (!Number.isFinite(gst) || gst < 0 || gst > 28)) return notify("Enter a GST rate between 0 and 28.");
    const prefixes = String(shipping.pin_prefixes_text ?? ((shipping.serviceable_pin_prefixes as string[] | undefined) ?? []).join(", "))
      .split(/[\s,]+/)
      .filter((p) => /^[1-9]\d{0,5}$/.test(p));

    setBusy(true);
    const { flat_rate_rupees: _a, free_threshold_rupees: _b, pin_prefixes_text: _c, ...shippingRest } = shipping;
    void _a; void _b; void _c;
    const rows = [
      { key: "store", is_public: true, value: { ...store, whatsapp_number: whatsapp || str(store.whatsapp_number) } },
      { key: "social", is_public: true, value: social },
      {
        key: "shipping",
        is_public: true,
        value: { ...shippingRest, flat_rate_paise: flat ?? 0, free_shipping_threshold_paise: threshold, serviceable_pin_prefixes: prefixes, configured_by_owner: true },
      },
      { key: "tax", is_public: true, value: { prices_include_tax: tax.prices_include_tax === true, gst_rate_percent: gst } },
    ];
    const { error } = await supabase.from("site_settings").upsert(rows);
    setBusy(false);
    if (error) return notify(error.message);
    notify("Settings saved.");
    await revalidateStorefront();
    void load();
  }

  const input = (key: string, field: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label>{label}<input value={str((values[key] ?? {})[field])} onChange={(e) => set(key, field, e.target.value)} {...props} /></label>
  );

  return (
    <form onSubmit={save}>
      <SectionHeading eyebrow="CONFIGURATION" title="Store settings" description="Business details, contact, shipping and tax. Shipping charges apply at checkout once saved." action={<button className="admin-primary" disabled={busy}>Save settings</button>} />
      <section className="admin-panel admin-form">
        <h2>Business &amp; contact</h2>
        <div className="admin-form-grid">
          {input("store", "name", "Store name", { maxLength: 80 })}
          {input("store", "tagline", "Tagline", { maxLength: 120 })}
          {input("store", "legal_name", "Legal business name (invoices)", { maxLength: 120 })}
          {input("store", "gstin", "GSTIN (if registered)", { maxLength: 15 })}
          {input("store", "support_email", "Support email", { type: "email", maxLength: 254 })}
          {input("store", "support_phone", "Support phone", { maxLength: 20 })}
          {input("store", "whatsapp_number", "WhatsApp number (with 91)", { maxLength: 15 })}
          <label className="span-two">Business address (invoices & contact page)<textarea rows={3} maxLength={400} value={str(store.address)} onChange={(e) => set("store", "address", e.target.value)} /></label>
        </div>
      </section>
      <section className="admin-panel admin-form">
        <h2>Social</h2>
        <div className="admin-form-grid">
          {input("social", "instagram_url", "Instagram link", { maxLength: 200 })}
          {input("social", "instagram_handle", "Instagram handle", { maxLength: 40 })}
          {input("social", "facebook_url", "Facebook link", { maxLength: 200 })}
          {input("social", "youtube_url", "YouTube link", { maxLength: 200 })}
        </div>
      </section>
      <section className="admin-panel admin-form">
        <h2>Shipping</h2>
        <div className="admin-form-grid">
          <label>Flat shipping charge (₹)<input type="number" min={0} step="1" value={String(shipping.flat_rate_rupees ?? paiseToRupees(shipping.flat_rate_paise as number))} onChange={(e) => set("shipping", "flat_rate_rupees", e.target.value)} /></label>
          <label>Free shipping above (₹, blank = never)<input type="number" min={0} step="1" value={String(shipping.free_threshold_rupees ?? paiseToRupees(shipping.free_shipping_threshold_paise as number | null))} onChange={(e) => set("shipping", "free_threshold_rupees", e.target.value)} /></label>
          {input("shipping", "estimate_text", "Delivery estimate shown to customers", { maxLength: 200, placeholder: "e.g. Usually delivered in 5–7 working days" })}
          <label>Serviceable PIN prefixes (blank = all India)<input value={String(shipping.pin_prefixes_text ?? ((shipping.serviceable_pin_prefixes as string[] | undefined) ?? []).join(", "))} onChange={(e) => set("shipping", "pin_prefixes_text", e.target.value)} placeholder="e.g. 6, 56" /></label>
        </div>
        {shipping.configured_by_owner !== true && <p className="admin-help">Shipping has not been confirmed by the owner yet — checkout currently charges ₹0 shipping.</p>}
      </section>
      <section className="admin-panel admin-form">
        <h2>Tax</h2>
        <div className="admin-form-grid">
          <label>GST rate % (blank if not applicable)<input type="number" min={0} max={28} step="0.01" value={tax.gst_rate_percent === null || tax.gst_rate_percent === undefined ? "" : String(tax.gst_rate_percent)} onChange={(e) => set("tax", "gst_rate_percent", e.target.value)} /></label>
          <div className="admin-checks"><label><input type="checkbox" checked={tax.prices_include_tax === true} onChange={(e) => set("tax", "prices_include_tax", e.target.checked)} /> Product prices include GST</label></div>
        </div>
        <p className="admin-help">Confirm tax treatment with your accountant. Invoices mention GST only when both fields are set.</p>
      </section>
    </form>
  );
}
