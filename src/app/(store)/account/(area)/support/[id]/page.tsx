import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TicketThread } from "@/components/ticket-thread";
import { requireViewer } from "@/lib/viewer";
export const metadata: Metadata = { title: "Your request" };
export default async function Ticket({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const v = await requireViewer(`/account/support/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: t } = await v.db.from("support_tickets").select("*,ticket_messages(id,from_staff,body,created_at)").eq("id", id).eq("user_id", v.user.id).maybeSingle();
  if (!t) notFound();
  return <div className="max-w-[720px]"><h1>{t.subject}</h1><p className="text-slate">Request #{t.ticket_number}</p><TicketThread id={id} staff={false} resolved={t.status === "resolved"} messages={[...t.ticket_messages].sort((a, b) => a.created_at.localeCompare(b.created_at))} /></div>;
}
