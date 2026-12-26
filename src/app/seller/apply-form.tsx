"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { Field } from "@/components/address-form";
import { useStore } from "@/components/store-provider";
import { docKinds } from "@/components/work/doc-kinds";
import { uploadDocument } from "@/components/work/documents";
import { errorText } from "@/lib/errors";
import { emailSchema, fieldErrors } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/client";

const up = (v: string) => v.replace(/\s/g, "").toUpperCase();
const schema = z.object({
  business_name: z.string().trim().min(2, "Enter your business or shop name.").max(120), about: z.string().trim().max(1000), contact_name: z.string().trim().min(2, "Enter a contact name.").max(100),
  phone: z.string().transform(v => v.replace(/\D/g, "").slice(-10)).pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number.")), email: emailSchema,
  pan: z.string().transform(up).pipe(z.string().regex(/^[A-Z]{5}\d{4}[A-Z]$/, "A PAN looks like ABCDE1234F.")), gstin: z.string().transform(up).pipe(z.string().regex(/^(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[\dA-Z])?$/, "A GSTIN has 15 characters. Leave it empty if you do not have one.")),
  bank_holder: z.string().trim().min(2, "Enter the name on the account.").max(100), bank_account: z.string().transform(v => v.replace(/\s/g, "")).pipe(z.string().regex(/^\d{9,18}$/, "Enter 9 to 18 digits.")), bank_ifsc: z.string().transform(up).pipe(z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "An IFSC looks like SBIN0001234.")),
  address: z.string().trim().min(10, "Enter the full pickup address.").max(400), pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code."), agreement: z.literal("on", { error: "Accept the agreement to continue." }),
});
export function ApplyForm({ sellerId, value }: { sellerId: string | null; value: Record<string, string | null | undefined> }) {
  const router = useRouter(); const { toast } = useStore(); const [errors, setErrors] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const f = (name: string, label: string, more: object = {}) => <Field key={name} name={name} label={label} defaultValue={value[name] ?? ""} error={errors[name]} {...more} />;
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget; const d = new FormData(form); const parsed = schema.safeParse(Object.fromEntries([...d].filter(([, v]) => typeof v === "string")));
    if (!parsed.success) { const found = fieldErrors(parsed.error); setErrors(found); form.querySelector<HTMLElement>(Object.keys(found).map(k => `[name="${k}"]`).join(","))?.focus(); return; }
    setErrors({}); setBusy(true);
    const { data: id, error } = await createClient().rpc("apply_as_seller", { p: { ...parsed.data, agreement: true } });
    if (error) { toast(errorText(error), { bad: true }); setBusy(false); return; }
    for (const [k, l] of docKinds) { const file = d.get(`doc_${k}`); if (file instanceof File && file.size) { const r = await uploadDocument(id, k, file); if (r.error) toast(`${l}: ${r.error instanceof Error ? r.error.message : "could not be sent. Try again."}`, { bad: true }); } }
    toast("Sent. We will check your details."); router.refresh(); setBusy(false); window.scrollTo({ top: 0 });
  };
  const block = "border-t py-7"; const grid = "mt-4 grid gap-4 sm:grid-cols-2";
  return <form onSubmit={submit} noValidate className="mt-6">
    <section className={block}><h2>Your shop</h2><div className={grid}>{f("business_name", "Business or shop name", { maxLength: 120 })}{f("contact_name", "Contact person", { autoComplete: "name" })}{f("phone", "Mobile number", { type: "tel", autoComplete: "tel-national" })}{f("email", "Email", { type: "email", autoComplete: "email" })}<label className="field sm:col-span-2"><span>About your shop</span><textarea name="about" className="input" maxLength={1000} defaultValue={value.about ?? ""} placeholder="What you make and how" /></label></div></section>
    <section className={block}><h2>Tax</h2><div className={grid}>{f("pan", "PAN", { maxLength: 12, autoCapitalize: "characters", autoComplete: "off" })}{f("gstin", "GSTIN (if registered)", { maxLength: 18, autoCapitalize: "characters", autoComplete: "off" })}</div></section>
    <section className={block}><h2>Bank account for payouts</h2><div className={grid}>{f("bank_holder", "Name on the account", { autoComplete: "off" })}{f("bank_account", "Account number", { inputMode: "numeric", autoComplete: "off" })}{f("bank_ifsc", "IFSC", { maxLength: 11, autoCapitalize: "characters", autoComplete: "off" })}</div></section>
    <section className={block}><h2>Pickup address</h2><div className={grid}>{f("address", "Full address", { className: "sm:col-span-2" })}{f("pincode", "PIN code", { inputMode: "numeric", maxLength: 6 })}</div></section>
    <section className={block}><h2>Documents</h2><p className="mt-1 text-slate">PDF or photo, up to 8 MB each. They are stored privately and only our review team can open them. You can also add them later.</p><div className={grid}>{docKinds.map(([k, l]) => <label key={k} className="field"><span>{l}</span><input type="file" name={`doc_${k}`} accept="application/pdf,image/*" className="input" /></label>)}</div></section>
    <label className="check"><input type="checkbox" name="agreement" aria-invalid={errors.agreement ? true : undefined} /><span>My products are genuine, I will send orders on time and I accept the <Link className="link" href="/help/terms" target="_blank">terms</Link>.{errors.agreement && <span className="block font-medium text-alert">{errors.agreement}</span>}</span></label>
    <button className="btn btn-main mt-4 w-full sm:w-auto" disabled={busy}>{busy ? "Sending" : sellerId ? "Send again" : "Send for approval"}</button></form>;
}
