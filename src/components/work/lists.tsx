import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { day, money, shortDay } from "@/lib/format";
import { Stars } from "../product/reviews";
import { Status } from "../status";
import { AdForm, CouponForm } from "./coupon-form";
import { Act, RowAct, type FormField } from "./kit";
import { Returns } from "./orders";
import { Empty, Tabs } from "./ui";

export async function ReturnsList({ db, seller, base, show }: { db: SupabaseClient; seller?: string; base: string; show: string }) {
  let q = db.from("return_requests").select("id,kind,reason,details,photos,status,note,created_at,store_order_items(name,variant_title,quantity,net_paise,order_id,store_orders(order_number))").order("created_at", { ascending: false }).limit(100);
  if (seller) q = q.eq("seller_id", seller);
  q = show === "closed" ? q.in("status", ["rejected", "received", "completed"]) : q.in("status", ["requested", "approved", "picked_up"]);
  const { data } = await q;
  // A seller cannot read whole orders, so the order number comes through their own order list.
  const numbers = seller ? new Map(((await db.rpc("seller_orders", { p_status: null, p_limit: 200 })).data as { order_id: string; order_number: number }[] | null ?? []).map(o => [o.order_id, o.order_number])) : new Map<string, number>();
  const rows = (data ?? []).map(r => { const { store_orders, ...item } = r.store_order_items as unknown as { name: string; variant_title: string | null; quantity: number; net_paise: number; order_id: string; store_orders: { order_number: number } | null }; return { ...r, item: { ...item, order_number: store_orders?.order_number ?? numbers.get(item.order_id) ?? 0 } }; });
  return <><Tabs base={base} now={show} tabs={[["", "To do"], ["closed", "Closed"]]} />{rows.length ? <Returns rows={rows} /> : <Empty>{show ? "No closed returns yet." : "No returns need you right now."}</Empty>}</>;
}

type P = { name: string; slug: string } | null;
export async function QuestionsList({ db, productIds, staff }: { db: SupabaseClient; productIds?: string[]; staff: boolean }) {
  if (productIds && !productIds.length) return <Empty>Questions about your products appear here.</Empty>;
  let q = db.from("product_questions").select("id,question,answer,is_hidden,created_at,products!inner(name,slug,seller_id)").order("answered_at", { ascending: true, nullsFirst: true }).order("created_at", { ascending: false }).limit(80);
  if (productIds) q = q.in("product_id", productIds.slice(0, 200));
  const { data } = await q;
  if (!data?.length) return <Empty>Nobody has asked a question yet.</Empty>;
  return <ul className="border-t">{data.map(x => { const p = x.products as unknown as P; return <li key={x.id} className="border-b py-4"><Link className="text-slate hover:underline" href={`/products/${p?.slug}`}>{p?.name}, {shortDay(x.created_at)}</Link><p className="font-semibold">{x.question}</p>{x.answer && <p>{x.answer}</p>}<div className="mt-2 flex flex-wrap gap-x-5"><Act label={x.answer ? "Change answer" : "Answer"} tone={x.answer ? "link" : "line"} rpc="answer_question" args={{ p_id: x.id }} done="Answer published" ask={{ name: "p_answer", title: "Answer", label: x.question, required: true, value: x.answer ?? "" }} />{staff && <RowAct label={x.is_hidden ? "Show" : "Hide"} table="product_questions" id={x.id} change={{ is_hidden: !x.is_hidden }} done="Saved" />}</div></li>; })}</ul>;
}
export async function ReviewsList({ db, productIds, staff, held }: { db: SupabaseClient; productIds?: string[]; staff: boolean; held?: boolean }) {
  if (productIds && !productIds.length) return <Empty>Reviews of your products appear here.</Empty>;
  let q = db.from("product_reviews").select("id,rating,title,body,photos,author,status,seller_reply,report_count,created_at,products(name,slug)").order("report_count", { ascending: false }).order("created_at", { ascending: false }).limit(80);
  if (productIds) q = q.in("product_id", productIds.slice(0, 200)); if (held) q = q.or("status.eq.held,report_count.gt.0");
  const { data } = await q;
  if (!data?.length) return <Empty>{held ? "No reviews need checking." : "No reviews yet."}</Empty>;
  return <ul className="border-t">{data.map(r => { const p = r.products as unknown as P; return <li key={r.id} className="border-b py-4"><div className="flex flex-wrap items-center gap-3"><Stars n={r.rating} />{r.status !== "published" && <Status value={r.status} />}{r.report_count > 0 && staff && <span className="tag tag-bad">Reported {r.report_count} times</span>}</div>{r.title && <p className="font-semibold">{r.title}</p>}<p>{r.body}</p><p className="text-slate">{r.author} on <Link className="hover:underline" href={`/products/${p?.slug}`}>{p?.name}</Link>, {day(r.created_at)}</p>{r.seller_reply && <p className="note mt-2">Reply: {r.seller_reply}</p>}
    <div className="mt-1 flex flex-wrap gap-x-5"><Act label={r.seller_reply ? "Change reply" : "Reply"} tone="link" rpc="reply_review" args={{ p_review: r.id }} done="Reply saved" ask={{ name: "p_reply", title: "Reply to review", label: "Shown under the review", value: r.seller_reply ?? "" }} />{staff && (r.status === "published" ? <Act label="Hide" tone="link" rpc="moderate_review" args={{ p_review: r.id, p_status: "removed" }} done="Review hidden" /> : <Act label="Publish" tone="link" rpc="moderate_review" args={{ p_review: r.id, p_status: "published" }} done="Review published" />)}</div></li>; })}</ul>;
}

