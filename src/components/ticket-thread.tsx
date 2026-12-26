"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { dayTime } from "@/lib/format";
import { errorText } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
type Message = { id: string; from_staff: boolean; body: string; created_at: string };
/** Shared by the customer's request page and the support desk. */
export function TicketThread({ id, messages, resolved, staff }: { id: string; messages: Message[]; resolved: boolean; staff: boolean }) {
  const router = useRouter(); const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const [text, setText] = useState("");
  const send = async (resolve: boolean) => { if (!resolve && !text.trim()) { setError("Write a message first."); return; } setBusy(true); const { error } = await createClient().rpc("reply_ticket", { p_ticket: id, p_body: text.trim(), p_resolve: resolve }); setBusy(false); if (error) setError(errorText(error)); else { setText(""); setError(""); router.refresh(); } };
  return <><ol className="mt-5 grid gap-3">{messages.map(m => { const own = m.from_staff === staff; return <li key={m.id} className={`max-w-[88%] rounded-xl px-4 py-3 ${own ? "justify-self-end bg-petal" : "justify-self-start bg-mist"}`}><p className="text-[.9rem] text-slate">{m.from_staff ? "Kurinji Creations" : staff ? "Customer" : "You"}, {dayTime(m.created_at)}</p><p className="whitespace-pre-wrap">{m.body}</p></li>; })}</ol>
    <form className="mt-5 grid gap-3" onSubmit={e => { e.preventDefault(); void send(false); }}>{resolved && <p className="note note-good">This request is resolved. Reply to open it again.</p>}<label className="field"><span>Reply</span><textarea className="input" maxLength={4000} value={text} onChange={e => setText(e.target.value)} /></label>{error && <p role="alert" className="note note-bad">{error}</p>}<div className="flex flex-wrap gap-3"><button className="btn btn-main" disabled={busy}>Send reply</button>{!resolved && <button type="button" className="btn btn-line" disabled={busy} onClick={() => void send(true)}>{text.trim() ? "Send and mark as resolved" : "Mark as resolved"}</button>}</div></form></>;
}
