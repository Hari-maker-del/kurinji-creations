"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Field } from "@/components/address-form";
export function TrackForm() {
  const router = useRouter();
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  return <form className="grid gap-4" onSubmit={async e => { e.preventDefault(); setBusy(true); setError(""); const d = new FormData(e.currentTarget);
    try { const res = await fetch("/api/track", { method: "POST", body: JSON.stringify({ number: String(d.get("number")).replace(/\D/g, ""), phone: d.get("phone") }) }); const data = await res.json(); if (!res.ok) throw new Error(data.error); router.push(data.href); }
    catch (err) { setError(err instanceof Error ? err.message : "Please try again."); setBusy(false); } }}>
    <Field label="Order number" name="number" inputMode="numeric" required /><Field label="Mobile number" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" required />
    {error && <p role="alert" className="note note-bad">{error}</p>}<button className="btn btn-main" disabled={busy}>{busy ? "Looking" : "Find my order"}</button></form>;
}
