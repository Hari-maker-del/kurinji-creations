"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink, House, Menu, Package, ReceiptText, Tag, Boxes, MessageCircle, Truck, Undo2, type LucideIcon } from "lucide-react";
import { Sheet } from "../sheet";

export type NavGroup = { title: string; links: { href: string; label: string; count?: number }[] };

const icons: Record<string, LucideIcon> = { Home: House, Overview: House, Orders: ReceiptText, Products: Tag, Stock: Boxes, Returns: Undo2, Refunds: Undo2, Support: MessageCircle, Delivery: Truck };

/** The frame shared by the seller portal and store admin: a side list on desktop, a menu sheet and bottom bar on phones. */
export function WorkShell({ title, home, groups, quick, children }: { title: string; home: string; groups: NavGroup[]; quick: { href: string; label: string }[]; children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const on = (href: string) => (href === home ? path === home : path === href || path.startsWith(`${href}/`));
  const Count = ({ n }: { n?: number }) => (n ? <span className="ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-violet px-1.5 text-[.82rem] font-semibold text-white">{n > 99 ? "99+" : n}<span className="sr-only"> waiting</span></span> : null);
  const nav = groups.filter(g => g.links.length).map(g => <div key={g.title} className="mb-4"><h2 className="px-3 pb-1 text-[.95rem] text-slate">{g.title}</h2><ul>{g.links.map(l => <li key={l.href}><Link href={l.href} onClick={() => setOpen(false)} aria-current={on(l.href) ? "page" : undefined} className="flex min-h-11 items-center gap-3 rounded-lg px-3 hover:bg-mist aria-[current]:bg-petal aria-[current]:font-semibold">{l.label}<Count n={l.count} /></Link></li>)}</ul></div>);
  const waiting = groups.flatMap(g => g.links).some(l => l.count);
  return <>
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded focus:bg-white focus:p-3">Skip to content</a>
    <header className="no-print sticky top-0 z-40 flex h-15 items-center gap-3 bg-ink px-[var(--gutter)] text-white">
      <Link href={home} className="tap gap-3"><Image src="/brand/emblem-on-dark.svg" alt="" width={44} height={30} unoptimized /><span className="text-[1.1rem] font-semibold">{title}</span></Link>
      <Link href="/" className="tap ml-auto gap-2 underline-offset-4 hover:underline">View store<ExternalLink size={16} aria-hidden /></Link>
    </header>
    <div className="lg:grid lg:grid-cols-[236px_minmax(0,1fr)]">
      <nav aria-label={title} className="no-print hidden border-r px-3 py-5 lg:sticky lg:top-15 lg:block lg:h-[calc(100dvh-60px)] lg:overflow-y-auto">{nav}</nav>
      <main id="main" className="min-w-0 px-[var(--gutter)] pb-[calc(var(--bottom-nav)+48px)] pt-5 lg:pt-7"><div className="mx-auto max-w-[1180px]">{children}</div></main>
    </div>
    <nav aria-label="Shortcuts" className="no-print fixed inset-x-0 bottom-0 z-40 border-t bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden"><ul className="grid" style={{ gridTemplateColumns: `repeat(${quick.length + 1}, minmax(0, 1fr))` }}>
      {quick.map(q => { const Icon = icons[q.label] ?? Package; return <li key={q.href}><Link href={q.href} aria-current={on(q.href) ? "page" : undefined} className="flex h-[59px] flex-col items-center justify-center gap-0.5 text-[.86rem] text-slate aria-[current]:font-semibold aria-[current]:text-sapphire"><Icon size={22} strokeWidth={on(q.href) ? 2.3 : 1.9} aria-hidden />{q.label}</Link></li>; })}
      <li><button type="button" onClick={() => setOpen(true)} className="flex h-[59px] w-full flex-col items-center justify-center gap-0.5 text-[.86rem] text-slate"><span className="relative"><Menu size={22} aria-hidden />{waiting && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-violet" />}</span>More</button></li></ul></nav>
    <Sheet open={open} onClose={() => setOpen(false)} title={title}>{nav}</Sheet>
  </>;
}
