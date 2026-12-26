"use client";

import { useEffect, useState } from "react";
import { Field } from "@/components/address-form";
import { createClient } from "@/lib/supabase/client";

export type Mode = "code" | "password" | "signup" | "forgot" | "reset";
type Who = { phone: string } | { email: string };
export const toPhone = (v: string) => { const d = v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""); return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null; };
const toEmail = (v: string) => (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim()) ? v.trim().toLowerCase() : null);

/** Auth messages rewritten so they say what to do next and never reveal whether an account exists. */
export function authMessage(e: unknown) {
  const { code = "", message = "", status } = (e ?? {}) as { code?: string; message?: string; status?: number };
  if (code === "invalid_credentials") return "That mobile, email or password is not right. Try again, or sign in with a code.";
  if (code === "otp_expired" || /expired|invalid.*(otp|token)|token.*invalid/i.test(message)) return "That code is wrong or has expired. Ask for a new one.";
  if (code === "weak_password" || /password should/i.test(message)) return "Use a stronger password: at least 8 characters, with letters and numbers.";
  if (code === "same_password") return "Choose a password you have not used here before.";
  if (status === 429 || /rate limit|seconds/i.test(message)) return "Too many tries. Wait a minute and try again.";
  if (/provider|not enabled|unsupported/i.test(message)) return "This way of signing in is not switched on yet. Try another one below.";
  if (code === "phone_exists" || code === "email_exists") return "That is already used by another account. Sign in with it instead.";
  return message.includes("fetch") ? "You seem to be offline. Check your connection." : "That did not work. Please try again.";
}

