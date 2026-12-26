"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { errorText } from "@/lib/errors";
import { useStore } from "../store-provider";

export function Questions({ productId, answered }: { productId: string; answered: { id: string; question: string; answer: string | null }[] }) {
  const { user, toast } = useStore();
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { router.push(`/login?next=${encodeURIComponent(`${location.pathname}#questions`)}`); return; }
    setBusy(true);
    const { error } = await createClient().from("product_questions").insert({ product_id: productId, user_id: user.id, question: text.trim() });
    setBusy(false);
    if (error) toast(errorText(error), { bad: true }); else { setText(""); setOpen(false); toast("Question sent. We will notify you when it is answered."); }
  };
  return (
    <section id="questions" className="grid gap-6 border-t pt-8 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-14">
      <div><h2>Questions and answers</h2>
        {!open ? <button type="button" className="btn btn-line mt-4" onClick={() => setOpen(true)}>Ask a question</button> : <form onSubmit={ask} className="mt-3 grid gap-3"><label className="field"><span>Ask the seller</span><textarea autoFocus className="input" required minLength={5} maxLength={500} value={text} onChange={e => setText(e.target.value)} /></label><button className="btn btn-line justify-self-start" disabled={busy}>{user ? "Send question" : "Sign in to ask"}</button></form>}</div>
      <div>{answered.length ? <dl>{answered.map(q => <div key={q.id} className="border-b py-4 first:pt-0"><dt className="font-semibold">{q.question}</dt><dd className="mt-1 max-w-[70ch]">{q.answer}</dd></div>)}</dl> : <p className="text-slate">Nobody has asked about this product yet.</p>}</div>
    </section>
  );
}
