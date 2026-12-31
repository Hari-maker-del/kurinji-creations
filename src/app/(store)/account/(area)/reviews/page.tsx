import type { Metadata } from "next";
import Link from "next/link";
import { Stars } from "@/components/product/reviews";
import { shortDay } from "@/lib/format";
import { requireViewer } from "@/lib/viewer";
export const metadata: Metadata = { title: "Reviews and questions" };
type P = { name: string; slug: string } | null;
export default async function Reviews() {
  const v = await requireViewer("/account/reviews");
  const [{ data: reviews }, { data: questions }, { data: due }] = await Promise.all([
    v.db.from("product_reviews").select("id,item_id,rating,title,body,seller_reply,status,products(name,slug)").eq("user_id", v.user.id).order("created_at", { ascending: false }),
    v.db.from("product_questions").select("id,question,answer,created_at,products(name,slug)").eq("user_id", v.user.id).order("created_at", { ascending: false }),
    v.db.from("store_order_items").select("id,name,order_id,store_orders!inner(user_id)").eq("store_orders.user_id", v.user.id).eq("status", "delivered").limit(20)]);
  const waiting = (due ?? []).filter(i => !reviews?.some(r => r.item_id === i.id));
  return <><h1>Reviews and questions</h1>
    {waiting.length > 0 && <section className="mt-6"><h2>Ready to review</h2><ul className="mt-2">{waiting.map(i => <li key={i.id} className="flex items-center justify-between gap-4 border-b py-2"><span>{i.name}</span><Link href={`/account/orders/${i.order_id}`} className="tap link">Review</Link></li>)}</ul></section>}
    <section className="mt-8"><h2>Your reviews</h2>{reviews?.length ? <ul className="mt-2">{reviews.map(r => { const p = r.products as unknown as P; return <li key={r.id} className="border-b py-4"><Link href={`/products/${p?.slug}`} className="font-semibold hover:underline">{p?.name}</Link><Stars n={r.rating} />{r.title && <p className="font-medium">{r.title}</p>}<p>{r.body}</p>{r.status !== "published" && <span className="tag tag-wait">Hidden by our team</span>}{r.seller_reply && <p className="note mt-2">Our reply: {r.seller_reply}</p>}</li>; })}</ul> : <p className="mt-2 text-slate">You can review products once they are delivered.</p>}</section>
    <section className="mt-8"><h2>Your questions</h2>{questions?.length ? <ul className="mt-2">{questions.map(q => { const p = q.products as unknown as P; return <li key={q.id} className="border-b py-4"><Link href={`/products/${p?.slug}`} className="text-slate hover:underline">{p?.name}, {shortDay(q.created_at)}</Link><p className="font-medium">{q.question}</p><p>{q.answer ?? "No answer yet."}</p></li>; })}</ul> : <p className="mt-2 text-slate">Ask about a product from its page.</p>}</section></>;
}
