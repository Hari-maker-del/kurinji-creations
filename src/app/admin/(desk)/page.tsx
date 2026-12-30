import Link from "next/link";
import { Banknote, Boxes, Megaphone, MessageCircle, MessageSquareText, Package, Store, Tag, Undo2, type LucideIcon } from "lucide-react";
import { DailyChart } from "@/components/work/daily-chart";
import { OrderRows, type OrderRow } from "@/components/work/order-rows";
import { change, getReport } from "@/components/work/report";
import { Head, Stat, Stats, Tasks } from "@/components/work/ui";
import { money } from "@/lib/format";
import { requireViewer } from "@/lib/viewer";
import { Feed, type Happening } from "@/components/work/feed";
import type { Counts } from "./layout";
export default async function Overview() {
  const v = await requireViewer("/admin"); if (!v.permissions.length) return null;
  const seesOrders = v.can("orders") || v.can("logistics"), seesSales = v.can("analytics");
  const [{ data }, report, before, latest, { data: feed }] = await Promise.all([v.db.rpc("admin_counts"), seesSales ? getReport(v.db, 30) : null, seesSales ? getReport(v.db, 30, undefined, true) : null,
    seesOrders ? v.db.from("store_orders").select("id,order_number,customer_name,created_at,payment_status,total_paise,subtotal_paise,status,store_order_items(status)").order("created_at", { ascending: false }).limit(5) : null, v.db.rpc("admin_feed", { p_limit: 12 })]);
  const n = (data ?? {}) as Partial<Counts>; const orders = (latest?.data ?? []) as OrderRow[];
  const tasks = ([["orders logistics", n.to_ship, "order item", "to pack or ship", "/admin/orders?show=ship", Package], ["orders", n.returns_open, "return", "open", "/admin/returns", Undo2], ["finance", n.refunds_open, "refund", "to send", "/admin/refunds", Banknote], ["support", n.tickets_open, "support request", "waiting", "/admin/support", MessageCircle], ["catalogue", n.products_pending, "product", "to approve", "/admin/products?show=pending", Tag], ["sellers", n.sellers_pending, "seller", "to check", "/admin/sellers?show=pending", Store], ["marketing", n.ads_pending, "ad", "to approve", "/admin/promotions?show=ads", Megaphone], ["support", n.reviews_held, "review", "to check", "/admin/reviews", MessageSquareText], ["catalogue", n.low_stock, "product", "low or sold out", "/admin/inventory?show=low", Boxes]] as [string, number | undefined, string, string, string, LucideIcon][])
    .filter(t => t[0].split(" ").some(v.can) && t[1]).map(([, c, one, what, href, icon]) => ({ n: c!, one, what, href, icon }));
  return <><Head title={v.name ? `Hello, ${v.name.split(" ")[0]}` : "Overview"} /><Tasks tasks={tasks} />
    {report && <section className="mt-8"><h2 className="mb-3">Last 30 days</h2><Stats><Stat label="Sales" value={money(report.gmv_paise)} note={change(report.gmv_paise, before?.gmv_paise, 30)} href="/admin/analytics" /><Stat label="Orders" value={report.orders.toLocaleString("en-IN")} note={change(report.orders, before?.orders, 30)} /><Stat label="Customer accounts" value={(n.customers ?? 0).toLocaleString("en-IN")} /><Stat label="Sellers" value={(n.sellers ?? 0).toLocaleString("en-IN")} /></Stats></section>}
    <div className={`mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 ${report && orders.length ? "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" : ""}`}>{report && <DailyChart days={report.daily} />}
      {orders.length > 0 && <section className="panel !pb-0"><div className="flex items-center justify-between gap-3"><h2>Latest orders</h2><Link href="/admin/orders" className="tap link">All orders</Link></div><OrderRows rows={orders} brief /></section>}</div><Feed items={(feed ?? []) as Happening[]} all={v.can("analytics")} /></>;
}
