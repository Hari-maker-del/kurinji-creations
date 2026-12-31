"use client";

import { useState } from "react";
import Link from "next/link";
import { Flag, Star, ThumbsUp } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { errorText } from "@/lib/errors";
import { day, plural } from "@/lib/format";
import { Photo } from "../photo";
import { useStore } from "../store-provider";

export type Review = { id: string; author: string; rating: number; title: string | null; body: string | null; photos: string[]; seller_reply: string | null; helpful_count: number; created_at: string };
export const Stars = ({ n }: { n: number }) => <span className="inline-flex gap-0.5" role="img" aria-label={`${n} out of 5 stars`}>{[1, 2, 3, 4, 5].map(i => <Star key={i} size={17} className={i <= n ? "fill-amber text-amber" : "text-silver"} />)}</span>;

export function Reviews({ reviews, rating, count, spread }: { reviews: Review[]; rating: number | null; count: number; spread: number[] }) {
  const { user, toast } = useStore();
  const [show, setShow] = useState(4);
  const [only, setOnly] = useState<number | "photos" | null>(null);
  const [helped, setHelped] = useState<string[]>([]);
  const vote = async (id: string, kind: "helpful" | "report") => {
    if (!user) { toast("Sign in to do this", { href: `/login?next=${encodeURIComponent(location.pathname)}`, action: "Sign in" }); return; }
    const { error } = await createClient().rpc("vote_review", { p_review: id, p_kind: kind });
    if (error) toast(errorText(error), { bad: true });
    else { if (kind === "helpful") setHelped(h => [...h, id]); toast(kind === "helpful" ? "Thanks for your vote" : "Reported. Our team will look at it."); }
  };
  const shown = reviews.filter(r => only === null || (only === "photos" ? r.photos.length > 0 : r.rating === only));
  return (
    <section id="reviews" className="min-w-0 border-t pt-8">
      <h2>Reviews</h2>
      {count === 0 ? <p className="mt-2 text-slate">No reviews yet. People who buy this can review it from <Link href="/account/orders" className="link">their orders</Link>.</p> : (
        <div className="mt-4 grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-14">
          <div>
            <p className="flex items-center gap-3"><span className="text-[2.6rem] font-semibold leading-none tabular-nums">{Number(rating).toFixed(1)}</span><span><Stars n={Math.round(Number(rating))} /><br /><span className="text-slate">{plural(count, "review")} from buyers</span></span></p>
            <ul className="mt-3">{spread.map((n, i) => <li key={i}><button type="button" aria-pressed={only === 5 - i} disabled={!n} onClick={() => setOnly(only === 5 - i ? null : 5 - i)} className="flex min-h-9 w-full items-center gap-3 rounded aria-pressed:font-semibold disabled:text-slate"><span className="w-12 text-left">{5 - i} star</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-mist"><span className="block h-full rounded-full bg-amber" style={{ width: `${(n / Math.max(1, spread.reduce((a, b) => a + b, 0))) * 100}%` }} /></span><span className="w-6 text-right tabular-nums">{n}</span></button></li>)}</ul>
            {reviews.some(r => r.photos.length) && <button type="button" className="chip mt-3" aria-pressed={only === "photos"} onClick={() => setOnly(only === "photos" ? null : "photos")}>With photos</button>}
          </div>
          <div>
            {shown.slice(0, show).map(r => (
              <article key={r.id} className="border-b py-5 first:pt-0">
                <Stars n={r.rating} />{r.title && <h3 className="mt-1">{r.title}</h3>}
                {r.body && <p className="mt-1 max-w-[70ch] whitespace-pre-line">{r.body}</p>}
                {r.photos.length > 0 && <div className="mt-3 flex gap-2 overflow-x-auto">{r.photos.map(src => <a key={src} href={src} target="_blank" rel="noreferrer" className="relative h-24 w-20 shrink-0 overflow-hidden rounded bg-mist"><Photo src={src} alt={`Photo from ${r.author}`} sizes="80px" /></a>)}</div>}
                <p className="mt-2 text-slate">{r.author}, verified buyer, {day(r.created_at)}</p>
                {r.seller_reply && <p className="note mt-3"><b>Reply from Kurinji Creations:</b> {r.seller_reply}</p>}
                <div className="flex gap-5"><button type="button" className="tap gap-2" disabled={helped.includes(r.id)} onClick={() => void vote(r.id, "helpful")}><ThumbsUp size={17} aria-hidden />Helpful{r.helpful_count + Number(helped.includes(r.id)) > 0 && ` (${r.helpful_count + Number(helped.includes(r.id))})`}</button><button type="button" className="tap gap-2 text-slate" onClick={() => void vote(r.id, "report")}><Flag size={16} aria-hidden />Report</button></div>
              </article>
            ))}
            {shown.length === 0 && <p className="text-slate">No reviews match this.</p>}
            {shown.length > show && <button type="button" className="btn btn-line mt-5" onClick={() => setShow(show + 10)}>Show more reviews</button>}
          </div>
        </div>
      )}
    </section>
  );
}
