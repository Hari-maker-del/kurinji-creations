"use client";

import { useCallback, useEffect, useState } from "react";
import { slugify } from "@/lib/validation";
import { SectionHeading, revalidateStorefront, useAdmin } from "./shared";

type Category = { id: string; name: string; slug: string; kind: "category" | "collection"; description: string | null; image_url: string | null; is_active: boolean; show_on_home: boolean; sort_order: number; seo_title: string | null; seo_description: string | null };
const EMPTY = { name: "", kind: "category" as Category["kind"], description: "", image_url: "", is_active: true, show_on_home: true, sort_order: "0", seo_title: "", seo_description: "" };
const ALLOWED_IMAGE = ["image/jpeg", "image/png", "image/webp"];

export function CategoriesSection({ onChanged }: { onChanged: () => void }) {
  const { supabase, notify } = useAdmin();
  const [rows, setRows] = useState<Category[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from("product_categories").select("*").order("kind").order("sort_order").order("name");
    setRows((data ?? []) as Category[]);
  }, [supabase]);
  useEffect(() => {
    void load();
  }, [load]);

  async function upload(file?: File) {
    if (!file) return;
    if (!ALLOWED_IMAGE.includes(file.type) || file.size > 5 * 1024 * 1024) return notify("Use a JPG, PNG or WebP image up to 5 MB.");
    setBusy(true);
    const path = `categories/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg"}`;
    const { error } = await supabase.storage.from("site-media").upload(path, file, { contentType: file.type });
    setBusy(false);
    if (error) return notify(error.message);
    setForm((f) => ({ ...f, image_url: supabase.storage.from("site-media").getPublicUrl(path).data.publicUrl }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (form.name.trim().length < 2) return notify("Enter a name.");
    setBusy(true);
    const row = {
      name: form.name.trim(),
      kind: form.kind,
      description: form.description.trim() || null,
      image_url: form.image_url || null,
      is_active: form.is_active,
      show_on_home: form.show_on_home,
      sort_order: Number(form.sort_order) || 0,
      seo_title: form.seo_title.trim() || null,
      seo_description: form.seo_description.trim() || null,
    };
    // The slug is set once so category links stay stable.
    const { error } = editing
      ? await supabase.from("product_categories").update(row).eq("id", editing)
      : await supabase.from("product_categories").insert({ ...row, slug: slugify(form.name) });
    setBusy(false);
    if (error) return notify(error.code === "23505" ? "A category with this name already exists." : error.message);
    notify("Saved.");
    setForm(EMPTY);
    setEditing(null);
    await revalidateStorefront();
    onChanged();
    void load();
  }

  const list = (kind: Category["kind"]) => rows.filter((row) => row.kind === kind);

  return (
    <>
      <SectionHeading eyebrow="SHOP ORGANISATION" title="Categories & collections" description="Categories group products by type (one per product). Collections are curated edits — assign products to them from the product editor." />
      <form className="admin-panel admin-form" onSubmit={save}>
        <h2>{editing ? "Edit" : "Add"} {form.kind}</h2>
        <div className="admin-form-grid">
          <label>Name<input required maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label>Type<select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as Category["kind"] })} disabled={Boolean(editing)}><option value="category">Category</option><option value="collection">Collection</option></select></label>
          <label className="span-two">Description<input maxLength={300} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <label>Display order<input type="number" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value })} /></label>
          <label>Tile image<input type="file" accept={ALLOWED_IMAGE.join(",")} disabled={busy} onChange={(e) => void upload(e.target.files?.[0])} /></label>
          <label>SEO title<input maxLength={70} value={form.seo_title} onChange={(e) => setForm({ ...form, seo_title: e.target.value })} /></label>
          <label>SEO description<input maxLength={160} value={form.seo_description} onChange={(e) => setForm({ ...form, seo_description: e.target.value })} /></label>
        </div>
        {form.image_url && <p className="admin-help">Image: {form.image_url.split("/").pop()} <button type="button" className="admin-text-button" onClick={() => setForm({ ...form, image_url: "" })}>Remove</button></p>}
        <div className="admin-checks">
          <label><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Visible</label>
          <label><input type="checkbox" checked={form.show_on_home} onChange={(e) => setForm({ ...form, show_on_home: e.target.checked })} /> Show on homepage</label>
        </div>
        <div className="admin-form-actions">
          {editing && <button type="button" className="admin-secondary" onClick={() => { setEditing(null); setForm(EMPTY); }}>Cancel</button>}
          <button className="admin-primary" disabled={busy}>Save</button>
        </div>
      </form>
      {(["category", "collection"] as const).map((kind) => (
        <div key={kind} className="admin-panel">
          <h2>{kind === "category" ? "Categories" : "Collections"}</h2>
          <div className="admin-list">
            {list(kind).map((row) => (
              <div key={row.id} className="admin-list-row">
                <div><strong>{row.name}</strong><br /><small>/category/{row.slug} · order {row.sort_order} · {row.is_active ? "visible" : "hidden"}{row.show_on_home ? " · on homepage" : ""}</small></div>
                <button type="button" className="admin-text-button" onClick={() => { setEditing(row.id); setForm({ name: row.name, kind: row.kind, description: row.description ?? "", image_url: row.image_url ?? "", is_active: row.is_active, show_on_home: row.show_on_home, sort_order: String(row.sort_order), seo_title: row.seo_title ?? "", seo_description: row.seo_description ?? "" }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
