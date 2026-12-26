import Link from "next/link";
import { Status } from "@/components/status";
import { Empty, Head, Initial, Tabs } from "@/components/work/ui";
import { day } from "@/lib/format";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Sellers" };
export type StaffSeller = { id: string; business_name: string; slug: string; status: string; is_house: boolean; about: string | null; review_note: string | null; commission_bps: number; created_at: string; owner_email: string | null; products: number; available_paise: number; upcoming_paise: number; rating_avg: number | null };
export default async function Sellers({ searchParams }: { searchParams: Promise<{ show?: string }> }) { const { show = "" } = await searchParams; const { db } = await requirePermission("sellers"); const { data } = await db.rpc("list_sellers", { p_status: show || null }); const list = (data ?? []) as StaffSeller[];
  return <><Head title="Sellers" /><Tabs base="/admin/sellers" now={show} tabs={[["", "All"], ["pending", "To check"], ["approved", "Approved"], ["rejected", "Sent back"], ["suspended", "Paused"]]} />{list.length ? <ul className="rows">{list.map(s => <li key={s.id}><Link className="flex items-center gap-4 py-3 hover:bg-mist" href={`/admin/sellers/${s.id}`}><Initial name={s.business_name} /><span className="min-w-0 flex-1"><b>{s.business_name}</b> {s.is_house && <span className="tag">Our own shop</span>}<span className="block text-slate">{s.products} products, commission {s.commission_bps / 100}%, joined {day(s.created_at)}</span></span><Status value={s.status} /></Link></li>)}</ul> : <Empty>No sellers here.</Empty>}</>; }