export function LoginForm({ next, start, failed }: { next: string; start: Mode; failed: boolean }) {
  const [mode, setMode] = useState<Mode>(start);
  const [sentTo, setSentTo] = useState<Who | null>(null);
  const [error, setError] = useState(failed ? "Google sign-in was not completed. Try again, or use your mobile number." : "");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [who, setWho] = useState("");
  const [needsEmail, setNeedsEmail] = useState(false);
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(w => w - 1), 1000); return () => clearTimeout(t); }, [wait]);

  const go = (m: Mode) => { setMode(m); setSentTo(null); setError(""); };
  const finish = async () => { await createClient().rpc("claim_my_orders"); location.assign(next); };
  const run = async (work: () => Promise<void>) => { setBusy(true); setError(""); try { await work(); } catch (e) { setError(e instanceof Error && e.name === "Say" ? e.message : authMessage(e)); setBusy(false); } };
  const say = (m: string) => { const e = new Error(m); e.name = "Say"; return e; };
  const read = (v: string): Who => { const phone = toPhone(v), email = toEmail(v); if (phone) return { phone }; if (email) return { email }; throw say("Enter a 10-digit mobile number or an email address."); };
  const send = async (to: Who, name?: string) => {
    const options = { shouldCreateUser: mode !== "forgot", ...(name ? { data: { full_name: name } } : {}) };
    const { error: e } = await createClient().auth.signInWithOtp({ ...to, options });
    // For a forgotten password an unknown account looks the same as a known one.
    if (e && !(mode === "forgot" && e.code === "otp_disabled")) throw e;
    setSentTo(to); setWait(30); setBusy(false);
  };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget); const v = (k: string) => String(d.get(k) ?? "").trim(); const auth = createClient().auth;
    void run(async () => {
      if (mode === "reset") {
        if (v("password").length < 8) throw say("Use at least 8 characters.");
        const { error } = await auth.updateUser({ password: String(d.get("password")) }); if (error) throw error; return finish();
      }
      if (sentTo) {
        const { error } = await auth.verifyOtp({ ...("phone" in sentTo ? { phone: sentTo.phone, type: "sms" as const } : { email: sentTo.email, type: "email" as const }), token: v("code").replace(/\D/g, "") });
        if (error) throw error;
        if (mode === "forgot") { setSentTo(null); setMode("reset"); setBusy(false); return; }
        return finish();
      }
      const to = read(who);
      if (mode === "password") { const { error } = await auth.signInWithPassword({ ...to, password: String(d.get("password")) }); if (error) throw error; return finish(); }
      if (mode === "signup") {
        if (v("name").length < 2) throw say("Enter your name.");
        if ("email" in to) {
          if (v("password").length < 8) throw say("Use a password with at least 8 characters.");
          const { data, error } = await auth.signUp({ email: to.email, password: String(d.get("password")), options: { data: { full_name: v("name") }, emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
          if (error) throw error;
          if (data.session) return finish();
          setNeedsEmail(true); setBusy(false); return;
        }
      }
      await send(to, mode === "signup" ? v("name") : undefined);
    });
  };
  const google = () => void run(async () => { const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } }); if (error) throw error; });
  const emailSignup = mode === "signup" && who.includes("@");

  if (needsEmail) return <><h1>Check your email</h1><p className="mt-3">We sent a link to {who}. Open it to finish creating your account.</p><button type="button" className="tap link mt-3" onClick={() => setNeedsEmail(false)}>Use a different email</button></>;
  return <>
    <h1>{{ code: "Sign in", password: "Sign in", signup: "Create your account", forgot: "Reset your password", reset: "Choose a new password" }[mode]}</h1>
    <p className="mt-1 text-slate">{sentTo ? `Enter the code we sent to ${"phone" in sentTo ? sentTo.phone.replace("+91", "+91 ") : sentTo.email}.` : { code: "We send you a one-time code. No password needed.", password: "Use the password you set for your account.", signup: "Save your bag and wishlist, follow orders and earn points.", forgot: "We send a code to check it is you.", reset: "Use at least 8 characters." }[mode]}</p>
    <form onSubmit={submit} className="mt-6 grid gap-4" noValidate key={`${mode}${Boolean(sentTo)}`}>
      {sentTo ? <Field label="One-time code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} autoFocus style={{ letterSpacing: ".3em", fontSize: "1.35rem" }} />
        : mode === "reset" ? <Field label="New password" name="password" type="password" autoComplete="new-password" />
        : <>{mode === "signup" && <Field label="Your name" name="name" autoComplete="name" maxLength={80} />}
          <Field label="Mobile number or email" name="who" value={who} onChange={e => setWho(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} />
          {(mode === "password" || emailSignup) && <Field label="Password" name="password" type="password" autoComplete={mode === "password" ? "current-password" : "new-password"} hint={emailSignup ? "At least 8 characters" : undefined} />}</>}
      {error && <p role="alert" className="note note-bad">{error}</p>}
      <button className="btn btn-main" disabled={busy}>{busy ? "One moment" : sentTo ? "Continue" : { code: "Send code", password: "Sign in", signup: emailSignup ? "Create account" : "Send code", forgot: "Send code", reset: "Save password" }[mode]}</button>
    </form>
    {sentTo && <div className="mt-2 flex flex-wrap gap-x-6"><button type="button" className="tap link disabled:text-slate disabled:no-underline" disabled={wait > 0 || busy} onClick={() => void run(() => send(sentTo))}>{wait ? `Send again in ${wait}s` : "Send again"}</button><button type="button" className="tap link" onClick={() => { setSentTo(null); setError(""); }}>Change number or email</button></div>}
    {!sentTo && mode !== "reset" && <>
      <div className="mt-2 flex flex-wrap gap-x-6">
        {mode === "code" && <button type="button" className="tap link" onClick={() => go("password")}>Use a password</button>}
        {mode === "password" && <><button type="button" className="tap link" onClick={() => go("code")}>Use a one-time code</button><button type="button" className="tap link" onClick={() => go("forgot")}>I forgot my password</button></>}
        {mode === "forgot" && <button type="button" className="tap link" onClick={() => go("password")}>Back to sign in</button>}
      </div>
      {mode !== "forgot" && <><div className="my-5 flex items-center gap-4 text-slate"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
        <button type="button" className="btn btn-line w-full" disabled={busy} onClick={google}><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden><path fill="#4285F4" d="M45 24.5c0-1.6-.1-3.1-.4-4.5H24v8.6h11.8a10 10 0 0 1-4.4 6.6v5.5h7.1C42.7 36.900 45 31.200 45 24.500Z" /><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.500-5.300l-7.100-5.500c-2 1.300-4.500 2.100-7.400 2.100-5.700 0-10.600-3.900-12.300-9H4.300v5.700A22 22 0 0 0 24 46Z" /><path fill="#FBBC05" d="M11.700 28.300a13.200 13.200 0 0 1 0-8.500v-5.700H4.300a22 22 0 0 0 0 19.900l7.400-5.700Z" /><path fill="#EA4335" d="M24 10.700c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300A22 22 0 0 0 4.300 14.100l7.400 5.700c1.700-5.200 6.600-9.100 12.300-9.100Z" /></svg>Continue with Google</button></>}
      <p className="mt-6">{mode === "signup" ? "Already have an account?" : "New here?"} <button type="button" className="tap link" onClick={() => go(mode === "signup" ? "code" : "signup")}>{mode === "signup" ? "Sign in" : "Create an account"}</button></p>
    </>}
  </>;
}
