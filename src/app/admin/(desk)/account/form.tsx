"use client";
import { authMessage } from "@/app/(store)/login/form";
import { Field } from "@/components/address-form";
import { useRun } from "@/components/work/kit";
import { createClient } from "@/lib/supabase/client";
const told = (e: unknown) => ({ error: e ? new Error(authMessage(e)) : null });
export function LoginDetails({ name, email }: { name: string; email: string }) {
  const { run, busy } = useRun();
  const rename = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const full_name = String(new FormData(e.currentTarget).get("name")).trim(); void run((async () => told((await createClient().auth.updateUser({ data: { full_name } })).error))(), "Name saved"); };
  const change = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget, d = new FormData(form), next = String(d.get("next"));
    const ok = await run((async () => {
      if (next.length < 10) return { error: new Error("Use at least 10 characters.") }; if (next !== d.get("again")) return { error: new Error("The two new passwords are different.") };
      const auth = createClient().auth; const { error } = await auth.signInWithPassword({ email, password: String(d.get("now")) }); if (error) return { error: new Error("Your current password is not right.") };
      const saved = await auth.updateUser({ password: next }); if (saved.error) return told(saved.error);
      // Anyone still signed in with the old password on another device has to sign in again.
      await auth.signOut({ scope: "others" }); return { error: null };
    })(), "Password changed. Other devices are signed out."); if (ok) form.reset();
  };
  return <div className="grid max-w-[560px] gap-5"><section className="panel"><h2 className="mb-4">Your name</h2><form onSubmit={rename} className="grid gap-4"><Field label="Shown on notes you leave" name="name" defaultValue={name} required minLength={2} maxLength={80} autoComplete="name" /><button className="btn btn-main justify-self-start" disabled={busy}>Save name</button></form></section>
    {email && <section className="panel"><h2 className="mb-4">Change your password</h2><form onSubmit={e => void change(e)} className="grid gap-4"><input type="hidden" autoComplete="username" value={email} readOnly /><Field label="Current password" name="now" type="password" autoComplete="current-password" required /><Field label="New password" name="next" type="password" autoComplete="new-password" required hint="At least 10 characters" /><Field label="New password again" name="again" type="password" autoComplete="new-password" required /><button className="btn btn-main justify-self-start" disabled={busy}>Change password</button></form></section>}</div>;
}
