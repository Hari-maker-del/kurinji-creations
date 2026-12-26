import Link from "next/link";
import { Status } from "@/components/status";
import { Empty, Head, Tabs } from "@/components/work/ui";
import { dayTime } from "@/lib/format";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Support requests" };
export default async function Support({ searchParams }: { searchParams: Promise<{ show?: string }> }) { const { show = "" } = await searchParams; const { db } = await requirePermission("support"); const { data } = await db.from("support_tickets").select("*").eq("status", show || "open").order("updated_at", { ascending: !show }).limit(100);
  return <><Head title="Support requests" /><Tabs base="/admin/support" now={show} tabs={[["", "Waiting for us"], ["waiting_customer", "Waiting for customer"], ["resolved", "Resolved"]]} />{data?.length ? <ul className="border-t">{[...data].sort((a, b) => ["urgent", "high", "normal"].indexOf(a.priority) - ["urgent", "high", "normal"].indexOf(b.priority)).map(t => <li key={t.id}><Link href={`/admin/support/${t.id}`} className="flex items-center justify-between gap-3 border-b py-3.5 hover:bg-mist"><span className="min-w-0"><b>{t.subject}</b><span className="block text-slate">Request {t.ticket_number}, {dayTime(t.updated_at)}</span></span><span className="flex gap-2">{t.priority !== "normal" && <span className="tag tag-bad">{t.priority === "urgent" ? "Urgent" : "High"}</span>}<Status value={t.status} /></span></Link></li>)}</ul> : <Empty>{show ? "Nothing here." : "Every request has an answer."}</Empty>}</>; }
