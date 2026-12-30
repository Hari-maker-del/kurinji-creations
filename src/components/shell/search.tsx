"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Camera, History, Mic, Search as SearchIcon, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { money } from "@/lib/format";
import type { ProductCard } from "@/lib/types";
import { Photo } from "../photo";
import { readJson, useStore, writeJson } from "../store-provider";
import { shrinkImage } from "@/lib/image";

type Suggestions = { categories: { name: string; slug: string }[]; brands: { name: string; slug: string }[]; products: ProductCard[] };
type Recogniser = { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { results: { 0: { transcript: string }; isFinal: boolean }[] }) => void; onerror: (e: { error: string }) => void; onend: () => void };
const RECENT = "kurinji_recent_searches_v1";
const nothing: Suggestions = { categories: [], brands: [], products: [] };

export function SearchBox({ photoSearch, short = false }: { photoSearch: boolean; short?: boolean }) {
  const router = useRouter();
  const { toast } = useStore();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [found, setFound] = useState<Suggestions>(nothing);
  const [recent, setRecent] = useState<string[]>([]);
  const [trending, setTrending] = useState<string[]>([]);
  const [canSpeak, setCanSpeak] = useState(false);
  const [listening, setListening] = useState(false);
  const [looking, setLooking] = useState(false);
  const recogniser = useRef<Recogniser | null>(null);

  useEffect(() => { setCanSpeak("webkitSpeechRecognition" in window || "SpeechRecognition" in window); }, []);

  const show = () => {
    setRecent(readJson<string[]>(RECENT, []));
    setOpen(true);
    dialog.current?.showModal();
    input.current?.focus();
    if (!trending.length) void (async () => { const { data } = await createClient().rpc("trending_searches"); setTrending(data ?? []); })();
  };
  const hide = () => { recogniser.current?.stop(); dialog.current?.close(); };

  useEffect(() => {
    const q = term.trim();
    if (!open || q.length < 2) { setFound(nothing); return; }
    let live = true;
    const t = setTimeout(async () => { const { data } = await createClient().rpc("suggest_search", { p_term: q }); if (live) setFound(data ?? nothing); }, 180);
    return () => { live = false; clearTimeout(t); };
  }, [term, open]);

  const go = (q: string) => {
    q = q.trim();
    if (!q) return;
    writeJson(RECENT, [q, ...readJson<string[]>(RECENT, []).filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 8));
    setTerm(q); hide();
    router.push(`/shop?q=${encodeURIComponent(q)}`);
  };

  const listen = () => {
    if (listening) { recogniser.current?.stop(); return; }
    const w = window as unknown as Record<string, new () => Recogniser>;
    const r = new (w.SpeechRecognition ?? w.webkitSpeechRecognition)();
    recogniser.current = r;
    r.lang = "en-IN"; r.interimResults = true;
    r.onresult = e => { const last = e.results[e.results.length - 1]; setTerm(last[0].transcript); if (last.isFinal) go(last[0].transcript); };
    r.onerror = e => { setListening(false); if (e.error !== "aborted" && e.error !== "no-speech") toast(e.error === "not-allowed" ? "Allow the microphone in your browser to search by voice." : "Voice search is not available right now.", { bad: true }); };
    r.onend = () => setListening(false);
    setListening(true); r.start();
  };

  const searchPhoto = async (file?: File) => {
    if (!file) return;
    setLooking(true);
    try {
      const body = new FormData(); body.append("photo", await shrinkImage(file, 1000));
      const res = await fetch("/api/search/photo", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      hide(); router.push(data.href);
    } catch (e) { toast(e instanceof Error ? e.message : "That photo could not be searched.", { bad: true }); }
    setLooking(false);
  };

  const q = term.trim();
  return <>
    <button type="button" onClick={show} className="flex min-h-12 w-full items-center gap-3 rounded-[10px] bg-mist px-4 text-left text-slate hover:bg-line/60" aria-haspopup="dialog">
      <SearchIcon size={20} aria-hidden /><span className="truncate">{short ? <><span className="lg:hidden">Search products</span><span className="hidden lg:inline">Search jewellery, bags, watches</span></> : "Search jewellery, bags, watches"}</span>
    </button>
    <dialog ref={dialog} onClose={() => setOpen(false)} aria-label="Search" onClick={e => { if (e.target === dialog.current) hide(); }}
      className="fixed inset-0 h-dvh w-full bg-paper lg:mx-auto lg:mt-3 lg:h-fit lg:max-h-[80dvh] lg:w-[760px] lg:rounded-[14px]">
      <div className="flex h-full flex-col lg:max-h-[80dvh]">
        <form role="search" onSubmit={e => { e.preventDefault(); go(term); }} className="flex items-center gap-1 border-b p-2">
          <button type="button" className="icon-btn" onClick={hide} aria-label="Close search"><ArrowLeft size={22} /></button>
          <input ref={input} value={term} onChange={e => setTerm(e.target.value)} type="search" enterKeyHint="search" autoComplete="off" aria-label="Search products" placeholder={listening ? "Listening" : "Search products"} maxLength={80}
            className="min-h-12 min-w-0 flex-1 bg-transparent text-[1.1rem] outline-none [&::-webkit-search-cancel-button]:hidden" />
          {term && <button type="button" className="icon-btn" onClick={() => { setTerm(""); input.current?.focus(); }} aria-label="Clear"><X size={20} /></button>}
          {canSpeak && !term && <button type="button" className={`icon-btn ${listening ? "bg-petal text-violet" : ""}`} onClick={listen} aria-pressed={listening} aria-label="Search by voice"><Mic size={21} /></button>}
          {photoSearch && !term && <label className="icon-btn cursor-pointer" aria-label="Search with a photo"><Camera size={21} /><input type="file" accept="image/*" className="sr-only" disabled={looking} onChange={e => { void searchPhoto(e.target.files?.[0]); e.target.value = ""; }} /></label>}
        </form>
        <div className="flex-1 overflow-y-auto px-4 pb-8 pt-2" aria-live="polite">
          {looking && <p className="py-6 text-slate">Looking for products like your photo</p>}
          {q.length < 2 ? <>
            {recent.length > 0 && <section className="pt-3">
              <div className="flex items-center justify-between"><h2 className="text-[1.05rem]">Your recent searches</h2><button type="button" className="tap link" onClick={() => { writeJson(RECENT, []); setRecent([]); }}>Clear</button></div>
              <ul>{recent.map(r => <li key={r}><button type="button" onClick={() => go(r)} className="flex min-h-12 w-full items-center gap-3 text-left"><History size={18} className="text-slate" aria-hidden />{r}</button></li>)}</ul>
            </section>}
            {trending.length > 0 && <section className="pt-5"><h2 className="mb-3 text-[1.05rem]">Popular this week</h2><div className="flex flex-wrap gap-2">{trending.map(t => <button type="button" key={t} className="chip" onClick={() => go(t)}>{t}</button>)}</div></section>}
            {!recent.length && !trending.length && <p className="pt-5 text-slate">Try &ldquo;silver earrings&rdquo;, &ldquo;phone case&rdquo; or a brand name.</p>}
          </> : <>
            <ul>
              {found.categories.map(c => <li key={c.slug}><Link href={`/category/${c.slug}`} onClick={hide} className="flex min-h-12 items-center gap-3"><SearchIcon size={18} className="text-slate" aria-hidden /><span>{c.name} <span className="text-slate">in categories</span></span></Link></li>)}
              {found.brands.map(b => <li key={b.slug}><Link href={`/shop?brand=${b.slug}`} onClick={hide} className="flex min-h-12 items-center gap-3"><SearchIcon size={18} className="text-slate" aria-hidden /><span>{b.name} <span className="text-slate">in brands</span></span></Link></li>)}
              {found.products.map(p => <li key={p.id}><Link href={`/products/${p.slug}`} onClick={hide} className="flex min-h-16 items-center gap-3 py-1.5">
                <span className="relative h-14 w-12 shrink-0 overflow-hidden rounded bg-mist"><Photo src={p.images[0]} alt="" sizes="48px" /></span>
                <span className="min-w-0 flex-1 truncate">{p.name}</span><span className="font-semibold tabular-nums">{money(p.price_paise)}</span></Link></li>)}
            </ul>
            <button type="button" className="btn btn-soft mt-3 w-full" onClick={() => go(term)}>See all results for &ldquo;{q}&rdquo;</button>
          </>}
        </div>
      </div>
    </dialog>
  </>;
}
