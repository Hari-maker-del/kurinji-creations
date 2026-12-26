import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/viewer";
export const metadata: Metadata = { title: "Sell with us", description: "Sell your handmade or designed accessories on Kurinji Creations.", alternates: { canonical: "/sell" } };
export default async function Sell() {
  const v = await getViewer();
  return <div className="wrap max-w-[900px] pt-6 lg:pt-12"><h1 className="max-w-[16ch] !text-[clamp(2.1rem,1.4rem+3.2vw,3.7rem)]">Sell your accessories on Kurinji</h1>
    <p className="mt-4 max-w-[58ch] text-[1.1rem]">For makers, designers and small brands in India. You list and pack. We bring the shoppers, take the payments and pay you.</p>
    <Link href="/seller" className="btn btn-main mt-6">{v?.seller ? "Open your seller portal" : "Register as a seller"}</Link>
    <ol className="mt-12 grid gap-8 sm:grid-cols-3">{[["Register", "Fill in your business, PAN and bank details. It takes about ten minutes."], ["Get checked", "Our team reviews your details, then approves your shop."], ["Start listing", "Take photos with your phone and add prices and stock. We approve each product."]].map(([t, d], i) => <li key={t}><h2 className="!text-[1.25rem]">{i + 1}. {t}</h2><p className="mt-1 text-slate">{d}</p></li>)}</ol>
    <div className="prose mt-10"><h2>What you need</h2><ul><li>PAN, and a GSTIN if you are registered for GST</li><li>A bank account in the business or owner&rsquo;s name</li><li>An address in India where couriers can collect</li></ul>
      <h2>What it costs</h2><p>Listing is free. We keep a commission on each sale. Your rate appears in your seller portal once your shop is approved, and every payout shows how it was worked out.</p>
      <h2>When you are paid</h2><p>Money from a sale is ready to pay out after the customer&rsquo;s return window closes.</p></div></div>;
}
