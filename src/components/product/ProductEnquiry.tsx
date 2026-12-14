"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { whatsappLink } from "@/lib/env";

type Props = { productId: string; productName: string; allowsCustomization: boolean; customizationNotes: string | null; whatsappNumber: string };

/** Enquiry / customisation request. Submitted server-side via /api/enquiries. */
export function ProductEnquiry({ productId, productName, allowsCustomization, customizationNotes, whatsappNumber }: Props) {
  const [form, setForm] = useState({ name: "", phone: "", email: "", message: "", colour: "" });
  const [reference, setReference] = useState<{ path: string; url: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [state, setState] = useState<{ status: "idle" | "sending" | "done" | "error"; message?: string }>({ status: "idle" });
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [key]: event.target.value }));

  const summary = [
    `Hello Kurinji Creations! I'd like to ask about "${productName}".`,
    form.colour && `Preferred colour/charm: ${form.colour}.`,
    form.message && form.message,
  ]
    .filter(Boolean)
    .join(" ");

  async function upload(file?: File) {
    if (!file) return;
    setUploading(true);
    setState({ status: "idle" });
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/customisation-reference", { method: "POST", body });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Upload failed.");
      setReference({ path: data.path, url: data.url });
    } catch (error) {
      setState({ status: "error", message: (error as Error).message });
    } finally {
      setUploading(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setState({ status: "sending" });
    const message = [
      form.colour && `Preferred colour/charm: ${form.colour}`,
      form.message,
      reference && `Reference image: ${reference.path}`,
    ]
      .filter(Boolean)
      .join("\n");
    try {
      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, name: form.name, phone: form.phone, email: form.email, message, quantity: 1 }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "We couldn't send your enquiry.");
      setState({ status: "done", message: `Thank you — we've received your enquiry (reference #${data.reference}). We'll be in touch soon.` });
    } catch (error) {
      setState({ status: "error", message: (error as Error).message });
    }
  }

  return (
    <details className="ui-accordion">
      <summary>{allowsCustomization ? "Personalise or enquire" : "Ask about this piece"}</summary>
      <div style={{ whiteSpace: "normal" }}>
        {allowsCustomization && <p style={{ marginTop: 0 }}>{customizationNotes || "Ask us about available colour and design options."} We&apos;ll confirm what&apos;s possible before you pay.</p>}
        {state.status === "done" ? (
          <p className="ui-alert ui-alert--success" role="status">{state.message}</p>
        ) : (
          <form className="ui-form-grid" onSubmit={submit}>
            <div className="ui-form-grid ui-form-grid--2">
              <label className="ui-field">
                <span>Your name</span>
                <input className="ui-input" required minLength={2} maxLength={100} autoComplete="name" value={form.name} onChange={set("name")} />
              </label>
              <label className="ui-field">
                <span>Mobile number</span>
                <input className="ui-input" required inputMode="tel" autoComplete="tel-national" placeholder="10-digit mobile" maxLength={14} value={form.phone} onChange={set("phone")} />
              </label>
            </div>
            <label className="ui-field">
              <span>Email <span className="ui-hint">(optional)</span></span>
              <input className="ui-input" type="email" autoComplete="email" maxLength={254} value={form.email} onChange={set("email")} />
            </label>
            {allowsCustomization && (
              <label className="ui-field">
                <span>Preferred colour or charm</span>
                <input className="ui-input" maxLength={100} placeholder="e.g. lavender, rose pink" value={form.colour} onChange={set("colour")} />
              </label>
            )}
            <label className="ui-field">
              <span>Your message</span>
              <textarea className="ui-textarea" maxLength={1200} rows={3} value={form.message} onChange={set("message")} placeholder="Questions about size, colour, delivery or a custom idea…" />
            </label>
            {allowsCustomization && (
              <label className="ui-field">
                <span>Reference photo <span className="ui-hint">(optional · JPG, PNG or WebP up to 5 MB)</span></span>
                <input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(e) => void upload(e.target.files?.[0])} />
                {uploading && <span className="ui-hint">Uploading…</span>}
                {reference && <span className="ui-hint" style={{ color: "var(--c-success)" }}>Reference image attached.</span>}
              </label>
            )}
            {state.status === "error" && <p className="ui-field-error" role="alert">{state.message}</p>}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
              <button type="submit" className="ui-btn ui-btn--outline" disabled={state.status === "sending" || uploading}>
                {state.status === "sending" ? "Sending…" : "Send enquiry"}
              </button>
              <a className="ui-link" href={whatsappLink(summary, whatsappNumber)} target="_blank" rel="noopener noreferrer">
                <MessageCircle size={15} /> Or ask on WhatsApp
              </a>
            </div>
          </form>
        )}
      </div>
    </details>
  );
}
