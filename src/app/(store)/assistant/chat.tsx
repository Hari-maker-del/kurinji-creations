"use client";
import { useState } from "react";
import Link from "next/link";
import { Photo } from "@/components/photo";
import { money } from "@/lib/format";
import type { ProductCard } from "@/lib/types";
type M = { role: "user" | "assistant"; content: string; products?: ProductCard[] };
const ideas = ["A gift for my sister under ₹800", "Earrings to wear with a silk saree", "How do returns work?"];
export function Chat() {
  const [list, setList] = useState<M[]>([]); const [text, setText] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const send = async (q: string) => { if (!q.trim() || busy) return; const next: M[] = [...list, { role: "user", content: q.trim() }]; setList(next); setText(""); setError(""); setBusy(true);
    try { const res = await fetch("/api/ai/assistant", { method: "POST", body: JSON.stringify({ messages: next.slice(-19).map(({ role, content }) => ({ role, content })) }) }); const d = await res.json(); if (!res.ok) throw new Error(d.error); setList([...next, { role: "assistant", content: d.text || "I found these.", products: d.products }]); }
    catch (e) { setError(e instanceof Error ? e.message : "That did not work. Please try again."); setList(list); setText(q); } setBusy(false); };
  return <><div className="mt-6 grid gap-4" aria-live="polite">{list.map((m, i) => <div key={i} className={m.role === "user" ? "max-w-[85%] justify-self-end rounded-xl bg-petal px-4 py-3" : ""}><p className="whitespace-pre-line">{m.content}</p>{m.products && m.products.length > 0 && <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{m.products.map(p => <li key={p.id}><Link href={`/products/${p.slug}`}><span className="relative block aspect-[4/5] overflow-hidden rounded-lg bg-mist"><Photo src={p.images[0]} alt="" sizes="220px" /></span><span className="mt-1 block leading-snug">{p.name}</span><b>{money(p.price_paise)}</b></Link></li>)}</ul>}</div>)}{busy && <p className="text-slate">Looking through the shop</p>}{!list.length && <div className="flex flex-wrap gap-2">{ideas.map(q => <button key={q} type="button" className="chip" onClick={() => void send(q)}>{q}</button>)}</div>}</div>
    {error && <p role="alert" className="note note-bad mt-4">{error}</p>}
    <form className="mt-6 flex gap-2" onSubmit={e => { e.preventDefault(); void send(text); }}><input className="input min-w-0 flex-1" aria-label="Your question" placeholder="What are you looking for?" maxLength={500} value={text} onChange={e => setText(e.target.value)} /><button className="btn btn-main" disabled={busy || !text.trim()}>Ask</button></form></>;
}
