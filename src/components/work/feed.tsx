import Link from "next/link";
import { CircleHelp, MessageCircle, MessageSquareText, ReceiptText, Store, Undo2, UserRound, type LucideIcon } from "lucide-react";
import { dayTime } from "@/lib/format";
export type Happening = { kind: string; title: string; detail: string | null; at: string; href: string };
const icons: Record<string, LucideIcon> = { order: ReceiptText, return: Undo2, customer: UserRound, seller: Store, ticket: MessageCircle, review: MessageSquareText, question: CircleHelp };
/** What customers and sellers did last, newest first. The database leaves out what this person's role may not see. */
export function Feed({ items, all }: { items: Happening[]; all: boolean }) {
  if (!items.length) return null;
  return <section className="panel mt-5 !pb-0"><div className="flex items-center justify-between gap-3"><h2>Happening in the store</h2>{all && <Link href="/admin/audit" className="tap link">Staff changes</Link>}</div>
    <ul className="rows mt-3">{items.map((x, i) => { const Icon = icons[x.kind] ?? ReceiptText; return <li key={i}><Link href={x.href} className="flex items-center gap-3 py-2.5 hover:bg-mist"><Icon size={20} strokeWidth={1.8} className="shrink-0 text-violet" aria-hidden /><span className="min-w-0 flex-1"><b>{x.title}</b><span className="block truncate text-slate">{x.detail}</span></span><span className="shrink-0 text-right text-[.92rem] text-slate">{dayTime(x.at)}</span></Link></li>; })}</ul></section>;
}
