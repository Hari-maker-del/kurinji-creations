import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { money, plural, shortDay } from "@/lib/format";
import { Photo } from "../photo";
import { Status } from "../status";
type Item = { name: string; image_url: string | null; quantity: number };
export type OrderRow = { id: string; order_number: number; created_at: string; status: string; payment_status: string; total_paise: number | null; subtotal_paise: number; store_order_items: Item[]; items: unknown };
export const orderColumns = "id,order_number,created_at,status,payment_status,total_paise,subtotal_paise,items,store_order_items(name,image_url,quantity)";
export function OrderList({ orders }: { orders: OrderRow[] }) {
  return <ul>{orders.map(o => { const items = o.store_order_items.length ? o.store_order_items : (Array.isArray(o.items) ? o.items : []) as Item[]; const count = items.reduce((n, i) => n + i.quantity, 0); return (
    <li key={o.id} className="border-b first:border-t"><Link href={`/account/orders/${o.id}`} className="flex items-center gap-4 py-4 hover:bg-mist">
      <span className="relative h-20 w-16 shrink-0 overflow-hidden rounded-md bg-mist"><Photo src={items[0]?.image_url} alt="" sizes="64px" /></span>
      <span className="min-w-0 flex-1"><Status value={o.payment_status === "pending" || o.payment_status === "failed" ? "awaiting_payment" : o.status} /><span className="mt-1 block truncate font-medium">{items[0]?.name ?? "Order"}{items.length > 1 && ` and ${items.length - 1} more`}</span><span className="block text-slate">#{o.order_number}, {shortDay(o.created_at)}, {plural(count, "item")}{o.status !== "cancelled" && `, ${money(o.total_paise ?? o.subtotal_paise)}`}</span></span>
      <ChevronRight size={20} className="shrink-0 text-slate" aria-hidden /></Link></li>); })}</ul>;
}
