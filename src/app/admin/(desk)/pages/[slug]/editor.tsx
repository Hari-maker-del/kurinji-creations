"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PageText } from "@/components/page-text";
import { useRun } from "@/components/work/kit";
import { fill, type SitePage } from "@/lib/pages";
import { createClient } from "@/lib/supabase/client";
/** Writes one page: plain text with a few buttons, and beside it the page as customers will see it. */
export function PageEditor({ page, fresh, builtIn, saved, values }: { page: SitePage; fresh: boolean; builtIn: boolean; saved: boolean; values: Record<string, string | null> }) {
  const router = useRouter(); const { run, busy } = useRun(); const box = useRef<HTMLTextAreaElement>(null);
  const [title, setTitle] = useState(page.title), [summary, setSummary] = useState(page.summary), [body, setBody] = useState(page.body), [on, setOn] = useState(page.is_published);
  const put = (before: string, after: string, sample: string) => { const el = box.current!; const { selectionStart: a, selectionEnd: b } = el; const picked = body.slice(a, b) || sample; const lead = before.endsWith(" ") && a > 0 && body[a - 1] !== "\n" ? "\n" : ""; setBody(body.slice(0, a) + lead + before + picked + after + body.slice(b)); requestAnimationFrame(() => { el.focus(); const at = a + lead.length + before.length; el.setSelectionRange(at, at + picked.length); }); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); const slug = fresh ? title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-|-$/g, "") : page.slug; const row = { slug, title: title.trim(), summary: summary.trim(), body, is_published: on }; const t = createClient().from("site_pages");
    const ok = await run(fresh ? (async () => (slug.length < 2 || slug === "new" || slug === "about" ? { error: new Error("Give the page a longer title, in English letters, so it can have an address.") } : t.insert(row)))() : t.upsert(row), on ? "Saved. The store shows it within a minute." : "Saved. Customers cannot see it."); if (ok && fresh) router.replace(`/admin/pages/${slug}`);
  };
  const remove = async () => { if (!window.confirm(builtIn ? "Bring back the original text? Your version is removed." : `Delete the page “${page.title}”?`)) return; if (await run(createClient().from("site_pages").delete().eq("slug", page.slug), builtIn ? "The original text is back" : "Page deleted")) router.replace("/admin/pages"); };
  const tool = "btn btn-line btn-sm";
  return <div className="grid items-start gap-5 lg:grid-cols-2"><form onSubmit={e => void save(e)} className="panel grid gap-4">
    <label className="field"><span>Title</span><input className="input" required minLength={2} maxLength={90} value={title} onChange={e => setTitle(e.target.value)} /></label>
    <label className="field"><span>{page.slug === "about" ? "Opening words" : "Short description, shown in the list of help pages"}</span><textarea className="input !min-h-20" maxLength={300} value={summary} onChange={e => setSummary(e.target.value)} /></label>
    <div className="grid gap-2"><div className="flex flex-wrap gap-2" role="group" aria-label="Add to the text"><button type="button" className={tool} onClick={() => put("## ", "\n", "Heading")}>Heading</button><button type="button" className={tool} onClick={() => put("- ", "", "List item")}>List</button><button type="button" className={tool} onClick={() => put("**", "**", "bold words")}>Bold</button><button type="button" className={tool} onClick={() => put("[", "](/shop)", "words to tap")}>Link</button></div>
      <label className="field"><span>Text</span><textarea ref={box} className="input !min-h-[360px]" maxLength={30000} value={body} onChange={e => setBody(e.target.value)} /></label>
      <details><summary className="tap link cursor-pointer">Amounts you can use</summary><p className="hint">Type these with the brackets. They follow Charges and rules. A line is hidden while its amount is switched off.</p><ul className="mt-2">{Object.entries(values).map(([k, v]) => <li key={k}><b>{`{${k}}`}</b>: {v ?? "switched off"}</li>)}</ul></details></div>
    {page.slug in { about: 1 } || <label className="check"><input type="checkbox" checked={on} onChange={e => setOn(e.target.checked)} /><span>Shown to customers</span></label>}
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2"><button className="btn btn-main" disabled={busy}>Save page</button>{saved && <button type="button" className="tap link" disabled={busy} onClick={() => void remove()}>{builtIn ? "Bring back the original" : "Delete page"}</button>}</div></form>
    <section className="panel min-w-0 lg:sticky lg:top-20"><h2 className="border-b pb-3">Preview</h2><p className="mt-4 text-[1.5rem] font-semibold leading-tight">{title || "Title"}</p><div className="prose mt-3 break-words"><PageText text={fill(body, values)} /></div></section></div>;
}
