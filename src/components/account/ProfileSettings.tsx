"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { AccountProfile } from "./AccountDashboard";

export function ProfileSettings({ profile, onSaved }: { profile: AccountProfile; onSaved: () => void }) {
  const supabase = useMemo(() => createClient(), []);
  const [name, setName] = useState(profile.name);
  const [marketing, setMarketing] = useState(profile.marketingOptIn);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return setMessage({ tone: "error", text: "Enter your name." });
    setBusy(true);
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from("profiles").update({ full_name: name.trim().slice(0, 120), marketing_opt_in: marketing }).eq("id", auth.user?.id ?? "");
    setBusy(false);
    setMessage(error ? { tone: "error", text: "Your profile could not be saved." } : { tone: "success", text: "Profile updated." });
    if (!error) onSaved();
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 8) return setMessage({ tone: "error", text: "Passwords must be at least 8 characters." });
    if (password !== confirm) return setMessage({ tone: "error", text: "The passwords don't match." });
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    setPassword("");
    setConfirm("");
    setMessage(error ? { tone: "error", text: error.message } : { tone: "success", text: "Password updated." });
  }

  return (
    <div style={{ display: "grid", gap: 22 }}>
      {message && <p className={`ui-alert ui-alert--${message.tone}`} role="status">{message.text}</p>}
      <form className="ui-panel" onSubmit={saveProfile}>
        <h2>Profile</h2>
        <label className="ui-field">
          <span>Name</span>
          <input className="ui-input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <dl className="ui-specs" style={{ margin: 0 }}>
          {profile.email && <div><dt>Email</dt><dd>{profile.email} {profile.emailVerified ? "· verified" : "· not verified"}</dd></div>}
          {profile.phone && <div><dt>Mobile</dt><dd>+{profile.phone.replace(/^\+/, "")} · verified</dd></div>}
        </dl>
        <label className="ui-check">
          <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
          <span>Email me about new arrivals and offers.</span>
        </label>
        <button type="submit" className="ui-btn" disabled={busy} style={{ justifySelf: "start" }}>Save profile</button>
      </form>
      {profile.email && (
        <form className="ui-panel" onSubmit={changePassword}>
          <h2>{profile.providers.includes("email") ? "Change password" : "Set a password"}</h2>
          <div className="ui-form-grid ui-form-grid--2">
            <label className="ui-field">
              <span>New password</span>
              <input className="ui-input" type="password" autoComplete="new-password" minLength={8} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <label className="ui-field">
              <span>Confirm password</span>
              <input className="ui-input" type="password" autoComplete="new-password" minLength={8} maxLength={72} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </label>
          </div>
          <button type="submit" className="ui-btn ui-btn--outline" disabled={busy} style={{ justifySelf: "start" }}>Update password</button>
        </form>
      )}
    </div>
  );
}
