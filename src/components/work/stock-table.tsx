"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Photo } from "../photo";
import { Sheet } from "../sheet";
import { useRun } from "./kit";
export type StockRow = { product_id: string; variant_id: string | null; name: string; option: string | null; sku: string | null; stock: number; low: number; image: string | null };
export function StockTable({ rows }: { rows: StockRow[] }) {
  const { run, busy } = useRun(); const [row, setRow] = useState<StockRow | null>(null); const [way, setWay] = useState<"add" | "remove">("add");
  return <><ul className="border-t">{rows.map(r => <li key={r.product_id + r.variant_id} className="flex items-center gap-3 border-b py-2.5"><span className="relative h-14 w-11 shrink-0 overflow-hidden rounded bg-mist"><Photo src={r.image} alt="" sizes="44px" /></span><span className="min-w-0 flex-1"><span className="block font-medium leading-snug">{r.name}</span><span className="text-slate">{[r.option, r.sku].filter(Boolean).join(", ")}</span></span><span className={`text-right font-semibold tabular-nums ${r.stock === 0 ? "text-alert" : r.stock <= r.low ? "text-amber" : ""}`}>{r.stock}<span className="block text-[.86rem] font-normal">{r.stock === 0 ? "Sold out" : r.stock <= r.low ? "Low" : "in stock"}</span></span><button type="button" className="btn btn-line btn-sm" onClick={() => { setRow(r); setWay("add"); }} aria-label={`Change stock of ${r.name} ${r.option ?? ""}`}>Change</button></li>)}</ul>
    <Sheet open={row !== null} onClose={() => setRow(null)} title="Change stock" foot={<button form="stock-form" className="btn btn-main" disabled={busy}>{way === "add" ? "Add stock" : "Remove stock"}</button>}>{row && <form id="stock-form" className="grid gap-4" onSubmit={async e => { e.preventDefault(); const d = new FormData(e.currentTarget); const n = Number(d.get("n")); if (await run(createClient().rpc("adjust_stock", { p_product: row.product_id, p_variant: row.variant_id, p_delta: way === "add" ? n : -n, p_reason: String(d.get("reason")) }), "Stock updated")) setRow(null); }}>
      <p><b>{row.name}</b>{row.option && `, ${row.option}`}. Now {row.stock}.</p><fieldset className="flex gap-2"><legend className="sr-only">Add or remove</legend>{(["add", "remove"] as const).map(w => <label key={w} className="chip"><input type="radio" className="sr-only" name="way" checked={way === w} onChange={() => setWay(w)} />{w === "add" ? "Add" : "Remove"}</label>)}</fieldset>
      <label className="field"><span>How many?</span><input className="input" name="n" type="number" min={1} max={way === "remove" ? row.stock : 100000} required /></label>
      <label className="field"><span>Reason</span><select className="input" name="reason" key={way}>{(way === "add" ? ["New stock received", "Counted again", "Returned by a customer"] : ["Damaged", "Counted again", "Sold elsewhere", "Lost"]).map(r => <option key={r}>{r}</option>)}</select></label></form>}</Sheet></>;
}
