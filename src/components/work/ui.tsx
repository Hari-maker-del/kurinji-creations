import Link from "next/link";

export const Head = ({ title, lead, children }: { title: string; lead?: React.ReactNode; children?: React.ReactNode }) => <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h1>{title}</h1>{lead && <p className="mt-1 max-w-[68ch] text-slate">{lead}</p>}</div>{children && <div className="flex flex-wrap gap-2">{children}</div>}</div>;
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="border-y py-10 text-center text-slate">{children}</p>;
export const Tabs = ({ base, param = "show", now, tabs, keep }: { base: string; param?: string; now: string; tabs: [string, string, number?][]; keep?: Record<string, string> }) => <nav aria-label="Filter" className="rail mb-4">{tabs.map(([k, l, n]) => { const q = new URLSearchParams({ ...keep, ...(k ? { [param]: k } : {}) }).toString(); return <Link key={k} href={q ? `${base}?${q}` : base} className="chip" aria-current={now === k ? "page" : undefined}>{l}{n ? ` (${n})` : ""}</Link>; })}</nav>;
export function Stat({ label, value, note, href }: { label: string; value: string; note?: string; href?: string }) {
  const body = <><span className="block text-slate">{label}</span><span className="block text-[1.6rem] font-semibold leading-tight tabular-nums">{value}</span>{note && <span className="block text-slate">{note}</span>}</>;
  return href ? <Link href={href} className="block border-l-[3px] border-line py-1 pl-4 hover:border-sapphire">{body}</Link> : <div className="border-l-[3px] border-line py-1 pl-4">{body}</div>;
}
export const Stats = ({ children }: { children: React.ReactNode }) => <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">{children}</div>;
export function Pages({ base, page, size, total, keep = {} }: { base: string; page: number; size: number; total: number; keep?: Record<string, string> }) {
  const last = Math.max(1, Math.ceil(total / size)); if (last === 1) return null;
  const to = (p: number) => `${base}?${new URLSearchParams({ ...keep, page: String(p) })}`;
  return <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-3">{page > 1 ? <Link className="btn btn-line btn-sm" href={to(page - 1)}>Previous</Link> : <span />}<span className="text-slate">Page {page} of {last}</span>{page < last ? <Link className="btn btn-line btn-sm" href={to(page + 1)}>Next</Link> : <span />}</nav>;
}
export const SearchForm = ({ base, value, label, keep = {} }: { base: string; value: string; label: string; keep?: Record<string, string> }) => <form action={base} className="mb-4 flex max-w-[560px] gap-2" role="search">{Object.entries(keep).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}<input className="input min-w-0 flex-1" type="search" name="q" defaultValue={value} placeholder={label} aria-label={label} maxLength={80} /><button className="btn btn-line">Search</button></form>;
/** Text safe to place inside a PostgREST `or` filter. */
export const like = (q: string) => q.replace(/[%_,()\\"*:.]/g, " ").trim().slice(0, 80);
