import Link from "next/link";
import { Empty, Head, Pages, Tabs } from "@/components/work/ui";
import { dayTime, money, statusLabel } from "@/lib/format";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Activity record" };
type Values = Record<string, unknown>;
/** Stored values as people say them: paise become rupees, basis points become percent, on and off instead of true and false. */
function say(k: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "empty";
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (k.endsWith("_paise")) return money(Number(v)); if (k.endsWith("_bps")) return `${Number(v) / 100}%`;
  const text = Array.isArray(v) ? v.join(", ") : typeof v === "object" ? "details" : String(v);
  if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(text)) return "another choice"; if (/^\d{4}-\d\d-\d\dT/.test(text)) return dayTime(text);
  return text.length > 140 ? `${text.slice(0, 140)}…` : text;
}
const label = (k: string) => k.replace(/_(paise|bps|id|url)$/, "").replace(/^is_/, "").replace(/_/g, " ").replace(/^./, c => c.toUpperCase());
/** One line for each value that changed. Settings hold several values in one, so those are opened up. */
function lines(now: Values, was: Values | null): { name: string; from: string | null; to: string }[] {
  return Object.entries(now).filter(([k]) => !k.startsWith("_")).flatMap(([k, v]) => {
    const old = was?.[k];
    if (v && typeof v === "object" && !Array.isArray(v)) { const o = (old ?? {}) as Values; return lines(Object.fromEntries(Object.entries(v as Values).filter(([x, y]) => !was || JSON.stringify(y) !== JSON.stringify(o[x]))), was ? o : null); }
    if (!was && (v === null || v === "")) return [];
    const from = was ? say(k, old) : null, to = say(k, v);
    return from === to && to === "empty" ? [] : [{ name: label(k), from, to }];
  });
}
const verbs: Record<string, string> = { insert: "Added", update: "Changed", delete: "Deleted", approve: "Approved", approved: "Approved", reject: "Sent back", rejected: "Sent back", suspended: "Paused", removed: "Hid", cancel: "Cancelled", payout: "Recorded a payout to", refund: "Sent", blocked: "Blocked", unblocked: "Unblocked", points: "Changed the points of" };
const things: Record<string, string> = { product_categories: "a category", brands: "a brand", promo_codes: "a coupon", staff_members: "a staff role", store_settings: "the store settings", sellers: "a seller", products: "a product", refunds: "a refund", product_reviews: "a review", store_order_items: "an order item", store_orders: "an order", customers: "a customer", home_banners: "a banner", home_sections: "a home page row", site_pages: "a page", site_faqs: "a help question", serviceable_pincodes: "a delivery area", search_synonyms: "a search word" };
const sets: Record<string, string[]> = { products: ["products", "product_categories", "brands", "product_reviews"], orders: ["store_orders", "store_order_items", "refunds"], people: ["sellers", "customers", "staff_members"], store: ["store_settings", "home_banners", "home_sections", "site_pages", "site_faqs", "serviceable_pincodes", "search_synonyms", "promo_codes"] };
const links: Record<string, (id: string) => string> = { products: id => `/admin/products/${id}`, store_orders: id => `/admin/orders/${id}`, sellers: id => `/admin/sellers/${id}`, site_pages: id => `/admin/pages/${id}` };
export default async function Audit({ searchParams }: { searchParams: Promise<{ page?: string; show?: string; who?: string }> }) {
  const p = await searchParams; const page = Math.max(1, Number(p.page) || 1), show = p.show && sets[p.show] ? p.show : "", who = /^[0-9a-f-]{36}$/i.test(p.who ?? "") ? p.who! : ""; const { db, can } = await requirePermission("analytics");
  let find = db.from("audit_logs").select("*", { count: "exact" }); if (show) find = find.in("entity", sets[show]); if (who) find = find.eq("actor_id", who);
  const [{ data, count }, staff] = await Promise.all([find.order("id", { ascending: false }).range((page - 1) * 50, page * 50 - 1), can("*") ? db.rpc("list_staff").then(r => (r.data ?? []) as { user_id: string; email: string }[]) : []]); const names = new Map(staff.map(s => [s.user_id, s.email])); const keep = { ...(show && { show }), ...(who && { who }) };
  return <><Head title="Activity record" lead="Every change made by staff, with the value before and after. Nobody can edit this list." />
    <Tabs base="/admin/audit" now={show} keep={who ? { who } : {}} tabs={[["", "Everything"], ["products", "Products"], ["orders", "Orders"], ["people", "People"], ["store", "Store"]]} />
    {staff.length > 1 && <form action="/admin/audit" className="mb-4 flex max-w-[480px] items-end gap-2">{show && <input type="hidden" name="show" value={show} />}<label className="field min-w-0 flex-1"><span>Changes by</span><select name="who" className="input" defaultValue={who}><option value="">Everyone</option>{staff.map(s => <option key={s.user_id} value={s.user_id}>{s.email}</option>)}</select></label><button className="btn btn-line">Show</button></form>}
    {data?.length ? <ul className="rows">{data.map(a => { const now = (a.detail ?? {}) as Values, was = a.before as Values | null; const name = String(now._name ?? was?.name ?? was?.title ?? was?.question ?? "") || (a.entity === "store_settings" ? statusLabel(a.entity_id ?? "") : ""); const to = a.action !== "delete" && a.entity_id && links[a.entity]?.(a.entity_id);
      return <li key={a.id} className="py-3"><p><b>{verbs[a.action] ?? statusLabel(a.action)}</b> {things[a.entity] ?? a.entity.replace(/_/g, " ")}{name && <>: {to ? <Link className="link" href={to}>{name}</Link> : name}</>}</p>
        {a.detail && <ul>{lines(now, a.action === "update" ? was : null).map(l => <li key={l.name} className="break-words"><span className="text-slate">{l.name}:</span> {l.from !== null && <><span className="line-through decoration-slate">{l.from}</span> to </>}{l.to}</li>)}</ul>}
        <p className="text-slate">{names.get(a.actor_id) && `${names.get(a.actor_id)}, `}{dayTime(a.created_at)}</p></li>; })}</ul> : <Empty>{show || who ? "No changes match." : "Nothing recorded yet."}</Empty>}
    <Pages base="/admin/audit" page={page} size={50} total={count ?? 0} keep={keep} /></>;
}
