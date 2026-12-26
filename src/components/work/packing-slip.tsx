import Image from "next/image";
import Link from "next/link";
import { PrintButton } from "@/components/print-button";
import { brand } from "@/lib/brand";
import { day, money } from "@/lib/format";
import type { SellerOrder } from "./orders";
export function PackingSlip({ order: o, seller, from, back }: { order: SellerOrder; seller: string; from: { address: string; pincode: string } | null; back: string }) {
  const items = o.items.filter(i => i.status !== "cancelled"); const cash = !o.paid && o.payment_method === "cod";
  return <><div className="no-print mb-5 flex items-center justify-between gap-3"><Link className="tap link" href={back}>Orders</Link><PrintButton /></div>
    <article className="max-w-[640px] border bg-white p-5 print:border-0"><div className="flex items-center justify-between gap-4 border-b pb-4"><span className="flex items-center gap-3 font-mark text-[1.3rem]"><Image src="/brand/emblem.svg" alt="" width={50} height={34} unoptimized />{brand.name}</span><span className="text-right"><b>#{o.order_number}</b><br />{day(o.created_at)}</span></div>
      <div className="grid gap-5 py-4 sm:grid-cols-2 print:grid-cols-2"><div><p className="text-slate">To</p><p className="text-[1.15rem] font-semibold">{o.name}</p><p className="whitespace-pre-line text-[1.05rem]">{o.address}</p><p className="text-[1.05rem]">{o.phone}</p></div><div><p className="text-slate">From</p><p className="font-semibold">{seller}</p><p>{from?.address} {from?.pincode}</p></div></div>
      <p className="border-y-2 border-ink py-3 text-center text-[1.3rem] font-semibold">{cash ? `Collect ${money(items.reduce((n, i) => n + i.net_paise, 0))} plus any delivery charge shown on the order` : "Paid. Do not collect money."}</p>
      <ul className="py-3">{items.map(i => <li key={i.id} className="flex justify-between gap-4 py-1.5"><span>{i.name}{i.variant_title && `, ${i.variant_title}`}</span><b>× {i.quantity}</b></li>)}</ul>{o.gift_message && <p className="border-t pt-3">Gift card: {o.gift_message}</p>}{o.note && <p className="whitespace-pre-line break-words border-t pt-3">Note: {o.note.replace(/https?:\/\/\S+/g, "see photo in the portal")}</p>}</article></>;
}
