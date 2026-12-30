"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { brand, whatsappLink } from "@/lib/brand";
import type { CategoryNode } from "@/lib/types";
import { useStore } from "../store-provider";
import { Logo } from "./logo";

export function Footer({ categories, contact }: { categories: CategoryNode[]; contact: { whatsapp: string; instagram: string; email: string | null; tagline: string } }) {
  const path = usePathname();
  const { toast } = useStore();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState("");
  if (path.startsWith("/checkout")) return null;
  const subscribe = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const res = await fetch("/api/newsletter", { method: "POST", body: JSON.stringify({ email }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { toast(data.error ?? "Your email could not be saved.", { bad: true }); return; }
    setEmail(""); toast("You are on the list");
  };
  const groups: [string, [string, string][]][] = [
    ["Shop", [...categories.map(c => [c.name, `/category/${c.slug}`] as [string, string]), ["Offers", "/shop?deals=1&sort=discount"]]],
    ["Help", [["Track an order", "/track"], ["Returns and refunds", "/help/returns"], ["Delivery", "/help/delivery"], ["Help centre", "/help"], ["Contact support", "/account/support"]]],
    ["Kurinji", [["Our story", "/about"], ["Sell with us", "/sell"], ["Privacy", "/help/privacy"], ["Terms", "/help/terms"]]],
  ];
  const task = /^\/(account|login|cart)/.test(path);
  return <>
    {task && <div className="h-[calc(var(--bottom-nav)+40px)] lg:hidden" />}
    <footer className={`${task ? "hidden lg:block" : ""} mt-16 bg-ink pb-[calc(var(--bottom-nav)+var(--buy-bar,0px)+24px)] text-white lg:pb-10`}>
      <div className="wrap grid gap-6 pt-9 lg:grid-cols-[1.4fr_2fr] lg:pt-14">
        <div className="max-w-md">
          <Logo dark />
          <p className="mt-3 text-[#c9cfdb]">{contact.tagline.replace(/\.$/, "")}.</p>
          <form onSubmit={subscribe} className="mt-6">
            <label className="field"><span>New arrivals and offers, by email</span>
              <span className="flex gap-2"><input className="input min-w-0 flex-1 text-ink" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Your email" autoComplete="email" /><button className="btn btn-light" disabled={busy}>Sign up</button></span>
            </label>
          </form>
          <p className="mt-5 flex flex-wrap gap-x-6"><a className="tap underline underline-offset-4" href={whatsappLink(undefined, contact.whatsapp)} target="_blank" rel="noreferrer">WhatsApp</a><a className="tap underline underline-offset-4" href={contact.instagram} target="_blank" rel="noreferrer">Instagram</a>{contact.email && <a className="tap break-all underline underline-offset-4" href={`mailto:${contact.email}`}>{contact.email}</a>}</p>
        </div>
        <div className="sm:grid sm:grid-cols-3 sm:gap-8">
          {groups.map(([title, links]) => <nav key={title} aria-label={title} className="border-b border-white/15 last:border-0 sm:border-0">
            <h2 className="text-[1.1rem]"><button type="button" aria-expanded={open === title} onClick={() => setOpen(open === title ? "" : title)} className="flex min-h-13 w-full items-center justify-between sm:hidden">{title}<ChevronDown size={20} aria-hidden className={`transition-transform ${open === title ? "rotate-180" : ""}`} /></button><span className="mb-1 hidden sm:block">{title}</span></h2>
            <ul className={`pb-3 sm:block sm:pb-0 ${open === title ? "grid grid-cols-2" : "hidden"}`}>{links.map(([label, href]) => <li key={label}><Link href={href} className="tap text-[#dfe3ec] hover:text-white hover:underline">{label}</Link></li>)}</ul></nav>)}
        </div>
      </div>
      <p className="wrap mt-6 lg:mt-10 text-[.95rem] text-[#a9b2c8]">© {new Date().getFullYear()} {brand.name}. All prices include taxes.</p>
    </footer>
  </>;
}
