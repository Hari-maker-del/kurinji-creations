"use client";

import { useEffect } from "react";
import { useStore } from "@/components/store/StoreProvider";

/** Belt-and-braces: empties the bag once the server has confirmed payment. */
export function ClearBagOnSuccess() {
  const { ready, clearCart } = useStore();
  useEffect(() => {
    if (ready) clearCart();
  }, [ready, clearCart]);
  return null;
}
