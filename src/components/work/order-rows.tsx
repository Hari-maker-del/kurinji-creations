import Link from "next/link";
import { dayTime, money, statusLabel } from "@/lib/format";
import { Status } from "../status";
export type OrderRow = { id: string; order_number: number; customer_name: string; created_at: string; payment_status: string; total_paise: number | null; subtotal_paise: number; status: string; store_order_items: { status: string }[] };
/** Orders as staff see them. `brief` is the short form used on the overview. */
export function OrderRows({ rows, brief }: { rows: OrderRow[]; brief?: boolean }) {
  return <ul className={`rows ${brief ? "mt-3" : ""}`}>{rows.map(o => {
    const found = [...new Set(o.store_order_items.map(i => i.status))]; const states = (found.length ? found : [o.status]).slice(0, brief ? 1 : 3);
    // An unpaid or cancelled order would otherwise say the same thing twice.
    const pay = states.some(s => statusLabel(s) === statusLabel(o.payment_status)) ? null : <Status value={o.payment_status} />;
    return <li key={o.id}><Link href={`/admin/orders/${o.id}`} className={`grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 py-3 hover:bg-mist ${brief ? "" : "lg:grid-cols-[90px_1.2fr_1.2fr_150px_110px] lg:items-center"}`}>
      <b>#{o.order_number}</b><span className={`col-start-1 min-w-0 ${brief ? "" : "lg:col-start-auto"}`}>{o.customer_name}<span className="block text-slate">{dayTime(o.created_at)}</span></span>
      <span className={brief ? "col-start-2 row-start-2 text-right" : "col-start-1 flex flex-wrap gap-1.5 lg:col-start-auto"}>{states.map(s => <Status key={s} value={s} />)}</span>
      {!brief && <span className="col-start-2 row-start-2 text-right lg:col-start-auto lg:row-start-auto lg:text-left">{pay}</span>}
      <span className={`col-start-2 row-start-1 text-right font-semibold tabular-nums ${brief ? "" : "lg:col-start-auto lg:row-start-auto"}`}>{money(o.total_paise ?? o.subtotal_paise)}</span></Link></li>; })}</ul>;
}
