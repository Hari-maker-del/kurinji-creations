"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { errorText } from "@/lib/errors";
import { shrinkImage } from "@/lib/image";
import { pay } from "@/lib/razorpay-client";
import { createClient } from "@/lib/supabase/client";
import { Photo } from "../photo";
import { Sheet } from "../sheet";
import { useStore } from "../store-provider";

export function PendingPayment({ order, token, polling }: { order: string; token: string; polling: boolean }) {
  const router = useRouter(); const { toast } = useStore(); const [busy, setBusy] = useState(false); const [tries, setTries] = useState(0);
  useEffect(() => { if (!polling || tries >= 12) return; const t = setTimeout(() => { router.refresh(); setTries(n => n + 1); }, 4000); return () => clearTimeout(t); }, [polling, tries, router]);
  const again = async () => {
    setBusy(true);
    try { const res = await fetch("/api/payments/resume", { method: "POST", body: JSON.stringify({ order, token }) }); const data = await res.json(); if (!res.ok) throw new Error(data.error);
      if (!data.paid && await pay(order, data.pay) === "closed") toast("Payment page closed. Nothing was charged."); }
    catch (e) { toast(e instanceof Error ? e.message : "Please try again.", { bad: true }); }
    setBusy(false); router.refresh();
  };
  const cancel = async () => { if (!confirm("Cancel this order? Your items go back on sale.")) return; setBusy(true); const res = await fetch("/api/payments/release", { method: "POST", body: JSON.stringify({ order, token }) }); if (!res.ok) toast("The order could not be cancelled. Try again.", { bad: true }); setBusy(false); router.refresh(); };
  if (polling && tries < 12) return null;
  return <div className="mt-4 flex flex-wrap gap-3"><button type="button" className="btn btn-main" disabled={busy} onClick={() => void again()}>Pay now</button><button type="button" className="btn btn-line text-ink" disabled={busy} onClick={() => void cancel()}>Cancel order</button></div>;
}

export function Reorder({ items }: { items: { product_id: string; variant_id: string | null; quantity: number }[] }) {
  const { addToBag } = useStore(); const router = useRouter();
  return <button type="button" className="btn btn-line" onClick={() => { items.forEach(addToBag); router.push("/cart"); }}>Buy these again</button>;
}

type Review = { rating: number; title: string | null; body: string | null; photos: string[] };
const cancelReasons = ["I ordered by mistake", "I found it for less", "It will take too long", "I want a different colour or size", "Something else"];
const returnReasons = ["It is damaged or broken", "I received the wrong item", "It does not match the photos", "It does not fit", "I changed my mind"];

