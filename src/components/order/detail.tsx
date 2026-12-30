import Link from "next/link";
import { CircleCheck, Clock3, FileText } from "lucide-react";
import { openOrder } from "@/lib/order-access";
import { whatsappLink } from "@/lib/brand";
import { getSettings } from "@/lib/catalog";
import { dayTime, money, shortDay, statusLabel } from "@/lib/format";
import { orderTotal } from "@/lib/payments/confirm";
import { Photo } from "../photo";
import { Status } from "../status";
import { ItemActions, PendingPayment, Reorder } from "./actions";
import { ClearPlaced } from "./clear-placed";

const steps = [["confirmed", "Confirmed"], ["packed", "Packed"], ["shipped", "Shipped"], ["out_for_delivery", "Out for delivery"], ["delivered", "Delivered"]] as const;
const reached: Record<string, number> = { pending: -1, confirmed: 0, processing: 0, packed: 1, ready_for_dispatch: 1, shipped: 2, out_for_delivery: 3, delivered: 4 };

function Progress({ status, times }: { status: string; times: Record<string, string> }) {
  const at = reached[status];
  if (at === undefined || at < 0) return null;
  return <ol className="mt-4 grid grid-cols-5" aria-label={`Progress: ${statusLabel(status)}`}>
    {steps.map(([key, label], i) => <li key={key} className="relative pr-1 text-[.86rem] leading-tight" aria-current={i === at ? "step" : undefined}>
      <span aria-hidden className={`mb-2 block h-1.5 ${i === 0 ? "rounded-l-full" : ""} ${i === 4 ? "rounded-r-full" : ""} ${i <= at ? "bg-leaf" : "bg-line"}`} />
      <span className={i <= at ? "font-semibold" : "text-slate"}>{label}</span>{times[key] && <span className="block text-slate">{shortDay(times[key])}</span>}</li>)}
  </ol>;
}

