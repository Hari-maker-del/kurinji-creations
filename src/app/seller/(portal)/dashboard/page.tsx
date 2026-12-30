import Link from "next/link";
import { Boxes, MessageSquareText, Package, PencilLine, Truck, Undo2, type LucideIcon } from "lucide-react";
import { PetalTrio } from "@/components/petals";
import { Photo } from "@/components/photo";
import { Status } from "@/components/status";
import { DailyChart } from "@/components/work/daily-chart";
import type { SellerOrder } from "@/components/work/orders";
import { change, getReport } from "@/components/work/report";
import { Head, Stat, Stats, Tasks } from "@/components/work/ui";
import { dayTime, money } from "@/lib/format";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Home" };
export default async function Dashboard() {
  const { db, seller } = await requireSeller(); const items = () => db.from("store_order_items").select("id", { count: "exact", head: true }).eq("seller_id", seller.id);
  const [pack, ship, back, fix, low, questions, report, { data: balance }, products, before, { data: latest }] = await Promise.all([items().in("status", ["confirmed", "processing"]), items().in("status", ["packed", "ready_for_dispatch"]), db.from("return_requests").select("id", { count: "exact", head: true }).eq("seller_id", seller.id).eq("status", "requested"),
    db.from("products").select("id", { count: "exact", head: true }).eq("seller_id", seller.id).eq("approval_status", "rejected"), db.from("products").select("id,stock_quantity,low_stock_threshold").eq("seller_id", seller.id).eq("is_active", true).lte("stock_quantity", 20), db.from("product_questions").select("id,products!inner(seller_id)", { count: "exact", head: true }).eq("products.seller_id", seller.id).is("answer", null), getReport(db, 30, seller.id), db.rpc("seller_balance", { p_seller: seller.id }), db.from("products").select("id", { count: "exact", head: true }).eq("seller_id", seller.id), getReport(db, 30, seller.id, true), db.rpc("seller_orders", { p_status: null, p_limit: 5 })]);
  const lowCount = (low.data ?? []).filter(p => p.stock_quantity <= p.low_stock_threshold).length;
  const orders = (latest ?? []) as SellerOrder[];
  const tasks = ([[pack.count, "item", "to pack", "/seller/orders", Package], [ship.count, "item", "ready to ship", "/seller/orders?show=packed", Truck], [back.count, "return", "waiting for your answer", "/seller/returns", Undo2], [fix.count, "product", "sent back for changes", "/seller/products?show=rejected", PencilLine], [questions.count, "question", "to answer", "/seller/questions", MessageSquareText], [lowCount, "product", "low or sold out", "/seller/inventory?show=low", Boxes]] as [number | null, string, string, string, LucideIcon][])
    .filter(t => t[0]).map(([n, one, what, href, icon]) => ({ n: n!, one, what, href, icon }));
  return <><Head title="Home"><Link href="/seller/products/new" className="btn btn-main">Add a product</Link></Head>
    {!products.count && <div className="mb-7 grid items-center gap-6 rounded-xl bg-ink p-6 text-white sm:grid-cols-[1fr_260px] sm:p-8"><div><h2>List your first product</h2><p className="mt-2 max-w-[46ch] text-[#c9cfdb]">Take a few photos in daylight, set a price and stock, and send it for approval.</p></div><PetalTrio slugs={["earrings", "handbags", "scarves"]} tone="!bg-mist" className="hidden sm:grid" /></div>}
    <Tasks tasks={tasks} />
    <section className="mt-8"><h2 className="mb-3">Last 30 days</h2><Stats><Stat label="Sales" value={money(report?.gmv_paise)} note={change(report?.gmv_paise, before?.gmv_paise, 30)} href="/seller/analytics" /><Stat label="Orders" value={String(report?.orders ?? 0)} note={change(report?.orders, before?.orders, 30)} /><Stat label="Ready to pay out" value={money(balance?.available_paise)} href="/seller/finance" /><Stat label="Coming later" value={money(balance?.upcoming_paise)} note="After return windows close" /></Stats></section>
    <div className={`mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 ${report && orders.length ? "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" : ""}`}>{report && <DailyChart days={report.daily} />}
      {orders.length > 0 && <section className="panel !pb-0"><div className="flex items-center justify-between gap-3"><h2>Latest orders</h2><Link href="/seller/orders?show=all" className="tap link">All orders</Link></div>
        <ul className="rows mt-3">{orders.map(o => <li key={o.order_id} className="flex items-center gap-3 py-3"><span className="relative h-14 w-11 shrink-0 overflow-hidden rounded bg-mist"><Photo src={o.items[0]?.image_url} alt="" sizes="44px" /></span><span className="min-w-0 flex-1"><span className="block truncate font-medium">{o.items[0]?.name}{o.items.length > 1 && ` and ${o.items.length - 1} more`}</span><span className="block text-slate">#{o.order_number}, {dayTime(o.created_at)}</span></span>{o.items[0] && <Status value={o.items[0].status} />}</li>)}</ul></section>}</div></>;
}
