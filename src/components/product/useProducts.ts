"use client";

import { useEffect, useState } from "react";
import type { CatalogProduct } from "@/lib/catalog";

/** Loads live product data for a list of ids (bag, wishlist, recently viewed). */
export function useProducts(ids: string[], enabled = true) {
  const key = [...new Set(ids)].sort().join(",");
  const [state, setState] = useState<{ key: string; products: CatalogProduct[]; error: string | null; loading: boolean }>({ key: "", products: [], error: null, loading: true });
  useEffect(() => {
    if (!enabled) return;
    if (!key) {
      setState({ key, products: [], error: null, loading: false });
      return;
    }
    const controller = new AbortController();
    setState((current) => ({ ...current, loading: true, error: null }));
    fetch(`/api/products?ids=${key}`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load products.");
        setState({ key, products: data.products as CatalogProduct[], error: null, loading: false });
      })
      .catch((error: Error) => {
        if (error.name !== "AbortError") setState({ key, products: [], error: error.message, loading: false });
      });
    return () => controller.abort();
  }, [key, enabled]);
  const byId = new Map(state.products.map((product) => [product.id, product]));
  return { ...state, byId };
}
