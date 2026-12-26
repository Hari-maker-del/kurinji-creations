"use client";
import { useState } from "react";
import Link from "next/link";
import { download, importColumns, readImport, toCsv, type ImportRow } from "@/lib/csv";
import { errorText } from "@/lib/errors";
import { money, plural } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
type Result = { saved: number; failed: { line: number; why: string }[] };
export function ImportForm({ sellerId, categories }: { sellerId: string; categories: { id: string; name: string; slug: string }[] }) {
  const [rows, setRows] = useState<ImportRow[]>([]); const [error, setError] = useState(""); const [busy, setBusy] = useState(""); const [result, setResult] = useState<Result | null>(null);
  const good = rows.filter(r => !r.errors.length), bad = rows.filter(r => r.errors.length);
  const save = async () => { const db = createClient(); const out: Result = { saved: 0, failed: [] };
    for (const [n, r] of good.entries()) { setBusy(`Saving ${n + 1} of ${good.length}`); const slug = `${String(r.row.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70)}-${crypto.randomUUID().slice(0, 5)}`; const { error } = await db.from("products").insert({ ...r.row, slug, seller_id: sellerId, approval_status: "draft" }); if (error) out.failed.push({ line: r.line, why: error.code === "23505" ? "This SKU already exists" : errorText(error) }); else out.saved++; }
    setBusy(""); setRows([]); setResult(out); };
  return <><div className="flex flex-wrap gap-3"><button type="button" className="btn btn-line" onClick={() => download("kurinji-products.csv", toCsv([[...importColumns], ["Oxidised silver jhumkas", categories.find(c => c.slug.includes("earring"))?.name ?? categories[0]?.name, 499, 699, 12, "JH-001", "Silver", "German silver", "", "Lightweight jhumkas with pearl drops", "Handmade by our family workshop.", "7117", 3, 7]]))}>Download the sample file</button>
    <label className="btn btn-main cursor-pointer focus-within:outline-3 focus-within:outline-violet">Choose your CSV file<input type="file" accept=".csv,text/csv" className="sr-only" aria-label="Choose your CSV file" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; setResult(null); if (f.size > 3e6) { setError("Use a file smaller than 3 MB."); return; } const r = readImport(await f.text(), categories); setError(r.error ?? ""); setRows(r.rows); }} /></label></div>
    <details className="mt-3"><summary className="tap link">Category names you can use</summary><p>{categories.map(c => c.name).join(", ")}</p></details>
    {error && <p role="alert" className="note note-bad mt-5">{error}</p>}
    {result && <div role="status" className={`note mt-5 ${result.failed.length ? "note-wait" : "note-good"}`}><p><b>{plural(result.saved, "product")} saved as drafts.</b> Add photos, then send each one for approval.</p>{result.failed.map(f => <p key={f.line}>Line {f.line}: {f.why}</p>)}<Link className="tap link" href="/seller/products?show=draft">Open drafts</Link></div>}
    {rows.length > 0 && <section className="mt-6"><h2>{good.length} ready, {bad.length} with problems</h2>{bad.length > 0 && <ul className="note note-bad mt-3">{bad.map(r => <li key={r.line}>Line {r.line}: {r.errors.join(". ")}.</li>)}</ul>}
      {good.length > 0 && <div tabIndex={0} className="table-wrap mt-3"><table className="table"><thead><tr><th>Name</th><th className="num">Price</th><th className="num">Stock</th><th>SKU</th></tr></thead><tbody>{good.slice(0, 50).map(r => <tr key={r.line}><td>{String(r.row.name)}</td><td className="num">{money(r.row.price_paise as number)}</td><td className="num">{String(r.row.stock_quantity)}</td><td>{String(r.row.sku ?? "")}</td></tr>)}</tbody></table></div>}
      <button type="button" className="btn btn-main mt-4" disabled={!good.length || Boolean(busy)} onClick={() => void save()}>{busy || `Save ${plural(good.length, "draft")}`}</button></section>}</>;
}
