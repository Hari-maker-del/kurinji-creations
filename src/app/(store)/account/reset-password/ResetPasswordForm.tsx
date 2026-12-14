"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function ResetPasswordForm() {
  const supabase = useMemo(() => createClient(), []);
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [state, setState] = useState<{ status: "idle" | "busy" | "done" | "error"; message?: string }>({ status: "idle" });

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setHasSession(Boolean(data.user)));
  }, [supabase]);

  if (hasSession === null) return <div className="ui-skeleton" style={{ height: 160 }} />;
  if (!hasSession) {
    return (
      <p className="ui-alert ui-alert--error">
        This reset link has expired or was already used. <Link href="/account">Request a new one</Link>.
      </p>
    );
  }
  if (state.status === "done") {
    return (
      <p className="ui-alert ui-alert--success">
        Your password has been updated. <Link href="/account">Go to your account</Link>.
      </p>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 8) return setState({ status: "error", message: "Passwords must be at least 8 characters." });
    if (password !== confirm) return setState({ status: "error", message: "The passwords don't match." });
    setState({ status: "busy" });
    const { error } = await supabase.auth.updateUser({ password });
    setState(error ? { status: "error", message: error.message } : { status: "done" });
  }

  return (
    <form className="ui-form-grid" onSubmit={submit}>
      <label className="ui-field">
        <span>New password</span>
        <input className="ui-input" type="password" autoComplete="new-password" minLength={8} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <label className="ui-field">
        <span>Confirm password</span>
        <input className="ui-input" type="password" autoComplete="new-password" minLength={8} maxLength={72} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </label>
      {state.status === "error" && <p className="ui-field-error" role="alert">{state.message}</p>}
      <button type="submit" className="ui-btn" disabled={state.status === "busy"}>Update password</button>
    </form>
  );
}