export function ItemActions({ item, userId, paid, review }: { item: { id: string; name: string; status: string; canReturn: boolean; canReview: boolean }; userId: string; paid: boolean; review: Review | null }) {
  const router = useRouter(); const { toast } = useStore();
  const [open, setOpen] = useState<"cancel" | "return" | "review" | null>(null);
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const show = (what: "cancel" | "return" | "review") => { setPhotos(what === "review" ? review?.photos ?? [] : []); setOpen(what); };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return; setBusy(true); const db = createClient(); const added: string[] = [];
    try { for (const f of [...files].slice(0, 4 - photos.length)) { const small = await shrinkImage(f); const path = `${userId}/${crypto.randomUUID()}.${small.name.split(".").pop()}`; const { error } = await db.storage.from("customer-photos").upload(path, small, { contentType: small.type }); if (error) throw error; added.push(db.storage.from("customer-photos").getPublicUrl(path).data.publicUrl); } }
    catch (e) { toast(e instanceof Error ? e.message : "A photo could not be uploaded.", { bad: true }); }
    setPhotos(p => [...p, ...added]); setBusy(false);
  };
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget); const v = (k: string) => String(d.get(k) ?? "").trim(); const db = createClient();
    if (open === "review" && !rating) { toast("Choose a star rating.", { bad: true }); return; }
    setBusy(true);
    const { error } = open === "cancel" ? await db.rpc("cancel_order_item", { p_item: item.id, p_reason: v("reason") })
      : open === "return" ? await db.rpc("request_return", { p_item: item.id, p_kind: v("kind"), p_reason: v("reason"), p_details: v("details") || null, p_photos: photos })
      : await db.rpc("submit_review", { p_item: item.id, p_rating: rating, p_title: v("title"), p_body: v("body"), p_photos: photos });
    setBusy(false);
    if (error) { toast(errorText(error), { bad: true }); return; }
    toast(open === "cancel" ? "Item cancelled" : open === "return" ? "Return requested. The seller replies here." : "Thanks for your review"); setOpen(null); router.refresh();
  };
  const cancellable = ["confirmed", "processing"].includes(item.status);
  const returnable = item.status === "delivered" && item.canReturn;
  if (!cancellable && !returnable && !item.canReview) return null;
  const formId = `item-${item.id}`;
  const photoField = <div className="field"><span>Photos (up to 4)</span><div className="flex flex-wrap gap-2">{photos.map(src => <button type="button" key={src} className="relative h-20 w-16 overflow-hidden rounded bg-mist" onClick={() => setPhotos(p => p.filter(x => x !== src))} aria-label="Remove photo"><Photo src={src} alt="" sizes="64px" /></button>)}</div>{photos.length < 4 && <input type="file" accept="image/*" multiple className="input" aria-label="Add photos" disabled={busy} onChange={e => { void upload(e.target.files); e.target.value = ""; }} />}</div>;
  return <>
    <div className="mt-2 flex flex-wrap gap-x-6">
      {cancellable && <button type="button" className="tap link" onClick={() => show("cancel")}>Cancel item</button>}
      {returnable && <button type="button" className="tap link" onClick={() => show("return")}>Return or exchange</button>}
      {item.canReview && <button type="button" className="tap link" onClick={() => show("review")}>{review ? "Edit your review" : "Write a review"}</button>}
    </div>
    <Sheet open={open !== null} onClose={() => setOpen(null)} title={open === "cancel" ? "Cancel item" : open === "return" ? "Return or exchange" : "Your review"} foot={<button form={formId} className={`btn ${open === "cancel" ? "btn-stop" : "btn-main"}`} disabled={busy}>{busy ? "One moment" : open === "cancel" ? "Cancel this item" : open === "return" ? "Send request" : "Post review"}</button>}>
      <form id={formId} onSubmit={submit} className="grid gap-4">
        <p className="text-slate">{item.name}</p>
        {open === "cancel" && <><p>{paid ? "Your refund goes back to the way you paid." : "Nothing has been charged."}</p><fieldset><legend className="label">Why are you cancelling?</legend>{cancelReasons.map((r, i) => <label key={r} className="check"><input type="radio" name="reason" value={r} defaultChecked={i === 0} />{r}</label>)}</fieldset></>}
        {open === "return" && <><fieldset><legend className="label">What would you like?</legend>{[["return", "Send it back for a refund"], ["replacement", "Replace it with the same item"], ["exchange", "Exchange it for another colour or size"]].map(([v, l], i) => <label key={v} className="check"><input type="radio" name="kind" value={v} defaultChecked={i === 0} />{l}</label>)}</fieldset>
          <label className="field"><span>Reason</span><select name="reason" className="input">{returnReasons.map(r => <option key={r}>{r}</option>)}</select></label>
          <label className="field"><span>What happened?</span><textarea name="details" className="input" maxLength={1000} placeholder="For an exchange, say which colour or size you want" /></label>{photoField}</>}
        {open === "review" && <><fieldset><legend className="label">Rating</legend><div className="flex">{[1, 2, 3, 4, 5].map(n => <label key={n} className="relative grid h-12 w-12 cursor-pointer place-items-center rounded-full has-focus-visible:outline-3 has-focus-visible:outline-violet"><input type="radio" name="rating" className="sr-only" checked={rating === n} onChange={() => setRating(n)} aria-label={`${n} star${n > 1 ? "s" : ""}`} /><Star size={30} className={n <= rating ? "fill-amber text-amber" : "text-silver"} /></label>)}</div></fieldset>
          <label className="field"><span>Headline (optional)</span><input name="title" className="input" maxLength={120} defaultValue={review?.title ?? ""} /></label>
          <label className="field"><span>What was it like? (optional)</span><textarea name="body" className="input" maxLength={2000} defaultValue={review?.body ?? ""} /></label>{photoField}<p className="hint">Your first name is shown with the review.</p></>}
      </form>
    </Sheet>
  </>;
}
