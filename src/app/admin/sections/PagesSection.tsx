"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDate } from "@/lib/format";
import { SectionHeading, revalidateStorefront, useAdmin } from "./shared";

type Page = { slug: string; title: string; body: string; is_published: boolean; approved_at: string | null; updated_at: string };

export function PagesSection() {
  const { supabase, notify } = useAdmin();
  const [pages, setPages] = useState<Page[]>([]);
  const [selected, setSelected] = useState<Page | null>(null);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from("content_pages").select("*").order("slug");
    setPages((data ?? []) as Page[]);
  }, [supabase]);
  useEffect(() => {
    void load();
  }, [load]);

  async function save(publish: boolean) {
    if (!selected) return;
    if (publish && !approved) return notify("Confirm that the business owner has approved this text before publishing.");
    if (publish && selected.body.trim().length < 20) return notify("Add the page text before publishing.");
    setBusy(true);
    const { data: auth } = await supabase.auth.getUser();
    const update = publish
      ? { title: selected.title.trim(), body: selected.body, is_published: true, approved_at: new Date().toISOString(), approved_by: auth.user?.id ?? null }
      : { title: selected.title.trim(), body: selected.body, is_published: false };
    const { error } = await supabase.from("content_pages").update(update).eq("slug", selected.slug);
    setBusy(false);
    if (error) return notify(error.message);
    notify(publish ? "Page published." : "Saved as draft (not visible to customers).");
    setApproved(false);
    await revalidateStorefront();
    void load();
  }

  return (
    <>
      <SectionHeading eyebrow="WEBSITE CONTENT" title="Policy & information pages" description="Unpublished pages show customers a 'being finalised' notice. Publish only text the business owner has reviewed and approved." />
      <div className="admin-panel">
        <div className="admin-list">
          {pages.map((page) => (
            <div key={page.slug} className="admin-list-row">
              <div><strong>{page.title}</strong><br /><small>/{page.slug} · {page.is_published ? `published${page.approved_at ? ` (approved ${formatDate(page.approved_at)})` : ""}` : "draft"}</small></div>
              <button type="button" className="admin-text-button" onClick={() => { setSelected(page); setApproved(false); }}>Edit</button>
            </div>
          ))}
        </div>
      </div>
      {selected && (
        <div className="admin-panel admin-form">
          <h2>Edit: {selected.title}</h2>
          <label>Title<input maxLength={120} value={selected.title} onChange={(e) => setSelected({ ...selected, title: e.target.value })} /></label>
          <label>Text<textarea rows={18} maxLength={30000} value={selected.body} onChange={(e) => setSelected({ ...selected, body: e.target.value })} /></label>
          <p className="admin-help">Formatting: blank line between paragraphs, &quot;## &quot; for a heading, &quot;- &quot; for bullet points, **bold**, [link text](https://…).</p>
          <div className="admin-checks"><label><input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} /> The business owner has reviewed and approved this text for publication.</label></div>
          <div className="admin-form-actions">
            <button type="button" className="admin-secondary" disabled={busy} onClick={() => void save(false)}>{selected.is_published ? "Unpublish & save" : "Save draft"}</button>
            <button type="button" className="admin-primary" disabled={busy || !approved} onClick={() => void save(true)}>Publish</button>
          </div>
        </div>
      )}
    </>
  );
}
