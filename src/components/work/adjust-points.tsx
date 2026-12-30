"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Sheet } from "../sheet";
import { useRun } from "./kit";
export function AdjustPoints({ id, balance }: { id: string; balance: number }) {
  const { run, busy } = useRun(); const [open, setOpen] = useState(false);
  return <><button type="button" className="btn btn-line btn-sm" onClick={() => setOpen(true)}>Change points</button><Sheet open={open} onClose={() => setOpen(false)} title="Change points" foot={<button form="points" className="btn btn-main" disabled={busy}>Save points</button>}>
    <form id="points" className="grid gap-4" onSubmit={async e => { e.preventDefault(); const d = new FormData(e.currentTarget); const n = Math.round(Number(d.get("points"))) * (d.get("way") === "take" ? -1 : 1); if (await run(createClient().rpc("adjust_store_loyalty_points", { p_account_id: id, p_points: n, p_reason: d.get("reason") }), "Points changed")) setOpen(false); }}>
      <p>They have {balance.toLocaleString("en-IN")} points now.</p><label className="field"><span>Add or take away</span><select name="way" className="input"><option value="add">Add points</option><option value="take">Take points away</option></select></label><label className="field"><span>How many</span><input name="points" type="number" min={1} max={100000} required className="input" /></label><label className="field"><span>Reason, shown to the customer</span><input name="reason" required minLength={3} maxLength={200} className="input" /></label></form></Sheet></>;
}
