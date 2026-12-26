import { Empty, Head, Pages } from "@/components/work/ui";
import { dayTime, money, statusLabel } from "@/lib/format";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Activity record" };
/** Stored values as people say them: paise become rupees, basis points become percent, on and off instead of true and false. */
function describe(detail: Record<string, unknown>): string[] {
  return Object.entries(detail).filter(([, v]) => v !== null && v !== "").flatMap(([k, v]) => {
    if (typeof v === "object" && !Array.isArray(v)) return describe(v as Record<string, unknown>);
    const name = k.replace(/_(paise|bps)$/, "").replace(/_/g, " ").replace(/^./, c => c.toUpperCase());
    return `${name}: ${k.endsWith("_paise") ? money(Number(v)) : k.endsWith("_bps") ? `${Number(v) / 100}%` : typeof v === "boolean" ? (v ? "yes" : "no") : Array.isArray(v) ? v.join(", ") : String(v)}`;
  });
}
const verbs: Record<string, string> = { insert: "Added", update: "Changed", delete: "Deleted", approve: "Approved", reject: "Sent back", rejected: "Sent back", suspended: "Paused", removed: "Hid", cancel: "Cancelled", payout: "Recorded a payout to", refund: "Sent" };
const things: Record<string, string> = { product_categories: "a category", brands: "a brand", promo_codes: "a coupon", staff_members: "a staff role", store_settings: "the store settings", sellers: "a seller", products: "a product", refunds: "a refund", product_reviews: "a review", store_order_items: "an order item" };
export default async function Audit({ searchParams }: { searchParams: Promise<{ page?: string }> }) { const page = Math.max(1, Number((await searchParams).page) || 1); const { db, can } = await requirePermission("analytics"); const { data, count } = await db.from("audit_logs").select("*", { count: "exact" }).order("id", { ascending: false }).range((page - 1) * 50, page * 50 - 1); const staff = can("*") ? ((await db.rpc("list_staff")).data as { user_id: string; email: string }[] | null) ?? [] : []; const who = new Map(staff.map(s => [s.user_id, s.email]));
  return <><Head title="Activity record" lead="Approvals, refunds, payouts and role changes. Nobody can edit this list." />{data?.length ? <ul className="rows">{data.map(a => <li key={a.id} className="py-3"><p><b>{verbs[a.action] ?? statusLabel(a.action)}</b> {things[a.entity] ?? a.entity.replace(/_/g, " ")}{who.get(a.actor_id) && ` by ${who.get(a.actor_id)}`}</p>{a.detail && describe(a.detail).length > 0 && <p className="break-words">{describe(a.detail).join(", ")}</p>}<p className="text-slate">{dayTime(a.created_at)}</p></li>)}</ul> : <Empty>Nothing recorded yet.</Empty>}<Pages base="/admin/audit" page={page} size={50} total={count ?? 0} /></>; }
