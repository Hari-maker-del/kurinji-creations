"use client";
import { useState } from "react";
import { authMessage } from "@/app/(store)/login/form";
import { Field } from "@/components/address-form";
import { createClient } from "@/lib/supabase/client";
/** Sign-in for store staff: email and password only, and no way to create an account from here. */
export function AdminLogin({ next, reset, failed, other }: { next: string; reset: boolean; failed: boolean; other: string }) {
  const [mode, setMode] = useState<"in" | "forgot" | "sent" | "reset">(reset ? "reset" : "in");
  const [error, setError] = useState(failed ? "That link has expired or was opened in a different browser. Ask for a new one." : ""); const [busy, setBusy] = useState(false); const [email, setEmail] = useState("");
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const password = String(new FormData(e.currentTarget).get("password") ?? ""); const db = createClient(); setBusy(true); setError("");
    const fail = (m: string) => { setError(m); setBusy(false); };
    try {
      if (mode === "in") {
        const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
        if (error) return fail(error.code === "invalid_credentials" ? "That email or password is not right." : authMessage(error));
        const { data, error: denied } = await db.rpc("my_permissions");
        if (denied || !(data as string[] | null)?.length) { await db.auth.signOut({ scope: "local" }); return fail(denied ? "Your access could not be checked. Please try again." : "This account has no admin access. Ask the store owner to give it a role."); }
        return location.assign(next);
      }
      if (mode === "forgot") {
        const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent("/admin/login?mode=reset")}` });
        if (error) return fail(authMessage(error)); setBusy(false); return setMode("sent");
      }
      if (password.length < 10) return fail("Use at least 10 characters.");
      const { error } = await db.auth.updateUser({ password }); if (error) return fail(authMessage(error)); location.assign("/admin");
    } catch (e) { fail(authMessage(e)); }
  };
  const go = (m: typeof mode) => { setMode(m); setError(""); };
  if (mode === "sent") return <><h1>Check your email</h1><p className="mt-2">If {email.trim()} has an account, a link is on its way. Open it in this browser to choose a new password.</p><button type="button" className="tap link mt-3" onClick={() => go("in")}>Back to sign in</button></>;
  return <><h1>{{ in: "Admin sign-in", forgot: "Reset your password", reset: "Choose a new password" }[mode]}</h1>
    <p className="mt-1 text-slate">{{ in: "For the store owner and staff.", forgot: "We email you a link.", reset: "Use at least 10 characters that you use nowhere else." }[mode]}</p>
    {other && mode === "in" && <p className="note mt-4 break-words">You are signed in to the shop as {other}. Signing in here replaces that on this device.</p>}
    <form onSubmit={submit} className="mt-5 grid gap-4" key={mode}>
      {mode !== "reset" && <Field label="Email" name="email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />}
      {mode !== "forgot" && <Field label={mode === "reset" ? "New password" : "Password"} name="password" type="password" required autoComplete={mode === "reset" ? "new-password" : "current-password"} />}
      {error && <p role="alert" className="note note-bad">{error}</p>}
      <button className="btn btn-main" disabled={busy}>{busy ? "One moment" : { in: "Sign in", forgot: "Send link", reset: "Save password" }[mode]}</button></form>
    {mode !== "reset" && <button type="button" className="tap link mt-2" onClick={() => go(mode === "in" ? "forgot" : "in")}>{mode === "in" ? "I forgot my password" : "Back to sign in"}</button>}</>;
}
