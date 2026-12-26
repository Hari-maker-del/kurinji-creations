import Link from "next/link";
import { DailyChart } from "@/components/work/daily-chart";
import { getReport } from "@/components/work/report";
import { Head, Stat, Stats } from "@/components/work/ui";
import { money, plural } from "@/lib/format";
import { requireViewer } from "@/lib/viewer";
import type { Counts } from "./layout";
export default async function Overview() {
  const v = await requireViewer("/admin"); if (!v.permissions.length) return null;
  const [{ data }, report] = await Promise.all([v.db.rpc("admin_counts"), v.can("analytics") ? getReport(v.db, 30) : null]); const n = (data ?? {}) as Partial<Counts>;
  const todo = ([["orders logistics", n.to_ship, "order item", "to pack or ship", "/admin/orders?show=ship"], ["orders", n.returns_open, "return", "open", "/admin/returns"], ["finance", n.refunds_open, "refund", "to send", "/admin/refunds"], ["support", n.tickets_open, "support request", "waiting", "/admin/support"], ["catalogue", n.products_pending, "product", "to approve", "/admin/products?show=pending"], ["sellers", n.sellers_pending, "seller", "to check", "/admin/sellers?show=pending"], ["marketing", n.ads_pending, "ad", "to approve", "/admin/promotions?show=ads"], ["support", n.reviews_held, "review", "to check", "/admin/reviews"], ["catalogue", n.low_stock, "product", "low or sold out", "/admin/inventory?show=low"]] as [string, number | undefined, string, string, string][]).filter(t => t[0].split(" ").some(v.can) && t[1]);
  return <><Head title={v.name ? `Hello, ${v.name.split(" ")[0]}` : "Overview"} />
    <section><h2>To do</h2>{todo.length ? <ul className="mt-2 border-t">{todo.map(([, c, one, what, href]) => <li key={href}><Link href={href} className="flex min-h-[54px] items-center justify-between gap-3 border-b py-2 hover:bg-mist"><span><b>{plural(c!, one)}</b> {what}</span><span className="link">Open</span></Link></li>)}</ul> : <p className="mt-2 text-slate">Nothing is waiting for you.</p>}</section>
    {report && <section className="mt-9"><h2 className="mb-4">Last 30 days</h2><Stats><Stat label="Sales" value={money(report.gmv_paise)} href="/admin/analytics" /><Stat label="Orders" value={report.orders.toLocaleString("en-IN")} /><Stat label="Customer accounts" value={(n.customers ?? 0).toLocaleString("en-IN")} /><Stat label="Sellers" value={(n.sellers ?? 0).toLocaleString("en-IN")} /></Stats><div className="mt-8"><DailyChart days={report.daily} /></div></section>}</>;
}