export async function OrderDetail({ id, token, signedInOwner, justPlaced }: { id: string; token?: string; signedInOwner: string | null; justPlaced?: boolean }) {
  const { order: o, admin } = await openOrder(id, token);
  const [{ data: items }, { data: shipments }, { data: events }, { data: refunds }, { data: returns }, { data: reviews }] = await Promise.all([
    admin.from("store_order_items").select("*,sellers(business_name,slug),products(slug)").eq("order_id", id).order("name"),
    admin.from("shipments").select("*,shipment_items(item_id)").eq("order_id", id).order("created_at"),
    admin.from("order_events").select("item_id,status,note,created_at").eq("order_id", id).order("created_at"),
    admin.from("refunds").select("id,item_id,amount_paise,status,reason,created_at,processed_at").eq("order_id", id),
    admin.from("return_requests").select("item_id,kind,status,note").in("item_id", (await admin.from("store_order_items").select("id").eq("order_id", id)).data?.map(i => i.id) ?? []),
    signedInOwner ? admin.from("product_reviews").select("item_id,rating,title,body,photos").eq("user_id", signedInOwner) : Promise.resolve({ data: [] as { item_id: string; rating: number; title: string | null; body: string | null; photos: string[] }[] }),
  ]);
  const mine = Boolean(signedInOwner && o.user_id === signedInOwner);
  const waiting = ["pending", "failed"].includes(o.payment_status) && o.stock_held;
  const total = orderTotal(o);
  const help = whatsappLink(`Hello Kurinji Creations, I need help with order #${o.order_number}.`, (await getSettings()).contact.whatsapp);
  return <>
    {justPlaced && <ClearPlaced />}
    {justPlaced && !waiting && o.status !== "cancelled" && <div className="note note-good mb-6 flex items-start gap-3 !p-5"><CircleCheck size={28} className="shrink-0" aria-hidden /><div><h2>Order placed. Thank you!</h2><p className="mt-1">{o.email ? `We are emailing the details to ${o.email}.` : "Keep this page to follow your order."} {o.payment_method === "cod" && `Please keep ${money(total)} ready for the courier.`}</p></div></div>}
    {waiting && <div className="note note-wait mb-6 !p-5"><div className="flex items-start gap-3"><Clock3 size={26} className="shrink-0" aria-hidden /><div><h2>{justPlaced ? "Checking your payment" : o.payment_status === "failed" ? "The payment did not go through" : "This order is not paid yet"}</h2><p className="mt-1">{justPlaced ? "If money left your account, this page updates by itself as soon as the bank confirms it." : `Your items are held until ${dayTime(o.hold_expires_at)}.`}</p></div></div><PendingPayment order={id} token={o.access_token} polling={Boolean(justPlaced)} /></div>}
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1>Order #{o.order_number}</h1><p className="text-slate">Placed {dayTime(o.created_at)}</p></div>
      <Status value={o.status === "new" && o.payment_method === "cod" ? "confirmed" : o.status} />
    </div>
    {o.status !== "cancelled" && o.status !== "delivered" && o.status !== "returned" && o.estimate_min && !waiting && <p className="mt-2 text-[1.1rem] font-medium">Estimated delivery {shortDay(o.estimate_min)} to {shortDay(o.estimate_max)}</p>}

    <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-12">
      <ul>{(items ?? []).map(i => {
        const shipment = shipments?.find(s => s.shipment_items.some((x: { item_id: string }) => x.item_id === i.id));
        const times = Object.fromEntries((events ?? []).filter(e => !e.item_id || e.item_id === i.id).map(e => [e.status, e.created_at]));
        const refund = refunds?.find(r => r.item_id === i.id); const back = returns?.find(r => r.item_id === i.id);
        const cancelNote = i.status === "cancelled" ? events?.filter(e => e.item_id === i.id && e.status === "cancelled").at(-1)?.note : null;
        const until = i.delivered_at && i.return_days ? new Date(new Date(i.delivered_at).getTime() + i.return_days * 864e5) : null;
        return <li key={i.id} className="border-b py-5 first:border-t">
          <div className="flex gap-4"><span className="relative h-24 w-[76px] shrink-0 overflow-hidden rounded-md bg-mist"><Photo src={i.image_url} alt="" sizes="76px" /></span>
            <div className="min-w-0 flex-1"><p className="font-semibold leading-snug">{i.products?.slug ? <Link href={`/products/${i.products.slug}`} className="hover:underline">{i.name}</Link> : i.name}</p>
              <p className="text-slate">{[i.variant_title, `Quantity ${i.quantity}`].filter(Boolean).join(", ")}</p><p>{money(i.unit_price_paise * i.quantity)}</p><p className="text-slate">Sold by {i.sellers?.business_name}</p></div>
            {reached[i.status] === undefined && <Status value={i.status} />}</div>
          <Progress status={i.status} times={times} />
          {cancelNote && <p className="mt-2 text-slate">{cancelNote}</p>}
          {shipment && <div className="note mt-4">
            <p><b>{shipment.courier}</b>, tracking number <span className="font-semibold">{shipment.tracking_number}</span></p>
            {shipment.tracking_url && <a className="tap link" href={shipment.tracking_url} target="_blank" rel="noreferrer nofollow">Track on the courier&rsquo;s site</a>}
            <p className="hint">Statuses here are entered by the seller. The courier&rsquo;s site has the latest location.</p></div>}
          {back && <p className="note mt-3">{back.kind === "return" ? "Return" : back.kind === "exchange" ? "Exchange" : "Replacement"}: <b>{statusLabel(back.status)}</b>{back.note && `. ${back.note}`}</p>}
          {refund && <p className="note mt-3">Refund of {money(refund.amount_paise)}: <b>{refund.status === "processed" ? `sent ${shortDay(refund.processed_at)}` : "in progress"}</b>. {refund.status === "processed" ? "Banks take 5 to 7 working days to show it." : ""}</p>}
          {i.status === "delivered" && until && until.getTime() > Date.now() && !back && <p className="hint mt-3">You can return this until {shortDay(until)}.</p>}
          {mine && signedInOwner && <ItemActions item={{ id: i.id, name: i.name, status: i.status, canReturn: Boolean(until && until.getTime() > Date.now()), canReview: Boolean(i.delivered_at && i.product_id) }} userId={signedInOwner} paid={o.payment_status === "paid"} review={reviews?.find(r => r.item_id === i.id) ?? null} />}
        </li>; })}
        {!items?.length && (Array.isArray(o.items) ? o.items : []).map((i: { name: string; quantity: number; unit_price_paise: number }, n: number) => <li key={n} className="flex justify-between gap-4 border-b py-4"><span>{i.name} × {i.quantity}</span><span>{money(i.unit_price_paise * i.quantity)}</span></li>)}
      </ul>

      <aside className="grid content-start gap-6">
        <section><h2 className="mb-2 text-[1.2rem]">Payment</h2><dl className="grid gap-1.5">
          {([["Items", o.subtotal_paise], [o.coupon_code ? `Coupon ${o.coupon_code}` : "Discount", -(o.discount_paise ?? 0)], ["Reward points", -(o.loyalty_discount_paise ?? 0)], ["Delivery", o.shipping_paise], ["Gift wrap", o.gift_wrap_paise], ["Pay on delivery fee", o.cod_fee_paise]] as [string, number][]).filter(([k, v]) => v || (k === "Delivery")).map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt>{k}</dt><dd className="tabular-nums">{k === "Delivery" && !v ? "Free" : v < 0 ? `−${money(-v)}` : money(v)}</dd></div>)}
          <div className="flex justify-between gap-3 border-t pt-2 font-semibold"><dt>Total</dt><dd className="tabular-nums">{money(total)}</dd></div></dl>
          <p className="mt-2"><Status value={o.payment_status} /> <span className="text-slate">{o.payment_method === "cod" ? "" : "Paid online with Razorpay"}</span></p>
          {(refunds ?? []).filter(r => !r.item_id).map(r => <p key={r.id} className="note mt-3">Refund of {money(r.amount_paise)}: <b>{r.status === "processed" ? "sent" : "in progress"}</b>. {r.reason}.</p>)}</section>
        <section><h2 className="mb-2 text-[1.2rem]">Delivery address</h2><p className="whitespace-pre-line">{o.customer_name}{"\n"}{o.address}{"\n"}{o.phone}</p>{o.customer_note && <p className="mt-2 break-words text-slate">Note: {o.customer_note.replace(/https?:\/\/\S+/g, "photo attached")}</p>}{o.gift_message && <p className="mt-2 text-slate">Card message: {o.gift_message}</p>}</section>
        <section className="grid gap-2">
          {["paid", "cod_due", "partially_refunded", "refunded"].includes(o.payment_status) && <Link href={`/order/${id}/invoice${token ? `?token=${token}` : ""}`} className="btn btn-line"><FileText size={18} aria-hidden />Invoice</Link>}
          {(items?.length ?? 0) > 0 && !waiting && <Reorder items={(items ?? []).filter(i => i.product_id).map(i => ({ product_id: i.product_id, variant_id: i.variant_id, quantity: i.quantity }))} />}
          {mine ? <Link className="btn btn-line" href={`/account/support?order=${id}&number=${o.order_number}`}>Get help with this order</Link> : <a className="btn btn-line" href={help} target="_blank" rel="noreferrer">Get help on WhatsApp</a>}
          {!mine && <p className="hint">To cancel, return or review items, <Link href={`/login?next=${encodeURIComponent(`/account/orders/${id}`)}`} className="link">sign in with the mobile number</Link> used on this order.</p>}
        </section>
      </aside>
    </div>
  </>;
}
