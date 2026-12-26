import Link from "next/link";
import { notFound } from "next/navigation";
import { TicketThread } from "@/components/ticket-thread";
import { RowAct } from "@/components/work/kit";
import { Head } from "@/components/work/ui";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Support request" };
export default async function Ticket({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; if (!/^[0-9a-f-]{36}$/i.test(id)) notFound(); const { db, can } = await requirePermission("support"); const [{ data: t }, { data: m }] = await Promise.all([db.from("support_tickets").select("*").eq("id", id).maybeSingle(), db.from("ticket_messages").select("*").eq("ticket_id", id).order("created_at")]); if (!t) notFound();
  return <div className="max-w-[760px]"><Link className="tap link" href="/admin/support">All requests</Link><Head title={t.subject} lead={`Request ${t.ticket_number}`} /><div className="flex flex-wrap gap-x-5">{t.order_id && can("orders") && <Link className="tap link" href={`/admin/orders/${t.order_id}`}>Open the order</Link>}{(["normal", "high", "urgent"] as const).filter(p => p !== t.priority).map(p => <RowAct key={p} label={`Mark as ${p}`} table="support_tickets" id={id} change={{ priority: p }} done="Priority changed" />)}</div><TicketThread id={id} messages={m ?? []} resolved={t.status === "resolved"} staff /></div>; }
