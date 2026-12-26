"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Field } from "@/components/address-form";
import { errorText } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
export function NewTicket({ order, number }: { order?: string; number?: string }) {
  const router = useRouter(); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  return <form className="mt-6 grid max-w-[620px] gap-4" onSubmit={async e => { e.preventDefault(); const d = new FormData(e.currentTarget); const v = (k: string) => String(d.get(k)).trim(); if (v("subject").length < 3 || v("body").length < 3) { setError("Add a subject and tell us what happened."); return; } setBusy(true); const { data, error } = await createClient().rpc("open_ticket", { p_topic: v("topic"), p_subject: v("subject"), p_body: v("body"), p_order: order ?? null }); if (error) { setError(errorText(error)); setBusy(false); } else router.push(`/account/support/${data}`); }}>
    <h2>{order ? `Get help with order #${number}` : "Send us a message"}</h2>
    <label className="field"><span>What is it about?</span><select name="topic" className="input" defaultValue={order ? "order" : "other"}>{[["order", "An order"], ["delivery", "Delivery"], ["return", "A return or exchange"], ["refund", "A refund"], ["payment", "Payment"], ["product", "A product"], ["account", "My account"], ["seller", "A seller, or selling"], ["other", "Something else"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
    <Field label="Subject" name="subject" maxLength={150} /><label className="field"><span>What happened?</span><textarea name="body" className="input" maxLength={4000} /></label>
    {error && <p role="alert" className="note note-bad">{error}</p>}<button className="btn btn-main justify-self-start" disabled={busy}>Send message</button></form>;
}
