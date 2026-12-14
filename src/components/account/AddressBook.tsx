"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { INDIAN_STATES, formatAddress, validateShippingAddress } from "@/lib/validation";

type Address = { id: string; label: string | null; full_name: string; phone: string; line1: string; line2: string | null; landmark: string | null; city: string; state: string; postal_code: string; is_default: boolean };
type FormState = { label: string; fullName: string; phone: string; line1: string; line2: string; landmark: string; city: string; state: string; postalCode: string };
const EMPTY: FormState = { label: "", fullName: "", phone: "", line1: "", line2: "", landmark: "", city: "", state: "", postalCode: "" };
const COLUMNS = "id,label,full_name,phone,line1,line2,landmark,city,state,postal_code,is_default";

export function AddressBook() {
  const supabase = useMemo(() => createClient(), []);
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("addresses").select(COLUMNS).order("is_default", { ascending: false }).order("created_at", { ascending: false });
    if (error) setMessage({ tone: "error", text: "Your addresses could not be loaded." });
    setAddresses((data as Address[]) ?? []);
  }, [supabase]);
  useEffect(() => {
    void load();
  }, [load]);

  function edit(address: Address | null) {
    setErrors({});
    setMessage(null);
    setEditing(address?.id ?? "new");
    setForm(
      address
        ? { label: address.label ?? "", fullName: address.full_name, phone: address.phone, line1: address.line1, line2: address.line2 ?? "", landmark: address.landmark ?? "", city: address.city, state: address.state, postalCode: address.postal_code }
        : EMPTY,
    );
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const { address, errors: found } = validateShippingAddress({ ...form, country: "IN" });
    if (!address) {
      setErrors(found as Record<string, string>);
      return;
    }
    setBusy(true);
    const { data: auth } = await supabase.auth.getUser();
    const row = {
      label: form.label.trim().slice(0, 40) || null,
      full_name: address.fullName,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2 || null,
      landmark: address.landmark || null,
      city: address.city,
      state: address.state,
      postal_code: address.postalCode,
    };
    const result =
      editing === "new"
        ? await supabase.from("addresses").insert({ ...row, user_id: auth.user?.id, is_default: (addresses?.length ?? 0) === 0 })
        : await supabase.from("addresses").update(row).eq("id", editing!);
    setBusy(false);
    if (result.error) {
      setMessage({ tone: "error", text: "The address could not be saved. Please check the details and try again." });
      return;
    }
    setEditing(null);
    setMessage({ tone: "success", text: "Address saved." });
    void load();
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this address?")) return;
    const { error } = await supabase.from("addresses").delete().eq("id", id);
    setMessage(error ? { tone: "error", text: "The address could not be deleted." } : { tone: "success", text: "Address deleted." });
    void load();
  }

  async function makeDefault(id: string) {
    // Clear the current default first (one default per customer is enforced by a unique index).
    const current = addresses?.find((a) => a.is_default);
    if (current) await supabase.from("addresses").update({ is_default: false }).eq("id", current.id);
    const { error } = await supabase.from("addresses").update({ is_default: true }).eq("id", id);
    if (error) setMessage({ tone: "error", text: "Could not update your default address." });
    void load();
  }

  const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const field = (key: keyof FormState, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="ui-field">
      <span>{label}</span>
      <input className="ui-input" value={form[key]} onChange={set(key)} aria-invalid={Boolean(errors[key])} {...props} />
      {errors[key] && <span className="ui-field-error">{errors[key]}</span>}
    </label>
  );

  return (
    <section className="ui-panel" aria-labelledby="addresses-heading">
      <div className="ui-panel__head">
        <h2 id="addresses-heading">Saved addresses</h2>
        {editing === null && <button type="button" className="ui-btn ui-btn--outline ui-btn--sm" onClick={() => edit(null)}>Add address</button>}
      </div>
      {message && <p className={`ui-alert ui-alert--${message.tone}`} role="status">{message.text}</p>}
      {editing !== null ? (
        <form className="ui-form-grid ui-form-grid--2" onSubmit={save} noValidate>
          {field("label", "Label (optional)", { placeholder: "Home, Work…", maxLength: 40 })}
          {field("fullName", "Full name", { autoComplete: "name", maxLength: 100 })}
          {field("phone", "Mobile number", { inputMode: "tel", maxLength: 14 })}
          {field("postalCode", "PIN code", { inputMode: "numeric", maxLength: 6 })}
          <div className="ui-span-2">{field("line1", "House / flat, building, street", { maxLength: 200 })}</div>
          <div className="ui-span-2">{field("line2", "Area, locality (optional)", { maxLength: 200 })}</div>
          {field("landmark", "Landmark (optional)", { maxLength: 120 })}
          {field("city", "City / town", { maxLength: 80 })}
          <label className="ui-field">
            <span>State</span>
            <select className="ui-input ui-select" value={form.state} onChange={set("state")} aria-invalid={Boolean(errors.state)}>
              <option value="">Select state</option>
              {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            {errors.state && <span className="ui-field-error">{errors.state}</span>}
          </label>
          <div className="ui-span-2" style={{ display: "flex", gap: 12 }}>
            <button type="submit" className="ui-btn" disabled={busy}>{busy ? "Saving…" : "Save address"}</button>
            <button type="button" className="ui-btn ui-btn--outline" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      ) : addresses === null ? (
        <div className="ui-skeleton" style={{ height: 120 }} />
      ) : addresses.length === 0 ? (
        <p className="ui-small" style={{ margin: 0 }}>No saved addresses yet. Addresses you save here will be offered at checkout.</p>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {addresses.map((address) => (
            <article key={address.id} className="ui-radio-card" style={{ gridTemplateColumns: "1fr auto", cursor: "default" }}>
              <div>
                <strong>{address.label || address.full_name}</strong> {address.is_default && <span className="ui-status ui-status--good" style={{ marginLeft: 6 }}>Default</span>}
                <p className="ui-small" style={{ margin: "6px 0 0", whiteSpace: "pre-line" }}>
                  {address.full_name} · {address.phone}
                  {"\n"}
                  {formatAddress({ line1: address.line1, line2: address.line2 ?? "", landmark: address.landmark ?? "", city: address.city, state: address.state, postalCode: address.postal_code })}
                </p>
              </div>
              <div style={{ display: "grid", gap: 4, justifyItems: "end", alignContent: "start" }}>
                <button type="button" className="ui-textbtn" onClick={() => edit(address)}>Edit</button>
                {!address.is_default && <button type="button" className="ui-textbtn" onClick={() => void makeDefault(address.id)}>Make default</button>}
                <button type="button" className="ui-textbtn" onClick={() => void remove(address.id)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
