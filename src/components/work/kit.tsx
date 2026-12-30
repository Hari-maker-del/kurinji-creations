"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { errorText } from "@/lib/errors";
import { shrinkImage } from "@/lib/image";
import { createClient } from "@/lib/supabase/client";
import { Photo } from "../photo";
import { Sheet } from "../sheet";
import { useStore } from "../store-provider";

type Outcome = { error: unknown };
/** Runs a change, says what happened, and refreshes the page's data. Resolves true when it worked. */
export function useRun() {
  const router = useRouter(); const { toast } = useStore(); const [busy, setBusy] = useState(false);
  const run = async (work: PromiseLike<Outcome>, done: string) => {
    setBusy(true); let error: unknown;
    try { error = (await work).error; } catch (e) { error = e; }
    setBusy(false);
    if (error) { toast(error instanceof Error && !("code" in error) ? error.message : errorText(error), { bad: true }); return false; }
    if (done) toast(done); router.refresh(); return true;
  };
  return { run, busy, toast };
}
export const post = async (url: string, body?: object, method = "POST"): Promise<Outcome & { data?: Record<string, unknown> }> => {
  const res = await fetch(url, { method, body: body && JSON.stringify(body) }); const data = await res.json().catch(() => ({}));
  return res.ok ? { error: null, data } : { error: new Error(data.error ?? "That did not work. Please try again.") };
};

type Ask = { title: string; label: string; required?: boolean; placeholder?: string; type?: "text" | "number"; name?: string; value?: string };
/** A button that calls one database function or API route, asking for a reason or confirmation first when needed. */
export function Act({ label, rpc, args, url, body, method, done, ask, confirm: question, tone = "line", big, scale }: { /** Renames an asked number and multiplies it, for example percent to basis points or rupees to paise. */ scale?: [from: string, to: string, by: number]; label: string; rpc?: string; args?: Record<string, unknown>; url?: string; body?: Record<string, unknown>; method?: string; done: string; ask?: Ask; confirm?: string; tone?: "main" | "line" | "stop" | "soft" | "link"; big?: boolean }) {
  const { run, busy } = useRun(); const [open, setOpen] = useState(false); const [text, setText] = useState(ask?.value ?? "");
  const go = (extra: Record<string, unknown> = {}) => { if (scale && scale[0] in extra) { const { [scale[0]]: n, ...rest } = extra; extra = { ...rest, [scale[1]]: Math.round(Number(n) * scale[2]) }; } return run(rpc ? createClient().rpc(rpc, { ...args, ...extra }) : post(url!, { ...body, ...extra }, method), done); };
  const cls = tone === "link" ? "tap link" : `btn btn-${tone} ${big ? "" : "btn-sm"}`;
  return <>
    <button type="button" className={cls} disabled={busy} onClick={() => { if (ask) { setText(ask.value ?? ""); setOpen(true); } else if (!question || window.confirm(question)) void go(); }}>{label}</button>
    {ask && <Sheet open={open} onClose={() => setOpen(false)} title={ask.title} foot={<button type="submit" form={`ask-${ask.name ?? "p_note"}`} className={`btn ${tone === "stop" ? "btn-stop" : "btn-main"}`} disabled={busy}>{label}</button>}>
      <form id={`ask-${ask.name ?? "p_note"}`} onSubmit={async e => { e.preventDefault(); if (await go({ [ask.name ?? "p_note"]: ask.type === "number" ? Number(text) : text.trim() || null })) setOpen(false); }}><label className="field"><span>{ask.label}</span>{ask.type === "number" ? <input className="input" type="number" step="0.01" min={0} required={ask.required} value={text} onChange={e => setText(e.target.value)} /> : <textarea className="input" required={ask.required} maxLength={500} placeholder={ask.placeholder} value={text} onChange={e => setText(e.target.value)} />}</label></form></Sheet>}
  </>;
}

