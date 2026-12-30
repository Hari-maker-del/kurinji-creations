import Link from "next/link";
import { ExportCsv } from "@/components/work/export-csv";
import { RowAct } from "@/components/work/kit";
import { Empty, Head, Pages } from "@/components/work/ui";
import { day } from "@/lib/format";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Email list" };
export default async function Emails({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = Math.max(1, Number((await searchParams).page) || 1); const { db } = await requirePermission("marketing"); const { data, count } = await db.from("newsletter_subscribers").select("email,created_at", { count: "exact" }).is("unsubscribed_at", null).order("created_at", { ascending: false }).range((page - 1) * 200, page * 200 - 1);
  return <><Link className="tap link" href="/admin/customers">Customers</Link><Head title="Email list" lead="People who asked for new arrivals and offers by email. Take someone off as soon as they ask.">{data?.length ? <ExportCsv name="email-list.csv" rows={[["Email", "Joined"], ...data.map(e => [e.email, e.created_at.slice(0, 10)])]} /> : null}</Head>{data?.length ? <ul className="rows">{data.map(e => <li key={e.email} className="flex items-center justify-between gap-3 py-1.5"><span className="min-w-0 break-all">{e.email}<span className="block text-slate">Joined {day(e.created_at)}</span></span><RowAct label="Remove" table="newsletter_subscribers" id={e.email} idColumn="email" done="Removed from the list" confirm={`Remove ${e.email} from the list?`} /></li>)}</ul> : <Empty>Nobody has signed up yet. The form is at the bottom of every store page.</Empty>}<Pages base="/admin/customers/emails" page={page} size={200} total={count ?? 0} /></>;
}
