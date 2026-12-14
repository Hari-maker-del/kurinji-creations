"use client";

import { useEffect, useState } from "react";
import type { CartLine } from "@/components/store/StoreProvider";

export type QuoteLine = {
  productId: string;
  variantId: string | null;
  slug: string;
  name: string;
  variantName: string | null;
  sku: string | null;
  imageUrl: string | null;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  available: number;
};
export type Quote = {
  lines: QuoteLine[];
  issues: { productId: string; variantId: string | null; message: string }[];
  subtotalPaise: number;
  couponCode: string | null;
  couponError: string | null;
  discountPaise: number;
  shippingPaise: number;
  serviceable: boolean;
  amountToFreeShippingPaise: number | null;
  shippingEstimate: string | null;
  totalPaise: number;
};

export const COUPON_KEY = "kurinji_coupon_v1";

/** Server-calculated prices, stock, coupon and shipping for the current bag. */
export function useQuote(cart: CartLine[], options: { couponCode?: string | null; postalCode?: string | null; enabled?: boolean }) {
  const { couponCode = null, postalCode = null, enabled = true } = options;
  const body = JSON.stringify({ items: cart, couponCode, postalCode });
  const [state, setState] = useState<{ quote: Quote | null; error: string | null; loading: boolean }>({ quote: null, error: null, loading: true });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    if (cart.length === 0) {
      setState({ quote: null, error: null, loading: false });
      return;
    }
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true }));
    const timer = window.setTimeout(() => {
      fetch("/api/checkout/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: controller.signal })
        .then(async (response) => {
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.error || "We couldn't check your bag right now.");
          setState({ quote: data as Quote, error: null, loading: false });
        })
        .catch((error: Error) => {
          if (error.name !== "AbortError") setState({ quote: null, error: error.message, loading: false });
        });
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
    // body captures cart, coupon and postal code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body, enabled, nonce]);

  return { ...state, refresh: () => setNonce((n) => n + 1) };
}
