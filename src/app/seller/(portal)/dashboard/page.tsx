import Link from "next/link";
import { DailyChart } from "@/components/work/daily-chart";
import { getReport } from "@/components/work/report";
import { Head, Stat, Stats } from "@/components/work/ui";
import { money, plural } from "@/lib/format";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Home" };
export default async function Dashboard() {
  const { db, seller } = await requireSeller(); const items = () => db.from("store_order_items").select("id", { count: "exact", head: true }).eq("seller_id", seller.id);
  const [pack, ship, back, fix, low, questions, report, { data: balance }, products] = await Promise.all([items().in("status", ["confirmed", "processing"]), items().in("status", ["packed", "ready_for_dispatch"]), db.from("return_requests").select("id", { count: "exact", head: true }).eq("seller_id", seller.id).eq("status", "requested"),
    db.from("products").select("id", { count: "exact", head: true }).eq("seller_id", seller.id).eq("approval_status", "rejected"), db.from("products").select("id,stock_quantity,low_stock_threshold").eq("seller_id", seller.id).eq("is_active", true).lte("stock_quantity", 20), db.from("product_questions").select("id,products!inner(seller_id)", { count: "exact", head: true }).eq("products.seller_id", seller.id).is("answer", null), getReport(db, 30, seller.id), db.rpc("seller_balance", { p_seller: seller.id }), db.from("products").select("id", { count: "exact", head: true }).eq("seller_id", seller.id)]);
  const lowCount = (low.data ?? []).filter(p => p.stock_quantity <= p.low_stock_threshold).length;
  const todo = ([[pack.count, "item", "to pack", "/seller/orders"], [ship.count, "item", "ready to ship", "/seller/orders?show=packed"], [back.count, "return", "waiting for your answer", "/seller/returns"], [fix.count, "product", "sent back for changes", "/seller/products?show=rejected"], [questions.count, "question", "to answer", "/seller/questions"], [lowCount, "product", "low or sold out", "/seller/inventory?show=low"]] as [number | null, string, string, string][]).filter(t => t[0]);
  return <><Head title="Home"><Link href="/seller/products/new" className="btn btn-main">Add a product</Link></Head>
    {!products.count && <div className="note mb-6 !p-5"><h2>List your first product</h2><p className="mt-1">Take a few photos in daylight, set a price and stock, and send it for approval.</p></div>}
    <section><h2>To do</h2>{todo.length ? <ul className="mt-2 border-t">{todo.map(([n, one, what, href]) => <li key={href}><Link href={href} className="flex min-h-[54px] items-center justify-between gap-3 border-b py-2 hover:bg-mist"><span><b>{plural(n!, one)}</b> {what}</span><span className="link">Open</span></Link></li>)}</ul> : <p className="mt-2 text-slate">You are up to date.</p>}</section>
    <section className="mt-9"><h2 className="mb-4">Last 30 days</h2><Stats><Stat label="Sales" value={money(report?.gmv_paise)} href="/seller/analytics" /><Stat label="Orders" value={String(report?.orders ?? 0)} /><Stat label="Ready to pay out" value={money(balance?.available_paise)} href="/seller/finance" /><Stat label="Coming later" value={money(balance?.upcoming_paise)} note="After return windows close" /></Stats>{report && <div className="mt-8"><DailyChart days={report.daily} /></div>}</section></>;
}
