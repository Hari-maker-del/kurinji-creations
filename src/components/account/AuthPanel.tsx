"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isValidEmail, normalizeIndianMobile } from "@/lib/validation";

type Mode = "signin" | "signup" | "phone" | "forgot";

function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/account";
}

export function AuthPanel({ next, initialError }: { next: string | null; initialError?: string | null }) {
  const supabase = useMemo(() => {
    try {
      return createClient();
    } catch {
      return null;
    }
  }, []);
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [notice, setNotice] = useState<string | null>(null);
  const redirect = safeNext(next);
  const callback = (path: string) => `${window.location.origin}/auth/callback?next=${encodeURIComponent(path)}`;

  if (!supabase) return <p className="ui-alert ui-alert--error">Accounts are temporarily unavailable. Please try again later.</p>;

  function switchMode(value: Mode) {
    setMode(value);
    setError(null);
    setNotice(null);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setError((err as Error).message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const done = () => window.location.assign(redirect);

  const submitEmail = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => {
      if (!isValidEmail(email.trim())) throw new Error("Enter a valid email address.");
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: callback("/account/reset-password") });
        if (error) throw error;
        setNotice("If an account exists for this email, you'll receive a link to reset your password.");
        return;
      }
      if (password.length < 8) throw new Error("Passwords must be at least 8 characters.");
      if (mode === "signup") {
        if (name.trim().length < 2) throw new Error("Enter your name.");
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim() }, emailRedirectTo: callback(redirect) },
        });
        if (error) throw error;
        if (data.session) return done();
        setNotice("Almost there — we've sent a verification link to your email. Open it to activate your account.");
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(error.message === "Email not confirmed" ? "Please verify your email first — check your inbox for the link." : "Incorrect email or password.");
      done();
    });
  };

  const submitPhone = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const digits = normalizeIndianMobile(phone);
      if (!digits) throw new Error("Enter a valid 10-digit Indian mobile number.");
      if (!otpSent) {
        const { error } = await supabase.auth.signInWithOtp({ phone: `+91${digits}`, options: { shouldCreateUser: true } });
        if (error) throw error;
        setOtpSent(true);
        setNotice("We've sent a 6-digit code to your mobile.");
        return;
      }
      const { error } = await supabase.auth.verifyOtp({ phone: `+91${digits}`, token: otp.trim(), type: "sms" });
      if (error) throw new Error("That code is incorrect or has expired.");
      done();
    });
  };

  const google = () =>
    void run(async () => {
      const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback(redirect) } });
      if (error) throw error;
    });

  return (
    <div className="ui-auth">
      <div className="ui-tabs" role="tablist" aria-label="Sign in options">
        {(
          [
            ["signin", "Sign in"],
            ["signup", "Create account"],
            ["phone", "Mobile OTP"],
          ] as const
        ).map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={mode === value || (value === "signin" && mode === "forgot")} onClick={() => switchMode(value)}>
            {label}
          </button>
        ))}
      </div>

      {mode === "phone" ? (
        <form className="ui-form-grid" onSubmit={submitPhone} style={{ paddingTop: 22 }}>
          <label className="ui-field">
            <span>Mobile number</span>
            <input className="ui-input" inputMode="tel" autoComplete="tel-national" maxLength={14} value={phone} onChange={(e) => setPhone(e.target.value)} disabled={otpSent} />
          </label>
          {otpSent && (
            <label className="ui-field">
              <span>Verification code</span>
              <input className="ui-input" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={otp} onChange={(e) => setOtp(e.target.value)} />
            </label>
          )}
          <button className="ui-btn" type="submit" disabled={busy}>{busy ? "Please wait…" : otpSent ? "Verify & sign in" : "Send code"}</button>
          {otpSent && <button type="button" className="ui-textbtn" onClick={() => { setOtpSent(false); setOtp(""); }}>Use a different number</button>}
          <p className="ui-small" style={{ margin: 0 }}>Signing in with your mobile also links your loyalty rewards.</p>
        </form>
      ) : (
        <form className="ui-form-grid" onSubmit={submitEmail} style={{ paddingTop: 22 }}>
          {mode === "signup" && (
            <label className="ui-field">
              <span>Your name</span>
              <input className="ui-input" autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          <label className="ui-field">
            <span>Email address</span>
            <input className="ui-input" type="email" autoComplete="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {mode !== "forgot" && (
            <label className="ui-field">
              <span>Password {mode === "signup" && <span className="ui-hint">(at least 8 characters)</span>}</span>
              <input className="ui-input" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
          )}
          <button className="ui-btn" type="submit" disabled={busy}>
            {busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "forgot" ? "Send reset link" : "Sign in"}
          </button>
          {mode === "signin" && <button type="button" className="ui-textbtn" style={{ justifySelf: "start" }} onClick={() => switchMode("forgot")}>Forgot your password?</button>}
          {mode === "forgot" && <button type="button" className="ui-textbtn" style={{ justifySelf: "start" }} onClick={() => switchMode("signin")}>Back to sign in</button>}
        </form>
      )}

      <div className="ui-divider"><span>or</span></div>
      <button type="button" className="ui-btn ui-btn--outline ui-btn--block" onClick={google} disabled={busy}>Continue with Google</button>
      {error && <p className="ui-alert ui-alert--error" role="alert" style={{ marginTop: 16 }}>{error}</p>}
      {notice && <p className="ui-alert ui-alert--success" role="status" style={{ marginTop: 16 }}>{notice}</p>}
    </div>
  );
}
