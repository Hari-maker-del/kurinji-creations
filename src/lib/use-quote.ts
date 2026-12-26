"use client";
import { useEffect, useRef, useState } from "react";
import type { BagItem, Quote } from "./types";

export type QuoteOptions = { coupon?: string; pincode?: string; delivery?: "standard" | "express"; gift_wrap?: boolean; payment_method?: "razorpay" | "cod" };

/** Prices a bag on the server whenever it changes. Keeps the last answer on screen while the next one loads. */
export function useQuote(items: BagItem[] | null, options: QuoteOptions) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [again, setAgain] = useState(0);
  const latest = useRef(0);
  const body = items && JSON.stringify({ items: items.map(({ product_id, variant_id, quantity }) => ({ product_id, variant_id, quantity })), ...options });
  useEffect(() => {
    if (!body) return;
    const turn = ++latest.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/bag/price", { method: "POST", body });
        const data = await res.json();
        if (turn !== latest.current) return;
        if (!res.ok) throw new Error(data.error);
        setQuote(data); setError("");
      } catch (e) { if (turn === latest.current) setError(e instanceof Error && e.message && !e.message.includes("fetch") ? e.message : "Prices could not be loaded. Check your connection."); }
      if (turn === latest.current) setLoading(false);
    }, quote ? 220 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `quote` only decides the delay
  }, [body, again]);
  return { quote, error, loading, reload: () => setAgain(n => n + 1) };
}
