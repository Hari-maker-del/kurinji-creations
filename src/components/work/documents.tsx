"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { docKinds } from "./doc-kinds";
import { useRun } from "./kit";
/** Uploads to a private bucket. Only the seller and the review team can open the file, through links that expire. */
export async function uploadDocument(sellerId: string, kind: string, file: File) {
  if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.type)) return { error: new Error("Use a PDF, JPG or PNG file.") };
  if (file.size > 8e6) return { error: new Error("Use a file smaller than 8 MB.") };
  const db = createClient(); const path = `sellers/${sellerId}/${kind}-${crypto.randomUUID()}.${file.type === "application/pdf" ? "pdf" : file.type.split("/")[1]}`;
  const up = await db.storage.from("private-documents").upload(path, file, { contentType: file.type }); if (up.error) return { error: up.error };
  return db.from("seller_documents").insert({ seller_id: sellerId, kind, path });
}
export function Documents({ sellerId, have }: { sellerId: string; have: string[] }) {
  const { run, busy } = useRun(); const [kind, setKind] = useState("");
  return <ul className="border-t">{docKinds.map(([k, l]) => <li key={k} className="flex flex-wrap items-center justify-between gap-3 border-b py-2"><span>{l} {have.includes(k) && <span className="tag tag-good ml-1">Sent</span>}</span><label className="btn btn-line btn-sm cursor-pointer focus-within:outline-3 focus-within:outline-violet">{busy && kind === k ? "Sending" : have.includes(k) ? "Replace" : "Upload"}<span className="sr-only"> {l}</span><input type="file" className="sr-only" accept="application/pdf,image/*" disabled={busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { setKind(k); void run(uploadDocument(sellerId, k, f), "Document sent"); } }} /></label></li>)}</ul>;
}
/** Opens a private document through a link that lasts one minute. */
export function OpenDocument({ path, label }: { path: string; label: string }) {
  const { toast } = useRun();
  return <button type="button" className="tap link" onClick={async () => { const tab = window.open("", "_blank"); const { data, error } = await createClient().storage.from("private-documents").createSignedUrl(path, 60); if (error || !data) { tab?.close(); toast("The document could not be opened.", { bad: true }); } else if (tab) { tab.opener = null; tab.location.href = data.signedUrl; } }}>{label}</button>;
}
