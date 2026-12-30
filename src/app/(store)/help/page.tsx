import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, MessageCircle, Sparkles, Truck, Undo2, UserRound } from "lucide-react";
import { JsonLd } from "@/components/json-ld";
import { StillStuck } from "@/components/still-stuck";
import { getFaqs, getPages } from "@/lib/catalog";
export const metadata: Metadata = { title: "Help", description: "Answers about orders, delivery, payment and returns.", alternates: { canonical: "/help" } };
export default async function Help() {
  const tasks = [{ href: "/track", label: "Track an order", icon: Truck }, { href: "/account/orders", label: "Cancel or return", icon: Undo2 }, { href: "/account/support", label: "Message us", icon: MessageCircle }, process.env.ANTHROPIC_API_KEY ? { href: "/assistant", label: "Shopping assistant", icon: Sparkles } : { href: "/account", label: "Your account", icon: UserRound }];
  const [groups, pages] = await Promise.all([getFaqs(), getPages()]);
  return <div className="wrap max-w-[860px] pt-6"><JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: groups.flatMap(g => g.items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } }))) }} />
    <h1>How can we help?</h1>
    <ul className="mt-5 grid grid-cols-2 gap-4 sm:flex">{tasks.map(({ href, label, icon: Icon }) => <li key={href} className="sm:flex-1"><Link href={href} className="flex h-full min-h-[92px] flex-col justify-between slab gap-3 p-4 font-semibold leading-tight hover:bg-petal-deep"><Icon size={24} className="text-sapphire-deep" aria-hidden />{label}</Link></li>)}</ul>
    {groups.map(g => <section key={g.group} className="mt-9"><h2>{g.group}</h2><div className="mt-2 border-t">{g.items.map(([q, a]) => <details key={q} className="group border-b"><summary className="flex min-h-[56px] list-none items-center justify-between gap-4 py-2 font-medium [&::-webkit-details-marker]:hidden">{q}<ChevronDown size={20} className="shrink-0 transition-transform group-open:rotate-180" aria-hidden /></summary><p className="pb-4 pr-8">{a}</p></details>)}</div></section>)}
    <section className="mt-9"><h2>Read more</h2><ul className="mt-2">{pages.filter(p => p.slug !== "about").map(t => <li key={t.slug}><Link href={`/help/${t.slug}`} className="block border-b py-3"><span className="font-medium">{t.title}</span><span className="block text-slate">{t.summary}</span></Link></li>)}</ul></section><StillStuck /></div>;
}
