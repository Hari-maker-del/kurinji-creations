import Link from "next/link";
import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/viewer";
import { whatsappLink } from "@/lib/brand";
import { getSettings } from "@/lib/catalog";
import { Logo } from "@/components/shell/logo";
import { ApplyForm } from "./apply-form";
export default async function Seller() {
  const v = await requireViewer("/seller"); const s = v.seller;
  if (s?.status === "approved") redirect("/seller/dashboard");
  const details = s ? (await v.db.from("seller_private").select("*").eq("seller_id", s.id).maybeSingle()).data : null;
  const help = whatsappLink("Hello, my seller account is paused.", (await getSettings()).contact.whatsapp);
  return <><header className="border-b"><div className="wrap flex h-16 items-center justify-between"><Logo /><Link href="/" className="tap link">Back to store</Link></div></header>
    <main className="wrap max-w-[760px] pb-16 pt-7">
      {s?.status === "pending" && <div className="note note-wait mb-8 !p-5"><h1>We are checking your details</h1><p className="mt-1">You will get a notification when {s.business_name} is approved. You can correct anything below until then.</p></div>}
      {s?.status === "rejected" && <div className="note note-bad mb-8 !p-5"><h1>We need a correction</h1><p className="mt-1">{s.review_note}</p><p>Fix the details below and send them again.</p></div>}
      {s?.status === "suspended" ? <div className="note note-bad !p-5"><h1>Your shop is paused</h1><p className="mt-1">{s.review_note}</p><a className="btn btn-line mt-4 text-ink" href={help} target="_blank" rel="noreferrer">Contact us on WhatsApp</a></div>
        : <>{!s && <><h1>Register as a seller</h1><p className="mt-1 text-slate">Have your PAN, bank account and pickup address ready. Shoppers see only your business name and description.</p></>}<ApplyForm sellerId={s?.id ?? null} value={{ business_name: s?.business_name, about: s?.about, contact_name: v.name, email: v.user.email, phone: v.user.phone?.slice(-10), ...details }} /></>}
    </main></>;
}
