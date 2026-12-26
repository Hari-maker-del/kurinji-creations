import type { Metadata } from "next";
import Link from "next/link";
import { dayTime } from "@/lib/format";
import { requireViewer } from "@/lib/viewer";
import { MarkRead, Preferences } from "./controls";
export const metadata: Metadata = { title: "Notifications" };
export default async function Notifications() {
  const v = await requireViewer("/account/notifications");
  const [{ data: list }, { data: prefs }] = await Promise.all([v.db.from("notifications").select("*").eq("user_id", v.user.id).order("created_at", { ascending: false }).limit(60), v.db.from("notification_preferences").select("*").eq("user_id", v.user.id).maybeSingle()]);
  return <>
    <h1>Notifications</h1>{list?.some(n => !n.read_at) && <MarkRead />}
    {list?.length ? <ul className="mt-4">{list.map(n => { const body = <><span className="flex items-start gap-2"><span className={`font-semibold ${n.read_at ? "font-normal" : ""}`}>{n.title}</span>{!n.read_at && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-violet"><span className="sr-only">New</span></span>}</span>{n.body && <span className="block">{n.body}</span>}<span className="block text-slate">{dayTime(n.created_at)}</span></>; return <li key={n.id} className="border-b">{n.href ? <Link href={n.href} className="block py-3.5 hover:bg-mist">{body}</Link> : <div className="py-3.5">{body}</div>}</li>; })}</ul> : <p className="mt-4 text-slate">Order updates, price drops and replies appear here.</p>}
    <Preferences userId={v.user.id} value={{ email_orders: true, email_offers: false, price_drops: true, back_in_stock: true, ...prefs }} />
  </>;
}
