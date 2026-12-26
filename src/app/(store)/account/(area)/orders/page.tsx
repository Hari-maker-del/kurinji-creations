import type { Metadata } from "next";
import Link from "next/link";
import { Package } from "lucide-react";
import { OrderList, orderColumns, type OrderRow } from "@/components/order/list";
import { PetalIcon } from "@/components/petals";
import { requireViewer } from "@/lib/viewer";
export const metadata: Metadata = { title: "Your orders" };
const groups: Record<string, string[]> = { open: ["new", "awaiting_payment", "confirmed", "processing", "packed", "shipped", "out_for_delivery"], delivered: ["delivered"], cancelled: ["cancelled"], returns: ["returned", "return_requested", "refunded"] };
export default async function Orders({ searchParams }: { searchParams: Promise<{ show?: string; page?: string }> }) {
  const { show = "", page } = await searchParams; const n = Math.max(1, Number(page) || 1);
  const v = await requireViewer("/account/orders");
  let q = v.db.from("store_orders").select(orderColumns, { count: "exact" }).eq("user_id", v.user.id);
  if (groups[show]) q = q.in("status", groups[show]);
  const { data, count } = await q.order("created_at", { ascending: false }).range((n - 1) * 10, n * 10 - 1);
  const orders = (data ?? []) as unknown as OrderRow[];
  const link = (p: number) => `/account/orders?${new URLSearchParams({ ...(show && { show }), page: String(p) })}`;
  return <>
    <h1>Your orders</h1>
    <nav className="rail my-4" aria-label="Filter orders">{[["", "All"], ["open", "On the way"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["returns", "Returned"]].map(([k, l]) => <Link key={k} href={k ? `/account/orders?show=${k}` : "/account/orders"} className="chip" aria-current={show === k ? "page" : undefined}>{l}</Link>)}</nav>
    {orders.length ? <OrderList orders={orders} /> : <div className="grid justify-items-center gap-3 py-14 text-center"><PetalIcon icon={Package} /><h2>No orders here</h2>{!v.user.phone_confirmed_at && <p className="max-w-[42ch] text-slate">Ordered as a guest? <Link href="/account/security" className="link">Verify your mobile number</Link> and those orders appear here.</p>}<Link href="/shop" className="btn btn-main mt-2">Start shopping</Link></div>}
    {(count ?? 0) > 10 && <div className="mt-6 flex justify-between">{n > 1 ? <Link className="btn btn-line" href={link(n - 1)}>Newer</Link> : <span />}{n * 10 < (count ?? 0) && <Link className="btn btn-line" href={link(n + 1)}>Older</Link>}</div>}
  </>;
}
