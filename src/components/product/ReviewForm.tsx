"use client";

import Link from "next/link";
import { useState } from "react";
import { Star } from "lucide-react";
import { useStore } from "@/components/store/StoreProvider";

export function ReviewForm({ productId }: { productId: string }) {
  const { userId, ready } = useStore();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [state, setState] = useState<{ status: "idle" | "sending" | "done" | "error"; message?: string }>({ status: "idle" });

  if (!ready) return null;
  if (!userId) {
    return (
      <p className="ui-small">
        <Link href={`/account?next=${encodeURIComponent(typeof window === "undefined" ? "/" : window.location.pathname)}`}>Sign in</Link> to review a piece you&apos;ve purchased.
      </p>
    );
  }
  if (state.status === "done") return <p className="ui-alert ui-alert--success" role="status">Thank you! Your review will appear once it has been checked.</p>;
  if (!open) return <button type="button" className="ui-btn ui-btn--outline ui-btn--sm" onClick={() => setOpen(true)}>Write a review</button>;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setState({ status: "sending" });
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, rating, title, body }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not submit your review.");
      setState({ status: "done" });
    } catch (error) {
      setState({ status: "error", message: (error as Error).message });
    }
  }

  return (
    <form className="ui-form-grid" onSubmit={submit} style={{ maxWidth: 560 }}>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="ui-small" style={{ marginBottom: 6 }}>Your rating</legend>
        <div className="ui-stars" style={{ gap: 4 }}>
          {[1, 2, 3, 4, 5].map((value) => (
            <button key={value} type="button" className="ui-icon-btn" style={{ width: 36, height: 36, color: "var(--c-gold)" }} aria-label={`${value} star${value > 1 ? "s" : ""}`} aria-pressed={rating === value} onClick={() => setRating(value)}>
              <Star size={20} fill={value <= rating ? "currentColor" : "none"} />
            </button>
          ))}
        </div>
      </fieldset>
      <label className="ui-field">
        <span>Title <span className="ui-hint">(optional)</span></span>
        <input className="ui-input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="ui-field">
        <span>Your review</span>
        <textarea className="ui-textarea" required minLength={10} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      {state.status === "error" && <p className="ui-field-error" role="alert">{state.message}</p>}
      <button type="submit" className="ui-btn" disabled={rating === 0 || state.status === "sending"}>
        {state.status === "sending" ? "Submitting…" : "Submit review"}
      </button>
    </form>
  );
}
