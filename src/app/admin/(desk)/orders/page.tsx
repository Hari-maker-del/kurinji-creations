import Link from "next/link";
import { Status } from "@/components/status";
import { Empty, Head, like, Pages, SearchForm, Tabs } from "@/components/work/ui";
import { dayTime, money } from "@/lib/format";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Orders" };
const size = 30; const sets: Record<string, string[]> = { ship: ["confirmed", "processing", "packed", "ready_for_dispatch"], way: ["shipped", "out_for_delivery", "delivery_failed"], delivered: ["delivered"], cancelled: ["cancelled"] };
export default async function Orders({ searchParams }: { searchParams: Promise<{ q?: string; show?: string; page?: string }> }) {
  const p = await searchParams; const { db } = await requirePermission("orders", "logistics"); const q = like(p.q ?? ""), show = p.show ?? "", page = Math.max(1, Number(p.page) || 1);
  let find = db.from("store_orders").select(`id,order_number,customer_name,phone,created_at,payment_status,payment_method,total_paise,subtotal_paise,status,store_order_items${sets[show] ? "!inner" : ""}(id,status,quantity)`, { count: "exact" });
  if (sets[show]) find = find.in("store_order_items.status", sets[show]); if (show === "unpaid") find = find.in("payment_status", ["pending", "failed"]);
  if (q) find = /^\d{1,9}$/.test(q) ? find.or(`order_number.eq.${q},phone.like.%${q}%`) : find.or(`customer_name.ilike.%${q}%,phone.like.%${q.replace(/\D/g, "") || "x"}%`);
  const { data, count, error } = await find.order("created_at", { ascending: false }).range((page - 1) * size, page * size - 1);
  const rows = (data ?? []) as unknown as { id: string; order_number: number; customer_name: string; phone: string; created_at: string; payment_status: string; payment_method: string; total_paise: number | null; subtotal_paise: number; status: string; store_order_items: { status: string; quantity: number }[] }[];
  return <><Head title="Orders" /><SearchForm base="/admin/orders" value={q} label="Order number, name or phone" keep={show ? { show } : {}} /><Tabs base="/admin/orders" now={show} keep={q ? { q } : {}} tabs={[["", "All"], ["ship", "To ship"], ["way", "On the way"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["unpaid", "Not paid"]]} />{error && <p className="note note-bad">Orders could not be loaded. Reload the page.</p>}
    {rows.length ? <ul className="border-t">{rows.map(o => { const states = [...new Set(o.store_order_items.map(i => i.status))]; return <li key={o.id}><Link href={`/admin/orders/${o.id}`} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-b py-3 hover:bg-mist sm:grid-cols-[110px_1.3fr_1fr_auto_100px] sm:items-center"><b>#{o.order_number}</b><span className="col-start-1 sm:col-start-auto">{o.customer_name}<span className="block text-slate">{dayTime(o.created_at)}</span></span><span className="col-start-1 flex flex-wrap gap-1.5 sm:col-start-auto">{(states.length ? states : [o.status]).slice(0, 3).map(s => <Status key={s} value={s} />)}</span><span className="col-start-2 row-start-2 text-right sm:col-start-auto sm:row-start-auto"><Status value={o.payment_status} /></span><span className="col-start-2 row-start-1 text-right font-semibold tabular-nums sm:col-start-auto sm:row-start-auto">{money(o.total_paise ?? o.subtotal_paise)}</span></Link></li>; })}</ul> : <Empty>No orders match.</Empty>}
    <Pages base="/admin/orders" page={page} size={size} total={count ?? 0} keep={{ ...(q && { q }), ...(show && { show }) }} /></>;
}
