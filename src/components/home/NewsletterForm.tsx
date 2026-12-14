"use client";

import { useState } from "react";

export function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<{ status: "idle" | "sending" | "done" | "error"; message?: string }>({ status: "idle" });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!consent) {
      setState({ status: "error", message: "Please tick the box to confirm you'd like our emails." });
      return;
    }
    setState({ status: "sending" });
    try {
      const response = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, consent }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "We couldn't subscribe you right now.");
      setState({ status: "done" });
    } catch (error) {
      setState({ status: "error", message: (error as Error).message });
    }
  }

  if (state.status === "done") {
    return <p className="ui-alert ui-alert--success" role="status">Thank you — you&apos;re on the list. You can unsubscribe at any time.</p>;
  }
  return (
    <form onSubmit={submit} noValidate>
      <div className="ui-newsletter__row">
        <label htmlFor="newsletter-email" className="ui-sr">Email address</label>
        <input id="newsletter-email" className="ui-input" type="email" required autoComplete="email" placeholder="Your email address" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} />
        <button type="submit" className="ui-btn ui-btn--gold" disabled={state.status === "sending"}>
          {state.status === "sending" ? "Joining…" : "Subscribe"}
        </button>
      </div>
      <label className="ui-check">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>I&apos;d like to receive new arrivals and offers by email.</span>
      </label>
      {state.status === "error" && <p className="ui-field-error" role="alert">{state.message}</p>}
    </form>
  );
}