/** Deletes or switches a row in one table. Row security decides whether it is allowed. */
export function RowAct({ label, table, id, idColumn = "id", change, done, confirm: question, tone = "link" }: { label: string; table: string; id: string; idColumn?: string; change?: Record<string, unknown>; done: string; confirm?: string; tone?: "link" | "line" }) {
  const { run, busy } = useRun();
  return <button type="button" disabled={busy} className={tone === "link" ? "tap link" : "btn btn-line btn-sm"} onClick={() => { if (question && !window.confirm(question)) return; const t = createClient().from(table); void run(change ? t.update(change).eq(idColumn, id) : t.delete().eq(idColumn, id), done); }}>{label}</button>;
}

export type FormField = { name: string; label: string; type?: "text" | "number" | "rupees" | "select" | "textarea" | "check" | "datetime" | "email" | "tel" | "image" | "multi"; options?: [string, string][]; value?: unknown; hint?: string; required?: boolean; min?: number; max?: number; maxLength?: number; upper?: boolean; wide?: boolean };
const local = (iso: unknown) => { if (!iso) return ""; const d = new Date(String(iso)); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export function FormFields({ fields }: { fields: FormField[] }) {
  return <div className="grid gap-4 sm:grid-cols-2">{fields.map(f => {
    const v = f.value; const id = `f-${f.name}`; const shared = { id, name: f.name, required: f.required, className: "input", "aria-describedby": f.hint ? `${id}-hint` : undefined };
    if (f.type === "check") return <label key={f.name} className="check sm:col-span-2"><input type="checkbox" name={f.name} defaultChecked={Boolean(v)} /><span>{f.label}{f.hint && <span className="hint block">{f.hint}</span>}</span></label>;
    if (f.type === "image") return <ImageField key={f.name} name={f.name} label={f.label} hint={f.hint} value={String(v ?? "")} />;
    if (f.type === "multi") return <fieldset key={f.name} className="sm:col-span-2"><legend className="label">{f.label}</legend><div className="max-h-64 overflow-y-auto rounded-lg border px-3">{f.options!.map(([k, l]) => <label key={k} className="check"><input type="checkbox" name={f.name} value={k} defaultChecked={Array.isArray(v) && v.includes(k)} />{l}</label>)}</div>{f.hint && <span className="hint">{f.hint}</span>}</fieldset>;
    return <div key={f.name} className={`field ${f.type === "textarea" || f.wide ? "sm:col-span-2" : ""}`}><label htmlFor={id} className="label">{f.label}</label>
      {f.type === "select" ? <select {...shared} defaultValue={String(v ?? "")}>{f.options!.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        : f.type === "textarea" ? <textarea {...shared} maxLength={f.maxLength ?? 2000} defaultValue={String(v ?? "")} />
        : <input {...shared} type={f.type === "rupees" || f.type === "number" ? "number" : f.type === "datetime" ? "datetime-local" : f.type ?? "text"} step={f.type === "rupees" ? "0.01" : undefined} min={f.min ?? (f.type === "rupees" || f.type === "number" ? 0 : undefined)} max={f.max} maxLength={f.maxLength ?? 200} style={f.upper ? { textTransform: "uppercase" } : undefined} defaultValue={f.type === "rupees" ? (v == null || v === "" ? "" : Number(v) / 100) : f.type === "datetime" ? local(v) : String(v ?? "")} />}
      {f.hint && <span id={`${id}-hint`} className="hint">{f.hint}</span>}</div>; })}</div>;
}
/** Turns a submitted form into database values: rupees become paise, blanks become null, times become UTC. */
export function readForm(form: HTMLFormElement, fields: FormField[]) {
  const d = new FormData(form);
  return Object.fromEntries(fields.map(f => { const raw = String(d.get(f.name) ?? "").trim();
    return [f.name, f.type === "check" ? d.get(f.name) === "on" : f.type === "multi" ? d.getAll(f.name) : raw === "" ? null : f.type === "rupees" ? Math.round(Number(raw) * 100) : f.type === "number" ? Number(raw) : f.type === "datetime" ? new Date(raw).toISOString() : f.upper ? raw.toUpperCase() : raw]; }));
}

/** Uploads a picture as soon as it is chosen and keeps its public address in the form. */
function ImageField({ name, label, hint, value }: { name: string; label: string; hint?: string; value: string }) {
  const [src, setSrc] = useState(value); const [busy, setBusy] = useState(false); const { toast } = useStore();
  const pick = async (file?: File) => { if (!file) return; setBusy(true); try { const small = await shrinkImage(file); const path = `site/${crypto.randomUUID()}.${small.name.split(".").pop()}`; const bucket = createClient().storage.from("product-images"); const { error } = await bucket.upload(path, small, { contentType: small.type, cacheControl: "31536000" }); if (error) throw error; setSrc(bucket.getPublicUrl(path).data.publicUrl); } catch (e) { toast(errorText(e), { bad: true }); } setBusy(false); };
  return <div className="sm:col-span-2"><span className="label">{label}</span><input type="hidden" name={name} value={src} />{src && <span className="relative mb-2 block h-32 w-44 overflow-hidden rounded-lg bg-mist"><Photo src={src} alt="" sizes="176px" /></span>}<div className="flex gap-3"><label className="btn btn-line btn-sm cursor-pointer focus-within:outline-3 focus-within:outline-violet">{busy ? "Uploading" : src ? "Change photo" : "Choose a photo"}<input type="file" accept="image/*" className="sr-only" disabled={busy} aria-label={label} onChange={e => { void pick(e.target.files?.[0]); e.target.value = ""; }} /></label>{src && <button type="button" className="tap link" onClick={() => setSrc("")}>Remove</button>}</div>{hint && <span className="hint">{hint}</span>}</div>;
}
/** Edits one entry of the store settings. */
export function SettingForm({ name, value, fields, keep }: { name: string; value: Record<string, unknown>; fields: FormField[]; keep?: boolean }) {
  const { run, busy } = useRun();
  return <form onSubmit={e => { e.preventDefault(); const v = readForm(e.currentTarget, fields); if (keep) for (const k of Object.keys(v)) v[k] ??= ""; void run((async () => { const { data, error } = await createClient().from("store_settings").update({ value: { ...value, ...v }, updated_at: new Date().toISOString() }).eq("key", name).select("key"); return { error: error ?? (data?.length ? null : new Error("Your role cannot change this setting.")) }; })(), "Saved. The store shows it within a minute."); }}><FormFields fields={fields.map(f => ({ ...f, value: value[f.name] ?? f.value }))} /><button className="btn btn-main mt-4" disabled={busy}>Save</button></form>;
}

/** Add or edit one row of a table in a sheet. */
export function RowForm({ button, title, table, id, idColumn = "id", rpc, args, fields, extra, done = "Saved", tone = "line", upsert, slugFrom }: { button: string; title: string; /** The table to write, or a name for the form when `rpc` is set. */ table: string; /** A database function that receives the fields as `p`. */ rpc?: string; args?: Record<string, unknown>; id?: string; idColumn?: string; fields: FormField[]; extra?: Record<string, unknown>; done?: string; tone?: "main" | "line" | "edit" | "link"; upsert?: boolean; slugFrom?: string }) {
  const { run, busy } = useRun(); const [open, setOpen] = useState(false); const formId = `row-${table}-${id ?? "new"}`;
  return <><button type="button" className={tone === "link" ? "tap link" : `btn btn-${tone === "edit" ? "line" : tone} ${tone === "line" ? "btn-sm" : ""}`} onClick={() => setOpen(true)}>{button}</button>
    <Sheet open={open} onClose={() => setOpen(false)} title={title} foot={<button form={formId} className="btn btn-main" disabled={busy}>Save</button>}>
      <form id={formId} onSubmit={async e => { e.preventDefault(); const row: Record<string, unknown> = { ...readForm(e.currentTarget, fields), ...extra }; if (slugFrom && !id) row.slug = String(row[slugFrom] ?? "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); const t = createClient().from(table); if (await run(rpc ? createClient().rpc(rpc, { ...args, p: row }) : id ? t.update(row).eq(idColumn, id) : upsert ? t.upsert(row) : t.insert(row), done)) setOpen(false); }}><FormFields fields={fields} /></form></Sheet></>;
}
