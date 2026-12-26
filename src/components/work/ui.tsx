import Link from "next/link";
import { CircleCheck, Inbox, Search, type LucideIcon } from "lucide-react";
import { PetalIcon } from "../petals";

export const Head = ({ title, lead, children }: { title: string; lead?: React.ReactNode; children?: React.ReactNode }) => <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h1>{title}</h1>{lead && <p className="mt-1 max-w-[68ch] text-slate">{lead}</p>}</div>{children && <div className="flex flex-wrap gap-2">{children}</div>}</div>;
export const Empty = ({ children }: { children: React.ReactNode }) => <div className="panel grid justify-items-center gap-3 !py-10 text-center text-slate"><PetalIcon icon={Inbox} /><p className="max-w-[44ch]">{children}</p></div>;
/** A petal with the first letter of a name, so a long list of people or shops is easier to scan. */
export const Initial = ({ name }: { name: string }) => <span className="petal grid w-10 shrink-0 place-items-center !bg-petal pt-1.5 text-[1.1rem] font-semibold text-sapphire-deep" aria-hidden>{name.trim().charAt(0).toUpperCase() || "?"}</span>;
export type Task = { n: number; one: string; what: string; href: string; icon: LucideIcon };
/** What needs doing now, largest type on the page because it is why people open it. */
export const Tasks = ({ tasks }: { tasks: Task[] }) => <section aria-labelledby="todo"><h2 id="todo">To do</h2>{tasks.length
  ? <ul className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4 [&>li:only-child]:col-span-2">{tasks.map(({ n, one, what, href, icon: Icon }) => <li key={href}><Link href={href} className="panel flex h-full flex-col gap-1 hover:border-sapphire"><span className="flex items-start justify-between gap-2"><b className="text-[2.1rem] leading-none tabular-nums">{n.toLocaleString("en-IN")}</b><Icon size={24} strokeWidth={1.7} className="text-violet" aria-hidden /></span><span className="leading-snug"><span className="font-semibold">{n === 1 ? one : `${one}s`}</span> {what}</span></Link></li>)}</ul>
  : <p className="panel mt-3 flex items-center gap-3"><CircleCheck size={24} className="shrink-0 text-leaf" aria-hidden />Nothing is waiting for you.</p>}</section>;
export const Tabs = ({ base, param = "show", now, tabs, keep }: { base: string; param?: string; now: string; tabs: [string, string, number?][]; keep?: Record<string, string> }) => <nav aria-label="Filter" className="rail mb-4">{tabs.map(([k, l, n]) => { const q = new URLSearchParams({ ...keep, ...(k ? { [param]: k } : {}) }).toString(); return <Link key={k} href={q ? `${base}?${q}` : base} className="chip" aria-current={now === k ? "page" : undefined}>{l}{n ? ` (${n})` : ""}</Link>; })}</nav>;
export function Stat({ label, value, note, href }: { label: string; value: string; note?: string; href?: string }) {
  const body = <><span className="block text-slate">{label}</span><span className="block text-[1.6rem] font-semibold leading-tight tabular-nums">{value}</span>{note && <span className="block text-[.93rem] leading-snug text-slate">{note}</span>}</>;
  const box = "block bg-paper px-4 py-3.5 sm:px-5";
  return href ? <Link href={href} className={`${box} hover:bg-petal`}>{body}</Link> : <div className={box}>{body}</div>;
}
/** One panel split by hairlines. Give it an even number of figures, or a multiple of four on wide screens. */
export const Stats = ({ children }: { children: React.ReactNode }) => <div className="grid grid-cols-2 gap-px overflow-clip rounded-xl border bg-line lg:grid-cols-4">{children}</div>;
export function Pages({ base, page, size, total, keep = {} }: { base: string; page: number; size: number; total: number; keep?: Record<string, string> }) {
  const last = Math.max(1, Math.ceil(total / size)); if (last === 1) return null;
  const to = (p: number) => `${base}?${new URLSearchParams({ ...keep, page: String(p) })}`;
  return <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-3">{page > 1 ? <Link className="btn btn-line btn-sm" href={to(page - 1)}>Previous</Link> : <span />}<span className="text-slate">Page {page} of {last}</span>{page < last ? <Link className="btn btn-line btn-sm" href={to(page + 1)}>Next</Link> : <span />}</nav>;
}
export const SearchForm = ({ base, value, label, keep = {} }: { base: string; value: string; label: string; keep?: Record<string, string> }) => <form action={base} className="mb-4 flex max-w-[560px] gap-2" role="search">{Object.entries(keep).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}<span className="relative min-w-0 flex-1"><Search size={19} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate" aria-hidden /><input className="input" style={{ paddingLeft: 42 }} type="search" name="q" defaultValue={value} placeholder={label} aria-label={label} maxLength={80} /></span><button className="btn btn-line">Search</button></form>;
/** Text safe to place inside a PostgREST `or` filter. */
export const like = (q: string) => q.replace(/[%_,()\\"*:.]/g, " ").trim().slice(0, 80);
