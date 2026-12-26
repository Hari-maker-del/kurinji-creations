import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { money } from "@/lib/format";
import { DailyChart } from "./daily-chart";
import { Stat, Stats, Tabs } from "./ui";

export type Report = { gmv_paise: number; net_paise: number; commission_paise: number; orders: number; units: number; customers: number; cancelled: number; returned: number; items: number; daily: { day: string; paise: number; orders: number }[]; products: { product_id: string | null; name: string; units: number; paise: number }[]; categories: { name: string; paise: number }[]; views: number };
export async function getReport(db: SupabaseClient, days: number, seller?: string) {
  const { data, error } = await db.rpc("sales_report", { p_from: new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10) + "T00:00:00+05:30", p_to: new Date(Date.now() + 6e4).toISOString(), p_seller: seller ?? null });
  if (error) console.error("sales_report:", error.message);
  return data as Report | null;
}
const share = (part: number, all: number) => (all ? `${Math.round((part / all) * 100)}% of items` : undefined);

export function ReportView({ report: r, days, base, productBase }: { report: Report | null; days: number; base: string; productBase: string }) {
  if (!r) return <p className="note note-bad">The report could not be loaded. Reload the page.</p>;
  const most = Math.max(...r.categories.map(c => c.paise), 1);
  return <>
    <Tabs base={base} param="days" now={String(days)} tabs={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]]} />
    <Stats><Stat label="Sales" value={money(r.gmv_paise)} note="Before coupons and returns" /><Stat label="After coupons and returns" value={money(r.net_paise)} /><Stat label="Orders" value={r.orders.toLocaleString("en-IN")} /><Stat label="Average order" value={r.orders ? money(Math.round(r.gmv_paise / r.orders)) : "₹0"} /><Stat label="Customers" value={r.customers.toLocaleString("en-IN")} /><Stat label="Commission" value={money(r.commission_paise)} /><Stat label="Cancelled" value={String(r.cancelled)} note={share(r.cancelled, r.items)} /><Stat label="Returned" value={String(r.returned)} note={share(r.returned, r.items)} /></Stats>
    <div className="my-9"><DailyChart days={r.daily} /></div>
    <div className="grid gap-10 lg:grid-cols-2">
      <section><h2>Top products</h2>{r.products.length ? <div tabIndex={0} className="table-wrap"><table className="table mt-2"><thead><tr><th>Product</th><th className="num">Sold</th><th className="num">Sales</th></tr></thead><tbody>{r.products.map(p => <tr key={p.name + p.product_id}><td>{p.product_id ? <Link className="hover:underline" href={`${productBase}/${p.product_id}`}>{p.name}</Link> : p.name}</td><td className="num">{p.units}</td><td className="num">{money(p.paise)}</td></tr>)}</tbody></table></div> : <p className="mt-2 text-slate">No sales in this time.</p>}</section>
      <section><h2>Sales by category</h2>{r.categories.length ? <ul className="mt-3 grid gap-3">{r.categories.map(c => <li key={c.name}><span className="flex justify-between gap-3"><span>{c.name}</span><span className="tabular-nums">{money(c.paise)}</span></span><span className="mt-1 block h-2.5 rounded-r-[4px] bg-sapphire" style={{ width: `${Math.max(1, (c.paise / most) * 100)}%` }} /></li>)}</ul> : <p className="mt-2 text-slate">No sales in this time.</p>}</section>
    </div></>;
}
