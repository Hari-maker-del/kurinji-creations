import { money } from "@/lib/format";
import type { Quote } from "@/lib/types";

export function Totals({ quote: q, points = 0, busy }: { quote: Quote; points?: number; busy?: boolean }) {
  const rows: [string, string, boolean?][] = [
    ["Price", money(q.mrp_paise)],
    ...(q.mrp_paise > q.subtotal_paise ? [["Product discount", `−${money(q.mrp_paise - q.subtotal_paise)}`, true] as [string, string, boolean]] : []),
    ...(q.discount_paise ? [[`Coupon ${q.coupon}`, `−${money(q.discount_paise)}`, true] as [string, string, boolean]] : []),
    ["Delivery", q.shipping_paise ? money(q.shipping_paise) : "Free"],
    ...(q.gift_wrap_paise ? [["Gift wrap", money(q.gift_wrap_paise)] as [string, string]] : []),
    ...(q.cod_fee_paise ? [["Pay on delivery fee", money(q.cod_fee_paise)] as [string, string]] : []),
    ...(points ? [["Reward points", `−${money(points)}`, true] as [string, string, boolean]] : []),
  ];
  const saved = q.mrp_paise - q.subtotal_paise + q.discount_paise + points;
  return <div aria-busy={busy} className={busy ? "opacity-60" : ""}>
    <dl className="grid gap-2">{rows.map(([k, v, good]) => <div key={k} className="flex justify-between gap-4"><dt>{k}</dt><dd className={`tabular-nums ${good ? "font-medium text-leaf" : ""}`}>{v}</dd></div>)}
      <div className="mt-1 flex justify-between gap-4 border-t pt-3 text-[1.15rem] font-semibold"><dt>Total</dt><dd className="tabular-nums" data-testid="total">{money(q.total_paise - points)}</dd></div></dl>
    <p className="hint mt-1">Includes all taxes</p>
    {saved > 0 && <p className="note note-good mt-3 font-medium">You save {money(saved)} on this order</p>}
  </div>;
}
