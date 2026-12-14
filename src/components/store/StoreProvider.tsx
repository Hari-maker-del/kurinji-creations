"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

export type CartLine = { productId: string; variantId: string | null; quantity: number };
type Toast = { id: number; message: string; tone: "default" | "error"; action?: { href: string; label: string } };

type StoreContextValue = {
  ready: boolean;
  userId: string | null;
  cart: CartLine[];
  cartCount: number;
  addToCart: (line: CartLine, options?: { max?: number; name?: string }) => boolean;
  setQuantity: (productId: string, variantId: string | null, quantity: number) => void;
  removeFromCart: (productId: string, variantId: string | null) => void;
  clearCart: () => void;
  wishlist: string[];
  isWished: (productId: string) => boolean;
  toggleWishlist: (productId: string, name?: string) => void;
  recentlyViewed: string[];
  recordView: (productId: string) => void;
  toast: (message: string, options?: { tone?: Toast["tone"]; action?: Toast["action"] }) => void;
};

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_KEY = "kurinji_cart_v2";
const LEGACY_CART_KEY = "kurinji_cart_v1";
const WISHLIST_KEY = "kurinji_wishlist_v1";
const RECENT_KEY = "kurinji_recently_viewed_v1";
const MAX_QTY = 10;
const UUID = /^[0-9a-f-]{36}$/i;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function sanitizeCart(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];
  const merged = new Map<string, CartLine>();
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const { productId, variantId, quantity } = entry as CartLine;
    if (typeof productId !== "string" || !UUID.test(productId)) continue;
    const variant = typeof variantId === "string" && UUID.test(variantId) ? variantId : null;
    const qty = Math.max(1, Math.min(MAX_QTY, Math.floor(Number(quantity) || 1)));
    const key = `${productId}:${variant ?? ""}`;
    merged.set(key, { productId, variantId: variant, quantity: Math.min(MAX_QTY, (merged.get(key)?.quantity ?? 0) + qty) });
  }
  return [...merged.values()].slice(0, 20);
}

/** The original storefront stored the bag as an array of product ids (one per unit). */
function migrateLegacyCart(): CartLine[] {
  const legacy = readJson<unknown>(LEGACY_CART_KEY, null);
  if (!Array.isArray(legacy)) return [];
  window.localStorage.removeItem(LEGACY_CART_KEY);
  return sanitizeCart(legacy.filter((id): id is string => typeof id === "string").map((productId) => ({ productId, variantId: null, quantity: 1 })));
}

