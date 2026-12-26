import Link from "next/link";
import { notFound } from "next/navigation";
import { Status } from "@/components/status";
import { SellerOrders } from "@/components/work/orders";
import { Head } from "@/components/work/ui";
import { dayTime, money, statusLabel } from "@/lib/format";
import { orderTotal } from "@/lib/payments/confirm";
import { staffOrder } from "@/lib/staff-orders";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Order" };
export default async function Order({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await requirePermission("orders", "logistics"); const found = await staffOrder(db, (await params).id); if (!found) notFound(); const { order: o, items, parts } = found;
  const [{ data: events }, { data: money_ }, { data: refunds }, { data: warehouses }, { data: emails }] = await Promise.all([db.from("order_events").select("id,item_id,status,note,created_at").eq("order_id", o.id).order("created_at", { ascending: false }), db.from("payment_transactions").select("*").eq("order_id", o.id).order("created_at"), db.from("refunds").select("*").eq("order_id", o.id), db.from("warehouses").select("id,name,seller_id").eq("is_active", true), db.from("store_notification_events").select("id,event_type,delivery_status,created_at").eq("order_id", o.id).order("created_at")]);
  const name = new Map(items.map(i => [i.id, i.name])); const legacy = !items.length;
  return <><Link className="tap link" href="/admin/orders">All orders</Link><Head title={`Order #${o.order_number}`} lead={`${dayTime(o.created_at)}, ${money(orderTotal(o))}`}><Link className="btn btn-line" href={`/order/${o.id}/invoice`}>Invoice</Link></Head>
    <div className="mb-6 flex flex-wrap items-center gap-3"><Status value={o.payment_status} /><span>{o.payment_method === "cod" ? "Pay on delivery" : "Online payment"}</span>{o.razorpay_payment_id && <span className="break-all text-slate">{o.razorpay_payment_id}</span>}</div>
    {legacy ? <p className="note note-wait">This order was placed before the marketplace. Manage it in the <Link className="link" href="/admin/store">earlier admin</Link>.</p> : <SellerOrders orders={parts} warehouses={parts.length === 1 ? (warehouses ?? []).filter(w => w.seller_id === parts[0].seller_id) : []} base="/admin/orders" />}
    <div className="mt-6 grid items-start gap-5 lg:grid-cols-2"><section className="panel"><h2>Money</h2><dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5 tabular-nums"><dt>Items</dt><dd className="text-right">{money(o.subtotal_paise)}</dd>{([["Coupon", -(o.discount_paise ?? 0)], ["Points", -(o.loyalty_discount_paise ?? 0)], ["Delivery", o.shipping_paise], ["Pay on delivery fee", o.cod_fee_paise], ["Gift wrap", o.gift_wrap_paise]] as [string, number][]).filter(x => x[1]).map(([l, v]) => <div key={l} className="contents"><dt>{l}</dt><dd className="text-right">{v < 0 ? "−" : ""}{money(Math.abs(v))}</dd></div>)}<dt className="border-t pt-2 font-semibold">Total</dt><dd className="border-t pt-2 text-right font-semibold">{money(orderTotal(o))}</dd></dl>
      <ul className="mt-4">{(money_ ?? []).map(t => <li key={t.id} className="border-t py-2">{statusLabel(t.kind)} {money(t.amount_paise)} <span className="block break-all text-slate">{t.provider_ref}, {dayTime(t.created_at)}</span></li>)}{(refunds ?? []).filter(r => r.status !== "processed").map(r => <li key={r.id} className="border-t py-2">Refund {money(r.amount_paise)} <Status value={r.status} /> <Link className="link" href="/admin/refunds">Open refunds</Link></li>)}</ul></section>
      <section className="panel"><h2>History</h2><ol className="mt-3">{(events ?? []).map(e => <li key={e.id} className="border-t py-2"><b>{statusLabel(e.status)}</b>{e.item_id && `, ${name.get(e.item_id) ?? ""}`}{e.note && <span className="block">{e.note}</span>}<span className="block text-slate">{dayTime(e.created_at)}</span></li>)}</ol>{emails && emails.length > 0 && <><h3 className="mt-6">Emails</h3><ul>{emails.map(e => <li key={e.id} className="border-t py-2">{statusLabel(e.event_type)}: {statusLabel(e.delivery_status)}</li>)}</ul></>}</section></div></>;
}