type Coupon = { id: string; code: string; description: string | null; discount_type: string; discount_value: number; min_order_paise: number; max_discount_paise: number | null; usage_limit: number | null; usage_count: number; per_customer_limit: number | null; first_order_only: boolean; starts_at: string | null; ends_at: string | null; is_active: boolean; is_public: boolean; scope: string; scope_id: string | null; funded_by: string };
const couponFields = (c: Coupon | null, scopes?: [string, string][]): FormField[] => [
  { name: "code", label: "Code", required: true, upper: true, maxLength: 24, value: c?.code }, { name: "description", label: "What shoppers read", maxLength: 120, value: c?.description, hint: "For example: 10% off your first bag" },
  { name: "discount_type", label: "Type", type: "select", options: [["percent", "Percent off"], ["fixed", "Rupees off"]], value: c?.discount_type ?? "percent" }, { name: "discount_value", label: "Amount (% or ₹)", type: "number", min: 1, required: true, value: c ? (c.discount_type === "fixed" ? c.discount_value / 100 : c.discount_value) : 10 },
  { name: "min_order_paise", label: "Smallest order (₹)", type: "rupees", value: c?.min_order_paise ?? 0 }, { name: "max_discount_paise", label: "Most it can take off (₹)", type: "rupees", value: c?.max_discount_paise }, { name: "usage_limit", label: "Total uses", type: "number", min: 1, value: c?.usage_limit, hint: "Empty means no limit" }, { name: "per_customer_limit", label: "Uses per customer", type: "number", min: 1, value: c ? c.per_customer_limit : 1 },
  { name: "starts_at", label: "Starts", type: "datetime", value: c?.starts_at }, { name: "ends_at", label: "Ends", type: "datetime", value: c?.ends_at },
  ...(scopes ? [{ name: "scope_key", label: "Works on", type: "select", options: scopes, value: c?.scope_id ? `${c.scope}:${c.scope_id}` : "all", wide: true } as FormField] : []),
  { name: "first_order_only", label: "First order only", type: "check", value: c?.first_order_only }, { name: "is_public", label: "Show this code in the bag", type: "check", value: c?.is_public, hint: "Leave off for codes you share privately" }, { name: "is_active", label: "Switched on", type: "check", value: c?.is_active ?? true }];
