import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { brand } from "@/lib/brand";
import { day, money } from "@/lib/format";
import { openOrder } from "@/lib/order-access";
import { HttpError } from "@/lib/api";
import { orderTotal } from "@/lib/payments/confirm";

export const metadata: Metadata = { title: "Invoice", robots: { index: false }, referrer: "no-referrer" };

export default async function Invoice({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ token?: string }> }) {
  const { id } = await params;
  let found; try { found = await openOrder(id, (await searchParams).token, true); } catch (e) { if (e instanceof HttpError) notFound(); throw e; }
  const { order: o, admin } = found;
  if (!["paid", "cod_due", "partially_refunded", "refunded"].includes(o.payment_status)) notFound();
  const { data: items } = await admin.from("store_order_items").select("*,sellers(id,business_name,seller_private(gstin,address,pincode))").eq("order_id", id).neq("status", "cancelled").order("name");
  const bySeller = Map.groupBy(items ?? [], i => i.seller_id as string);
  const extras = ([["Delivery", o.shipping_paise], ["Gift wrap", o.gift_wrap_paise], ["Pay on delivery fee", o.cod_fee_paise]] as [string, number][]).filter(([, v]) => v);
  return (
    <div className="wrap max-w-[860px] pt-6">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3"><h1>Invoice</h1><PrintButton /></div>
      <article className="border bg-white p-5 sm:p-9 print:border-0 print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <div className="flex items-center gap-3"><img src="/brand/emblem.svg" alt="" width={58} height={40} /><span className="font-mark text-[1.5rem]">{brand.name}</span></div>
          <div className="sm:text-right"><p className="font-semibold">Order #{o.order_number}</p><p>{day(o.created_at)}</p><p>{o.payment_method === "cod" ? "Pay on delivery" : "Paid online"}</p></div>
        </div>
        <div className="mt-6"><p className="font-semibold">Delivered to</p><p className="whitespace-pre-line">{o.customer_name}{"\n"}{o.address}</p></div>
        {[...bySeller.values()].map(lines => { const s = lines[0].sellers; const secret = Array.isArray(s?.seller_private) ? s.seller_private[0] : s?.seller_private; return (
          <section key={lines[0].seller_id} className="mt-7"><h2 className="text-[1.15rem]">Sold by {s?.business_name}</h2><p className="text-slate">{[secret?.address, secret?.pincode].filter(Boolean).join(" ")}{secret?.gstin && <><br />GSTIN {secret.gstin}</>}</p>
            <div tabIndex={0} className="table-wrap"><table className="table mt-2 min-w-[520px]"><thead><tr><th>Item</th><th>HSN</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Discount</th><th className="num">GST included</th><th className="num">Amount</th></tr></thead>
              <tbody>{lines.map(i => <tr key={i.id}><td>{i.name}{i.variant_title && `, ${i.variant_title}`}</td><td>{i.hsn_code ?? ""}</td><td className="num">{i.quantity}</td><td className="num">{money(i.unit_price_paise)}</td><td className="num">{i.discount_paise ? money(i.discount_paise) : ""}</td><td className="num">{i.gst_bps ? `${money(Math.round(i.net_paise - i.net_paise / (1 + i.gst_bps / 10000)))} (${i.gst_bps / 100}%)` : ""}</td><td className="num">{money(i.net_paise)}</td></tr>)}</tbody></table></div></section>); })}
        <dl className="ml-auto mt-5 grid max-w-[300px] gap-1.5">{extras.map(([k, v]) => <div key={k} className="flex justify-between"><dt>{k}</dt><dd>{money(v)}</dd></div>)}<div className="flex justify-between border-t pt-2 text-[1.1rem] font-semibold"><dt>Order total</dt><dd>{money(orderTotal(o))}</dd></div></dl>
        <p className="hint mt-8">Prices include taxes. {![...bySeller.values()].some(l => { const p = l[0].sellers?.seller_private; return (Array.isArray(p) ? p[0] : p)?.gstin; }) && "This is an order summary, not a GST tax invoice: the seller has not given a GSTIN."}</p>
      </article>
    </div>
  );
}
