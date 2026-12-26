"use client";
import { createClient } from "@/lib/supabase/client";
import { Act, useRun } from "./kit";
import { roles } from "./roles";
export function StaffForm() { const { run, busy } = useRun(); return <form className="grid max-w-[640px] gap-4 sm:grid-cols-[1.4fr_1fr_auto] sm:items-end" onSubmit={async e => { e.preventDefault(); const form = e.currentTarget; const d = new FormData(form); if (await run(createClient().rpc("set_staff_role", { p_email: String(d.get("email")).trim(), p_role: d.get("role") }), "Role saved")) form.reset(); }}><label className="field"><span>Email of their store account</span><input className="input" type="email" name="email" required /></label><label className="field"><span>Role</span><select className="input" name="role">{roles.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label><button className="btn btn-main" disabled={busy}>Give role</button></form>; }
export const RemoveStaff = ({ email }: { email: string }) => <Act label="Remove" rpc="set_staff_role" args={{ p_email: email, p_role: null }} done="Role removed" confirm={`Remove the staff role from ${email}?`} />;
