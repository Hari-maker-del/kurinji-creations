import type { Metadata } from "next";
import Link from "next/link";
import { PetalTrio } from "@/components/petals";
import { getViewer } from "@/lib/viewer";
export const metadata: Metadata = { title: "Sell with us", description: "Sell your handmade or designed accessories on Kurinji Creations.", alternates: { canonical: "/sell" } };
export default async function Sell() {
  const v = await getViewer();
  const start = v?.seller ? "Open your seller portal" : "Register as a seller";
  const steps = [["Register", "Fill in your business, PAN and bank details. It takes about ten minutes."], ["Get checked", "Our team reviews your details, then approves your shop."], ["Start listing", "Take photos with your phone and add prices and stock. We approve each product."]];
  const facts: [string, React.ReactNode][] = [
    ["What you need", <ul key="n" className="list-disc space-y-1.5 pl-5"><li>PAN, and a GSTIN if you are registered for GST</li><li>A bank account in the business or owner&rsquo;s name</li><li>An address in India where couriers can collect</li></ul>],
    ["What it costs", "Listing is free. We keep a commission on each sale. Your rate appears in your seller portal once your shop is approved, and every payout shows how it was worked out."],
    ["When you are paid", "Money from a sale is ready to pay out after the customer’s return window closes."]];
  return <>
    <section className="overflow-clip bg-ink text-white"><div className="wrap grid items-center gap-8 py-8 lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:py-14">
      <div><h1 className="max-w-[14ch] !text-[clamp(2.1rem,1.4rem+3.2vw,3.7rem)]">Sell your accessories on Kurinji</h1>
        <p className="mt-4 max-w-[48ch] text-[1.1rem] text-[#c9cfdb]">For makers, designers and small brands in India. You list and pack. We bring the shoppers, take the payments and pay you.</p>
        <Link href="/seller" className="btn btn-light mt-6">{start}</Link></div>
      <PetalTrio slugs={["traditional-jewellery", "handbags", "scarves"]} tone="!bg-mist" className="order-first mx-auto w-full max-w-[330px] lg:order-none lg:max-w-[460px]" /></div></section>
    <div className="wrap">
      <section aria-labelledby="how" className="py-10 lg:py-14"><h2 id="how">How to start</h2>
        <ol className="mt-5 grid gap-6 sm:grid-cols-3 sm:gap-10">{steps.map(([t, d], i) => <li key={t} className="flex gap-4 sm:block"><span className="petal-block w-12 shrink-0 self-start" aria-hidden><span className="petal grid place-items-center !bg-petal pt-2 text-[1.2rem] font-semibold text-sapphire-deep">{i + 1}</span></span><div className="sm:mt-3"><h3 className="text-[1.2rem]">{t}</h3><p className="mt-1 text-slate">{d}</p></div></li>)}</ol></section>
      <div className="divide-y border-t">{facts.map(([t, d]) => <section key={t} className="grid gap-2 py-7 lg:grid-cols-[1fr_1.6fr] lg:gap-10"><h2>{t}</h2><div className="max-w-[62ch]">{d}</div></section>)}</div>
      <Link href="/seller" className="btn btn-main mt-4">{start}</Link>
    </div>
  </>;
}
