"use client";
import { useState } from "react";
import { money, shortDay } from "@/lib/format";

/** Daily sales as thin bars from a zero line. Point, tap or use the arrow keys to read a day; the table holds every value. */
export function DailyChart({ days }: { days: { day: string; paise: number; orders: number }[] }) {
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(...days.map(d => d.paise), 1); const best = days.findIndex(d => d.paise === top); const shown = at ?? (days[best]?.paise ? best : days.length - 1); const d = days[shown];
  if (!days.length) return null;
  // Round the scale up to a tidy number so the guide lines read easily.
  const unit = 10 ** Math.floor(Math.log10(top)); const scale = [1, 2, 4, 5, 8, 10].map(m => m * unit).find(m => m >= top)!;
  return <figure className="panel">
    <figcaption className="flex flex-wrap items-baseline justify-between gap-2"><span className="text-[1.1rem] font-semibold">Sales by day</span><span aria-live="polite">{at === null && !d.paise ? "No sales in these days" : <>{at === null && "Best day: "}{shortDay(d.day)}, <b>{money(d.paise)}</b>, {d.orders} {d.orders === 1 ? "order" : "orders"}</>}</span></figcaption>
    <div className="relative mt-7"><div aria-hidden className="pointer-events-none absolute inset-0">{(top > 1 ? [1, 0.5] : []).map(f => <span key={f} className="absolute inset-x-0 border-t border-dashed" style={{ bottom: `${f * 100}%` }}><span className="absolute bottom-0.5 left-0 text-[.85rem] tabular-nums text-slate">{money(scale * f)}</span></span>)}</div>
    <div role="slider" aria-label="Day" aria-valuemin={0} aria-valuemax={days.length - 1} aria-valuenow={shown} aria-valuetext={`${shortDay(d.day)}: ${money(d.paise)}`} tabIndex={0} className={`relative flex items-end gap-[2px] border-b border-silver ${top > 1 ? "h-44" : "h-10"}`}
      onKeyDown={e => { const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (step) { e.preventDefault(); setAt(Math.min(days.length - 1, Math.max(0, shown + step))); } }} onPointerLeave={e => { if (e.pointerType === "mouse") setAt(null); }}>
      {days.map((x, i) => <div key={x.day} className="flex h-full min-w-0 flex-1 items-end justify-center" onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}><span className={`block w-full max-w-6 rounded-t-[4px] ${i === shown ? "bg-sapphire-deep" : "bg-sapphire/65"}`} style={{ height: x.paise ? `max(4px, ${(x.paise / scale) * 100}%)` : 2, ...(x.paise ? {} : { background: i === shown && at !== null ? "var(--color-sapphire)" : "var(--color-silver)" }) }} /></div>)}
    </div></div>
    <div className="mt-1 flex justify-between text-slate"><span>{shortDay(days[0].day)}</span><span>{shortDay(days[days.length - 1].day)}</span></div>
    <details className="mt-1"><summary className="tap link">See as a table</summary><div tabIndex={0} className="table-wrap max-h-80 overflow-y-auto"><table className="table"><thead><tr><th>Day</th><th className="num">Sales</th><th className="num">Orders</th></tr></thead><tbody>{[...days].reverse().map(x => <tr key={x.day}><td>{shortDay(x.day)}</td><td className="num">{money(x.paise)}</td><td className="num">{x.orders}</td></tr>)}</tbody></table></div></details>
  </figure>;
}