export async function Coupons({ db, seller, scopes }: { db: SupabaseClient; seller?: string; scopes?: [string, string][] }) {
  let q = db.from("promo_codes").select("*").order("created_at", { ascending: false }).limit(200); if (seller) q = q.eq("seller_id", seller);
  const list = ((await q).data ?? []) as Coupon[]; const extra = seller ? { scope: "seller", scope_id: seller, seller_id: seller, funded_by: "seller" } : { funded_by: "platform" };
  return <><div className="mb-4"><CouponForm button="Create a coupon" title="Create a coupon" fields={couponFields(null, scopes)} extra={extra} tone="main" /></div>
    {list.length ? <ul className="border-t">{list.map(c => <li key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b py-3.5"><div className="min-w-0 flex-1 basis-[230px]"><p><b>{c.code}</b> <span className={`tag ${c.is_active ? "tag-good" : ""}`}>{c.is_active ? "On" : "Off"}</span> {c.is_public && <span className="tag">Shown in bag</span>}</p><p>{c.discount_type === "percent" ? `${c.discount_value}% off` : `${money(c.discount_value)} off`}{c.max_discount_paise ? `, up to ${money(c.max_discount_paise)}` : ""}{c.min_order_paise ? `, on ${money(c.min_order_paise)} or more` : ""}</p><p className="text-slate">Used {c.usage_count}{c.usage_limit ? ` of ${c.usage_limit}` : ""} times{c.ends_at && `, ends ${day(c.ends_at)}`}{!seller && scopes?.find(s => s[0] === `${c.scope}:${c.scope_id}`) && `, ${scopes.find(s => s[0] === `${c.scope}:${c.scope_id}`)![1]}`}</p></div>
      <div className="flex gap-5"><CouponForm button="Edit" title={`Edit ${c.code}`} id={c.id} fields={couponFields(c, scopes)} tone="link" /><RowAct label={c.is_active ? "Switch off" : "Switch on"} table="promo_codes" id={c.id} change={{ is_active: !c.is_active }} done="Coupon updated" /></div></li>)}</ul> : <Empty>No coupons yet.</Empty>}</>;
}

export async function Ads({ db, seller, products }: { db: SupabaseClient; seller?: string; products?: [string, string][] }) {
  let q = db.from("ad_campaigns").select("*,products(name,slug),sellers(business_name)").order("created_at", { ascending: false }).limit(100); if (seller) q = q.eq("seller_id", seller);
  const { data } = await q;
  return <>{products && <><p className="mb-3 max-w-[64ch] text-slate">Your product appears higher in lists with a Sponsored label. You pay for each click, from your sales balance, and never more than the budget.</p><div className="mb-4">{products.length ? <AdForm products={products} /> : <p className="note">You can advertise once a product is approved.</p>}</div></>}
    {data?.length ? <ul className="border-t">{data.map(c => { const p = c.products as unknown as P; return <li key={c.id} className="border-b py-4"><div className="flex flex-wrap items-center gap-2"><Link href={`/products/${p?.slug}`} className="font-semibold hover:underline">{p?.name}</Link><Status value={c.status} />{!seller && <span className="text-slate">{(c.sellers as unknown as { business_name: string } | null)?.business_name}</span>}</div>
      <p>Spent {money(c.spent_paise)} of {money(c.budget_paise)}, {money(c.cost_per_click_paise)} a click</p><p className="text-slate">{c.impressions.toLocaleString("en-IN")} views, {c.clicks.toLocaleString("en-IN")} clicks{c.impressions > 0 && ` (${((c.clicks / c.impressions) * 100).toFixed(1)}%)`}{c.ends_at && `, ends ${day(c.ends_at)}`}</p>
      <div className="flex flex-wrap gap-x-5">{!seller && c.status === "pending" && <><Act label="Approve" tone="link" rpc="set_campaign_status" args={{ p_id: c.id, p_status: "active" }} done="Ad approved" /><Act label="Reject" tone="link" rpc="set_campaign_status" args={{ p_id: c.id, p_status: "rejected" }} done="Ad rejected" /></>}{c.status === "active" && <Act label="Pause" tone="link" rpc="set_campaign_status" args={{ p_id: c.id, p_status: "paused" }} done="Ad paused" />}{c.status === "paused" && <Act label="Resume" tone="link" rpc="set_campaign_status" args={{ p_id: c.id, p_status: "active" }} done="Ad running" />}{["active", "paused"].includes(c.status) && <Act label="End" tone="link" rpc="set_campaign_status" args={{ p_id: c.id, p_status: "ended" }} done="Ad ended" confirm="End this ad? It cannot be restarted." />}</div></li>; })}</ul> : <Empty>No ads yet.</Empty>}</>;
}
