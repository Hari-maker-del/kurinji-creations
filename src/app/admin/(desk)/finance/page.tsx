import { ExportCsv } from "@/components/work/export-csv";
import { Empty, Head } from "@/components/work/ui";
import { plural } from "@/lib/format";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Tax export" };
export default async function Finance() {
  const { db } = await requirePermission("finance");
  const { data: tax, error } = await db.from("store_order_items").select("id,name,quantity,net_paise,gst_bps,hsn_code,status,delivered_at,store_orders(order_number,created_at)").not("delivered_at", "is", null).order("delivered_at", { ascending: false }).limit(1000);
  const rows = (tax ?? []).map(t => { const o = t.store_orders as unknown as { order_number: number; created_at: string } | null; return [o?.order_number ?? "", o?.created_at.slice(0, 10) ?? "", t.delivered_at.slice(0, 10), t.name, t.quantity, t.hsn_code ?? "", t.gst_bps / 100, t.net_paise / 100, Math.round((t.net_paise * 10000) / (10000 + t.gst_bps)) / 100, t.status]; });
  return <><Head title="Tax export" lead="Delivered items with GST, for your accountant. The file holds the latest 1,000.">{rows.length > 0 && <ExportCsv name="delivered-items.csv" rows={[["Order", "Order date", "Delivered", "Item", "Quantity", "HSN", "GST %", "Paid by customer (Rs)", "Taxable value (Rs)", "Status"], ...rows]} />}</Head>
    {error ? <p className="note note-bad">The list could not be loaded. Reload the page.</p> : rows.length ? <p>{plural(rows.length, "delivered item")} ready to export.</p> : <Empty>Nothing has been delivered yet.</Empty>}</>;
}
