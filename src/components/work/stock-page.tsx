import type { SupabaseClient } from "@supabase/supabase-js";
import { dayTime } from "@/lib/format";
import { StockTable, type StockRow } from "./stock-table";
import { Empty, Head, like, SearchForm, Tabs } from "./ui";
export async function StockPage({ db, seller, base, query }: { db: SupabaseClient; seller?: string; base: string; query: { show?: string; q?: string } }) {
  const show = query.show ?? "", q = like(query.q ?? "");
  let find = db.from("products").select("id,name,sku,stock_quantity,low_stock_threshold,product_images(image_url,sort_order),product_variants(id,colour,size,sku,stock_quantity,sort_order)"); if (seller) find = find.eq("seller_id", seller); if (q) find = find.or(`name.ilike.%${q}%,sku.ilike.%${q}%`);
  let log = db.from("store_inventory_logs").select("id,product_name,adjustment,new_stock,reason,created_at").order("created_at", { ascending: false }).limit(30);
  const { data } = await find.order("stock_quantity").order("name").limit(300); if (seller) log = log.in("product_id", (data ?? []).map(p => p.id));
  const { data: history } = await log;
  const rows = (data ?? []).flatMap((p): StockRow[] => { const base = { product_id: p.id, name: p.name, low: p.low_stock_threshold, image: [...p.product_images].sort((a, b) => a.sort_order - b.sort_order)[0]?.image_url ?? null }; return p.product_variants.length ? p.product_variants.map(v => ({ ...base, variant_id: v.id, option: [v.colour, v.size].filter(Boolean).join(", "), sku: v.sku, stock: v.stock_quantity })) : [{ ...base, variant_id: null, option: null, sku: p.sku, stock: p.stock_quantity }]; }).filter(r => (show === "out" ? r.stock === 0 : show === "low" ? r.stock <= r.low : true)).sort((a, b) => a.stock - b.stock);
  return <><Head title="Stock" lead="Orders lower stock by themselves. Change it here when new stock arrives or something is damaged." /><SearchForm base={base} value={q} label="Name or SKU" keep={show ? { show } : {}} /><Tabs base={base} now={show} keep={q ? { q } : {}} tabs={[["", "All"], ["low", "Low or sold out"], ["out", "Sold out"]]} />
    {rows.length ? <StockTable rows={rows} /> : <Empty>Nothing matches.</Empty>}
    <section className="mt-10"><h2>Recent changes</h2>{history?.length ? <div tabIndex={0} className="table-wrap"><table className="table mt-2 min-w-[540px]"><thead><tr><th>Product</th><th className="num">Change</th><th className="num">Left</th><th>Reason</th><th>When</th></tr></thead><tbody>{history.map(h => <tr key={h.id}><td>{h.product_name}</td><td className="num">{h.adjustment > 0 ? "+" : "−"}{Math.abs(h.adjustment)}</td><td className="num">{h.new_stock}</td><td>{h.reason}</td><td className="whitespace-nowrap">{dayTime(h.created_at)}</td></tr>)}</tbody></table></div> : <p className="mt-2 text-slate">No changes yet.</p>}</section></>;
}
