import type { Metadata } from "next";
import Link from "next/link";
import { shortDay } from "@/lib/format";
import { requireViewer } from "@/lib/viewer";
import { NewTicket } from "./new";
export const metadata: Metadata = { title: "Support" };
export default async function Support({ searchParams }: { searchParams: Promise<{ order?: string; number?: string }> }) {
  const { order, number } = await searchParams; const v = await requireViewer("/account/support");
  const { data } = await v.db.from("support_tickets").select("id,ticket_number,subject,status,updated_at").eq("user_id", v.user.id).order("updated_at", { ascending: false });
  return <><h1>Support</h1><p className="mt-1">Many answers are already in <Link href="/help" className="link">help</Link>.</p>
    <NewTicket order={order && /^[0-9a-f-]{36}$/i.test(order) ? order : undefined} number={number?.replace(/\D/g, "").slice(0, 12)} />
    <section className="mt-10"><h2>Your requests</h2>{data?.length ? <ul className="mt-2">{data.map(t => <li key={t.id} className="border-b first:border-t"><Link href={`/account/support/${t.id}`} className="flex items-center justify-between gap-4 py-3.5"><span className="min-w-0"><span className="block font-medium">{t.subject}</span><span className="text-slate">#{t.ticket_number}, updated {shortDay(t.updated_at)}</span></span><span className={`tag ${t.status === "waiting_customer" ? "tag-wait" : t.status === "resolved" ? "tag-good" : ""}`}>{t.status === "waiting_customer" ? "Your reply needed" : t.status === "resolved" ? "Resolved" : "With our team"}</span></Link></li>)}</ul> : <p className="mt-2 text-slate">You have not contacted us yet.</p>}</section></>;
}
