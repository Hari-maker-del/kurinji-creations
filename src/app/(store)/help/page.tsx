import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { JsonLd } from "@/components/json-ld";
import { getSettings } from "@/lib/catalog";
import { contact, faqs, topics } from "@/lib/help";
export const metadata: Metadata = { title: "Help", description: "Answers about orders, delivery, payment and returns.", alternates: { canonical: "/help" } };
export default async function Help() {
  const groups = faqs(await getSettings());
  return <div className="wrap max-w-[860px] pt-6"><JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: groups.flatMap(g => g.items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } }))) }} />
    <h1>How can we help?</h1>
    <div className="mt-5 flex flex-wrap gap-3"><Link href="/track" className="btn btn-main">Track an order</Link><Link href="/account/orders" className="btn btn-line">Cancel or return</Link>{process.env.ANTHROPIC_API_KEY && <Link href="/assistant" className="btn btn-line">Shopping assistant</Link>}</div>
    {groups.map(g => <section key={g.group} className="mt-9"><h2>{g.group}</h2><div className="mt-2 border-t">{g.items.map(([q, a]) => <details key={q} className="group border-b"><summary className="flex min-h-[56px] list-none items-center justify-between gap-4 py-2 font-medium [&::-webkit-details-marker]:hidden">{q}<ChevronDown size={20} className="shrink-0 transition-transform group-open:rotate-180" aria-hidden /></summary><p className="pb-4 pr-8">{a}</p></details>)}</div></section>)}
    <section className="mt-9"><h2>Read more</h2><ul className="mt-2">{Object.entries(topics).map(([k, t]) => <li key={k}><Link href={`/help/${k}`} className="block border-b py-3"><span className="font-medium">{t.title}</span><span className="block text-slate">{t.summary}</span></Link></li>)}</ul></section>{contact}</div>;
}
