import Link from "next/link";
import { notFound } from "next/navigation";
import { Status } from "@/components/status";
import { docKinds } from "@/components/work/doc-kinds";
import { OpenDocument } from "@/components/work/documents";
import { Act } from "@/components/work/kit";
import { Head } from "@/components/work/ui";
import { day } from "@/lib/format";
import { requirePermission } from "@/lib/viewer";
import type { StaffSeller } from "../page";
export const metadata = { title: "Seller" };
export default async function Seller({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!/^[0-9a-f-]{36}$/i.test(id)) notFound(); const v = await requirePermission("sellers"); const [{ data }, { data: d }, { data: docs }] = await Promise.all([v.db.rpc("list_sellers", { p_id: id }), v.db.from("seller_private").select("*").eq("seller_id", id).maybeSingle(), v.db.from("seller_documents").select("*").eq("seller_id", id).order("created_at", { ascending: false })]);
  const s = (data as StaffSeller[] | null)?.[0]; if (!s) notFound(); const review = (status: string) => ({ rpc: "review_seller", args: { p_id: id, p_status: status } });
  return <><Link className="tap link" href="/admin/sellers">All sellers</Link><Head title={s.business_name} lead={s.about}><Status value={s.status} /></Head>
    {s.review_note && <p className="note mb-5">Last note: {s.review_note}</p>}
    <div className="mb-8 flex flex-wrap gap-3">{s.status !== "approved" && <Act label="Approve" tone="main" {...review("approved")} args={{ ...review("approved").args, p_commission_bps: s.commission_bps }} done="Seller approved" confirm={`Approve ${s.business_name}? They can list products and receive orders.`} />}{["pending"].includes(s.status) && <Act label="Ask for a correction" {...review("rejected")} done="Sent back to the seller" ask={{ title: "Ask for a correction", label: "What needs to change?", required: true }} />}{s.status === "approved" && !s.is_house && <Act label="Pause this shop" tone="stop" {...review("suspended")} done="Shop paused" ask={{ title: `Pause ${s.business_name}`, label: "Reason, shown to the seller", required: true }} />}{s.status === "approved" && <Link className="btn btn-line btn-sm" href={`/store/${s.slug}`}>See shop page</Link>}{v.can("finance") && <Link className="btn btn-line btn-sm" href={`/admin/finance?seller=${id}`}>Payouts</Link>}</div>
    <div className="grid items-start gap-5 lg:grid-cols-2"><section className="panel"><h2>Business details</h2>{d ? <dl className="mt-3 grid grid-cols-[130px_1fr] gap-y-2 [&_dt]:text-slate"><dt>Contact</dt><dd>{d.contact_name}</dd><dt>Phone</dt><dd><a className="link" href={`tel:${d.phone}`}>{d.phone}</a></dd><dt>Email</dt><dd className="break-all">{d.email}</dd><dt>PAN</dt><dd>{d.pan}</dd><dt>GSTIN</dt><dd>{d.gstin ?? "Not registered"}</dd><dt>Bank</dt><dd>{d.bank_holder}<br />{d.bank_account}, {d.bank_ifsc}</dd><dt>Address</dt><dd>{d.address} {d.pincode}</dd><dt>Agreement</dt><dd>{d.agreement_accepted_at ? `Accepted ${day(d.agreement_accepted_at)}` : "Not accepted"}</dd></dl> : <p className="mt-2 text-slate">This is the store&apos;s own shop, so there are no application details.</p>}</section>
      <section className="panel"><h2>Documents</h2>{docs?.length ? <ul className="mt-2 rows">{docs.map(x => <li key={x.id} className="flex items-center justify-between"><span>{docKinds.find(k => k[0] === x.kind)?.[1] ?? "Other"}, {day(x.created_at)}</span><OpenDocument path={x.path} label="Open" /></li>)}</ul> : <p className="mt-2 text-slate">No documents sent.</p>}
        <h2 className="mt-8">Commission</h2><p className="my-2">{s.commission_bps / 100}% of the selling price. A change applies to new orders.</p>{s.status === "approved" && !s.is_house && <Act label="Change commission" {...review("approved")} done="Commission changed" ask={{ name: "p_commission_percent", title: "Change commission", label: "Percent of selling price", type: "number", required: true, value: String(s.commission_bps / 100) }} scale={["p_commission_percent", "p_commission_bps", 100]} />}</section></div></>;
}