const lineKey = (line: Pick<CartLine, "productId" | "variantId">) => `${line.productId}:${line.variantId ?? ""}`;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const supabaseRef = useRef<SupabaseClient | null>(null);
  const syncTimer = useRef<number | null>(null);

  // ---- Load guest state -----------------------------------------------------------
  useEffect(() => {
    const stored = sanitizeCart(readJson(CART_KEY, []));
    const legacy = migrateLegacyCart();
    setCart(sanitizeCart([...stored, ...legacy]));
    setWishlist(readJson<unknown[]>(WISHLIST_KEY, []).filter((id): id is string => typeof id === "string" && UUID.test(id)).slice(0, 100));
    setRecentlyViewed(readJson<unknown[]>(RECENT_KEY, []).filter((id): id is string => typeof id === "string" && UUID.test(id)).slice(0, 12));
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) window.localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart, ready]);
  useEffect(() => {
    if (ready) window.localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist));
  }, [wishlist, ready]);
  useEffect(() => {
    if (ready) window.localStorage.setItem(RECENT_KEY, JSON.stringify(recentlyViewed));
  }, [recentlyViewed, ready]);

  // Keep several open tabs in step.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === CART_KEY) setCart(sanitizeCart(readJson(CART_KEY, [])));
      if (event.key === WISHLIST_KEY) setWishlist(readJson<string[]>(WISHLIST_KEY, []));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // ---- Server persistence for signed-in customers ---------------------------------
  const ensureRow = useCallback(async (table: "carts" | "wishlists", uid: string): Promise<string | null> => {
    const supabase = supabaseRef.current;
    if (!supabase) return null;
    const { data } = await supabase.from(table).select("id").eq("user_id", uid).maybeSingle();
    if (data?.id) return data.id as string;
    const { data: created } = await supabase.from(table).insert({ user_id: uid }).select("id").single();
    return (created?.id as string) ?? null;
  }, []);

  const mergeFromServer = useCallback(
    async (uid: string) => {
      const supabase = supabaseRef.current;
      if (!supabase) return;
      const [cartId, wishlistId] = await Promise.all([ensureRow("carts", uid), ensureRow("wishlists", uid)]);
      if (wishlistId) {
        const { data } = await supabase.from("wishlist_items").select("product_id").eq("wishlist_id", wishlistId);
        const serverIds = (data ?? []).map((row) => String(row.product_id));
        setWishlist((local) => {
          const merged = [...new Set([...serverIds, ...local])].slice(0, 100);
          const missing = merged.filter((id) => !serverIds.includes(id));
          if (missing.length) void supabase.from("wishlist_items").upsert(missing.map((product_id) => ({ wishlist_id: wishlistId, product_id })), { onConflict: "wishlist_id,product_id", ignoreDuplicates: true });
          return merged;
        });
      }
      if (cartId) {
        const { data } = await supabase.from("cart_items").select("product_id,variant_id,quantity").eq("cart_id", cartId);
        const serverLines = (data ?? []).map((row) => ({ productId: String(row.product_id), variantId: (row.variant_id as string | null) ?? null, quantity: Number(row.quantity) }));
        setCart((local) => {
          const map = new Map<string, CartLine>();
          for (const line of [...serverLines, ...local]) {
            const existing = map.get(lineKey(line));
            map.set(lineKey(line), existing ? { ...line, quantity: Math.max(existing.quantity, line.quantity) } : line);
          }
          return sanitizeCart([...map.values()]);
        });
      }
    },
    [ensureRow],
  );

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return;
    const supabase = createClient();
    supabaseRef.current = supabase;
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUserId(data.user.id);
        void mergeFromServer(data.user.id).catch(() => undefined);
      }
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        setUserId(session.user.id);
        void mergeFromServer(session.user.id).catch(() => undefined);
      }
      if (event === "SIGNED_OUT") {
        // Shared devices: do not leave the previous customer's bag behind.
        setUserId(null);
        setCart([]);
        setWishlist([]);
      }
    });
    return () => subscription.subscription.unsubscribe();
  }, [mergeFromServer]);

  // Write-through (debounced) after every cart change while signed in.
  useEffect(() => {
    if (!ready || !userId || !supabaseRef.current) return;
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(async () => {
      const supabase = supabaseRef.current;
      if (!supabase) return;
      const cartId = await ensureRow("carts", userId);
      if (!cartId) return;
      const { data: existing } = await supabase.from("cart_items").select("id,product_id,variant_id").eq("cart_id", cartId);
      const keep = new Set(cart.map(lineKey));
      const stale = (existing ?? []).filter((row) => !keep.has(`${row.product_id}:${row.variant_id ?? ""}`)).map((row) => row.id);
      if (stale.length) await supabase.from("cart_items").delete().in("id", stale);
      if (cart.length) {
        await supabase.from("cart_items").upsert(
          cart.map((line) => ({ cart_id: cartId, product_id: line.productId, variant_id: line.variantId, quantity: line.quantity })),
          { onConflict: "cart_id,product_id,variant_id" },
        );
      }
    }, 600);
  }, [cart, userId, ready, ensureRow]);

  // ---- Actions -----------------------------------------------------------------------
  const toast = useCallback<StoreContextValue["toast"]>((message, options) => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current.slice(-2), { id, message, tone: options?.tone ?? "default", action: options?.action }]);
    window.setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), 3800);
  }, []);

  const addToCart = useCallback<StoreContextValue["addToCart"]>(
    (line, options) => {
      const max = Math.min(MAX_QTY, options?.max ?? MAX_QTY);
      if (max <= 0) {
        toast(`${options?.name ?? "This piece"} is sold out.`, { tone: "error" });
        return false;
      }
      const existing = cart.find((item) => lineKey(item) === lineKey(line));
      const nextQty = (existing?.quantity ?? 0) + line.quantity;
      if (nextQty > max) {
        toast(`Only ${max} available${existing ? ` — your bag already has ${existing.quantity}` : ""}.`, { tone: "error" });
        return false;
      }
      setCart((current) => {
        const others = current.filter((item) => lineKey(item) !== lineKey(line));
        return [...others, { ...line, quantity: nextQty }];
      });
      toast(`${options?.name ?? "Item"} added to your bag`, { action: { href: "/cart", label: "View bag" } });
      return true;
    },
    [cart, toast],
  );

  const setQuantity = useCallback((productId: string, variantId: string | null, quantity: number) => {
    setCart((current) =>
      quantity <= 0
        ? current.filter((item) => !(item.productId === productId && item.variantId === variantId))
        : current.map((item) => (item.productId === productId && item.variantId === variantId ? { ...item, quantity: Math.min(MAX_QTY, quantity) } : item)),
    );
  }, []);

  const removeFromCart = useCallback((productId: string, variantId: string | null) => setQuantity(productId, variantId, 0), [setQuantity]);
  const clearCart = useCallback(() => setCart([]), []);

  const toggleWishlist = useCallback(
    (productId: string, name?: string) => {
      const wished = wishlist.includes(productId);
      setWishlist((current) => (wished ? current.filter((id) => id !== productId) : [productId, ...current].slice(0, 100)));
      toast(wished ? "Removed from your wishlist" : `${name ?? "Piece"} saved to your wishlist`, wished ? undefined : { action: { href: "/wishlist", label: "View" } });
      const supabase = supabaseRef.current;
      if (userId && supabase) {
        void ensureRow("wishlists", userId).then((wishlistId) => {
          if (!wishlistId) return;
          if (wished) void supabase.from("wishlist_items").delete().eq("wishlist_id", wishlistId).eq("product_id", productId);
          else void supabase.from("wishlist_items").upsert({ wishlist_id: wishlistId, product_id: productId }, { onConflict: "wishlist_id,product_id", ignoreDuplicates: true });
        });
      }
    },
    [wishlist, userId, toast, ensureRow],
  );

  const recordView = useCallback((productId: string) => {
    setRecentlyViewed((current) => [productId, ...current.filter((id) => id !== productId)].slice(0, 12));
  }, []);

  const value = useMemo<StoreContextValue>(
    () => ({
      ready,
      userId,
      cart,
      cartCount: cart.reduce((sum, line) => sum + line.quantity, 0),
      addToCart,
      setQuantity,
      removeFromCart,
      clearCart,
      wishlist,
      isWished: (id) => wishlist.includes(id),
      toggleWishlist,
      recentlyViewed,
      recordView,
      toast,
    }),
    [ready, userId, cart, addToCart, setQuantity, removeFromCart, clearCart, wishlist, toggleWishlist, recentlyViewed, recordView, toast],
  );

  return (
    <StoreContext.Provider value={value}>
      {children}
      <div className="ui-toasts" role="status" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className={"ui-toast" + (item.tone === "error" ? " ui-toast--error" : "")}>
            <span>{item.message}</span>
            {item.action && <a href={item.action.href}>{item.action.label}</a>}
          </div>
        ))}
      </div>
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore must be used inside <StoreProvider>.");
  return context;
}
