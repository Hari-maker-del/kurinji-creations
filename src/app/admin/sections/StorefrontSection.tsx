"use client";

import { useCallback, useEffect, useState } from "react";
import { SectionHeading, revalidateStorefront, useAdmin } from "./shared";

type Banner = { id: string; placement: "hero" | "promo"; eyebrow: string | null; title: string; subtitle: string | null; image_url: string; image_alt: string | null; link_url: string | null; cta_label: string | null; sort_order: number; is_active: boolean };
const EMPTY = { placement: "hero" as "hero" | "promo", eyebrow: "", title: "", subtitle: "", image_url: "", image_alt: "", link_url: "", cta_label: "", sort_order: "0", is_active: true };
const ALLOWED_IMAGE = ["image/jpeg", "image/png", "image/webp"];

export function StorefrontSection() {
  const { supabase, notify } = useAdmin();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState({ enabled: true, messages: "" });

  const load = useCallback(async () => {
    const [{ data: rows }, { data: setting }] = await Promise.all([
      supabase.from("banners").select("*").order("placement").order("sort_order"),
      supabase.from("site_settings").select("value").eq("key", "announcement").maybeSingle(),
    ]);
    setBanners((rows ?? []) as Banner[]);
    const value = (setting?.value ?? {}) as { enabled?: boolean; messages?: string[] };
    setAnnouncement({ enabled: value.enabled !== false, messages: (value.messages ?? []).join("\n") });
  }, [supabase]);
  useEffect(() => {
    void load();
  }, [load]);

  async function uploadImage(file?: File) {
    if (!file) return;
    if (!ALLOWED_IMAGE.includes(file.type) || file.size > 5 * 1024 * 1024) return notify("Use a JPG, PNG or WebP image up to 5 MB.");
    setBusy(true);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `banners/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage.from("site-media").upload(path, file, { contentType: file.type, upsert: false });
    setBusy(false);
    if (error) return notify(`Upload failed: ${error.message}`);
    setForm((f) => ({ ...f, image_url: supabase.storage.from("site-media").getPublicUrl(path).data.publicUrl }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form.title.trim() || !form.image_url) return notify("A banner needs a title and an image.");
    if (form.link_url && !/^(\/|https:\/\/)/.test(form.link_url)) return notify("Links must start with / (a page on this site) or https://.");
    setBusy(true);
    const row = {
      placement: form.placement,
      eyebrow: form.eyebrow.trim() || null,
      title: form.title.trim(),
      subtitle: form.subtitle.trim() || null,
      image_url: form.image_url,
      image_alt: form.image_alt.trim() || null,
      link_url: form.link_url.trim() || null,
      cta_label: form.cta_label.trim() || null,
      sort_order: Number(form.sort_order) || 0,
      is_active: form.is_active,
    };
    const { error } = editing ? await supabase.from("banners").update(row).eq("id", editing) : await supabase.from("banners").insert(row);
    setBusy(false);
    if (error) return notify(error.message);
    notify("Banner saved.");
    setForm(EMPTY);
    setEditing(null);
    await revalidateStorefront();
    void load();
  }

  async function remove(banner: Banner) {
    if (!window.confirm(`Delete the banner "${banner.title}"?`)) return;
    const { error } = await supabase.from("banners").delete().eq("id", banner.id);
    notify(error ? error.message : "Banner deleted.");
    await revalidateStorefront();
    void load();
  }

  async function saveAnnouncement(event: React.FormEvent) {
    event.preventDefault();
    const messages = announcement.messages.split("\n").map((m) => m.trim()).filter(Boolean).slice(0, 3);
    const { error } = await supabase.from("site_settings").upsert({ key: "announcement", value: { enabled: announcement.enabled, messages }, is_public: true });
    notify(error ? error.message : "Announcement bar updated.");
    await revalidateStorefront();
  }

  return (
    <>
      <SectionHeading eyebrow="WEBSITE CONTENT" title="Storefront" description="Homepage hero slides, promotional banners and the announcement bar." />
      <form className="admin-panel admin-form" onSubmit={saveAnnouncement}>
        <h2>Announcement bar</h2>
        <label>Messages (one per line, up to 3)<textarea rows={3} maxLength={400} value={announcement.messages} onChange={(e) => setAnnouncement({ ...announcement, messages: e.target.value })} /></label>
        <div className="admin-checks"><label><input type="checkbox" checked={announcement.enabled} onChange={(e) => setAnnouncement({ ...announcement, enabled: e.target.checked })} /> Show announcement bar</label></div>
        <div className="admin-form-actions"><button className="admin-primary">Save announcement</button></div>
      </form>

      <form className="admin-panel admin-form" onSubmit={save}>
        <h2>{editing ? "Edit banner" : "Add banner"}</h2>
        <div className="admin-form-grid">
          <label>Placement<select value={form.placement} onChange={(e) => setForm({ ...form, placement: e.target.value as "hero" | "promo" })}><option value="hero">Homepage hero slide</option><option value="promo">Promotional banner</option></select></label>
          <label>Order<input type="number" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value })} /></label>
          <label>Small heading<input maxLength={60} value={form.eyebrow} onChange={(e) => setForm({ ...form, eyebrow: e.target.value })} /></label>
          <label>Title<input required maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label className="span-two">Subtitle<input maxLength={240} value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} /></label>
          <label>Button label<input maxLength={40} value={form.cta_label} onChange={(e) => setForm({ ...form, cta_label: e.target.value })} /></label>
          <label>Button link<input maxLength={300} placeholder="/category/earrings" value={form.link_url} onChange={(e) => setForm({ ...form, link_url: e.target.value })} /></label>
          <label>Image<input type="file" accept={ALLOWED_IMAGE.join(",")} disabled={busy} onChange={(e) => void uploadImage(e.target.files?.[0])} /></label>
          <label>Image description (alt text)<input maxLength={160} value={form.image_alt} onChange={(e) => setForm({ ...form, image_alt: e.target.value })} /></label>
        </div>
        {form.image_url && <p className="admin-help">Image ready: {form.image_url.split("/").pop()}</p>}
        <div className="admin-checks"><label><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Visible on the website</label></div>
        <div className="admin-form-actions">
          {editing && <button type="button" className="admin-secondary" onClick={() => { setEditing(null); setForm(EMPTY); }}>Cancel</button>}
          <button className="admin-primary" disabled={busy}>{editing ? "Save changes" : "Add banner"}</button>
        </div>
      </form>

      <div className="admin-panel">
        <h2>Current banners</h2>
        {banners.length === 0 ? <p className="admin-help">No banners yet — the homepage shows the default brand hero.</p> : (
          <div className="admin-list">
            {banners.map((banner) => (
              <div key={banner.id} className="admin-list-row">
                <div style={{ display: "flex", gap: 12 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- admin thumbnail of an uploaded asset */}
                  <img className="admin-thumb" src={banner.image_url} alt="" />
                  <div><strong>{banner.title}</strong><br /><small>{banner.placement === "hero" ? "Hero slide" : "Promo"} · order {banner.sort_order} · {banner.is_active ? "visible" : "hidden"}</small></div>
                </div>
                <div className="admin-row-actions">
                  <button type="button" className="admin-text-button" onClick={() => { setEditing(banner.id); setForm({ placement: banner.placement, eyebrow: banner.eyebrow ?? "", title: banner.title, subtitle: banner.subtitle ?? "", image_url: banner.image_url, image_alt: banner.image_alt ?? "", link_url: banner.link_url ?? "", cta_label: banner.cta_label ?? "", sort_order: String(banner.sort_order), is_active: banner.is_active }); }}>Edit</button>
                  <button type="button" className="admin-text-button" onClick={() => void remove(banner)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
