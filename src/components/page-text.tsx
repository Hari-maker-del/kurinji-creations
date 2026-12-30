import { Fragment } from "react";
import Link from "next/link";

/** Only addresses that open a page, an email or a call. Anything else stays plain text. */
export const safeHref = (href: string) => (/^(https:\/\/|mailto:|tel:|\/(?![/\\]))[^\s"<>]*$/i.test(href) ? href : null);
function inline(text: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g).map((part, i) => {
    if (/^\*\*.+\*\*$/.test(part)) return <b key={i}>{part.slice(2, -2)}</b>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part); const href = link && safeHref(link[2]);
    if (link && href) return href.startsWith("/") ? <Link key={i} href={href}>{link[1]}</Link> : <a key={i} href={href} target={href.startsWith("https") ? "_blank" : undefined} rel="noreferrer">{link[1]}</a>;
    return <Fragment key={i}>{link ? link[1] : part}</Fragment>;
  });
}
type Block = { kind: "h" | "p" | "ul" | "ol"; lines: string[] };
function blocks(text: string): Block[] {
  const out: Block[] = []; let open = false;
  for (const raw of text.split("\n")) {
    const line = raw.trim(); if (!line) { open = false; continue; }
    const [kind, value] = line.startsWith("## ") ? ["h", line.slice(3)] as const : /^[-*] /.test(line) ? ["ul", line.slice(2)] as const : /^\d+\. /.test(line) ? ["ol", line.replace(/^\d+\. /, "")] as const : ["p", line] as const;
    const last = out.at(-1);
    if (open && last && last.kind === kind && kind !== "h") last.lines.push(value); else out.push({ kind, lines: [value] });
    open = true;
  }
  return out;
}
/** Shows text that staff wrote. It makes headings, lists, bold and links, and never runs HTML. */
export function PageText({ text }: { text: string }) {
  return <>{blocks(text).map((b, i) => b.kind === "h" ? <h2 key={i}>{inline(b.lines[0])}</h2> : b.kind === "p" ? <p key={i}>{b.lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l)}</Fragment>)}</p>
    : b.kind === "ul" ? <ul key={i}>{b.lines.map((l, j) => <li key={j}>{inline(l)}</li>)}</ul> : <ol key={i}>{b.lines.map((l, j) => <li key={j}>{inline(l)}</li>)}</ol>)}</>;
}
