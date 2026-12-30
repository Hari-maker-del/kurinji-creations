"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { brand } from "@/lib/brand";
import { createClient } from "@/lib/supabase/client";
import type { BagItem } from "@/lib/types";
import { Photo } from "./photo";

type ToastOptions = { bad?: boolean; href?: string; action?: string; onAction?: () => void; photo?: string | null; detail?: string };
type Toast = ToastOptions & { id: number; text: string };
type Store = {
  /** The number staff set in Pages and text. */
  whatsapp: string;
  ready: boolean; user: User | null;
  bag: BagItem[]; count: number;
  addToBag: (item: { product_id: string; variant_id?: string | null; quantity?: number; photo?: string | null; name?: string }) => void;
  setQuantity: (key: string, quantity: number) => void;
  setSaved: (key: string, saved: boolean) => void;
  removeFromBag: (key: string) => void;
  restoreToBag: (item: BagItem) => void;
  clearBag: (ordered: BagItem[]) => void;
  wishlist: string[]; toggleWish: (id: string) => void; refreshWishlist: () => Promise<void>;
  compare: string[]; toggleCompare: (id: string) => void; clearCompare: () => void;
  toast: (text: string, options?: ToastOptions) => void;
  toasts: Toast[];
};

const BAG = "kurinji_bag_v2", OLD_BAG = "kurinji_cart_v1", WISH = "kurinji_wishlist_v1", COMPARE = "kurinji_compare_v1", BAG_OWNER = "kurinji_bag_owner", UNSAVED = "kurinji_bag_unsaved";
const Ctx = createContext<Store | null>(null);
export const itemKey = (i: { product_id: string; variant_id: string | null }) => `${i.product_id}:${i.variant_id ?? ""}`;

export function readJson<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? "") ?? fallback; } catch { return fallback; }
}
export function writeJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: the bag lives for this visit only */ }
}

/** Reads this browser's bag, converting the list of product ids used by the earlier store. */
function localBag(): BagItem[] {
  const now = readJson<BagItem[]>(BAG, []);
  const old = readJson<unknown[]>(OLD_BAG, []);
  if (Array.isArray(old) && old.length) {
    for (const id of old) {
      if (typeof id !== "string") continue;
      const found = now.find(i => i.product_id === id && !i.variant_id);
      if (found) found.quantity = Math.min(10, found.quantity + 1); else now.push({ product_id: id, variant_id: null, quantity: 1, saved: false });
    }
    localStorage.removeItem(OLD_BAG);
    writeJson(BAG, now);
  }
  return Array.isArray(now) ? now : [];
}

export function StoreProvider({ children, whatsapp = brand.whatsapp }: { children: React.ReactNode; whatsapp?: string }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [bag, setBag] = useState<BagItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [compare, setCompare] = useState<string[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const userId = user?.id ?? null;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const bagRef = useRef<BagItem[]>([]);
  const wishBusy = useRef(new Set<string>());

  const db = useMemo(() => { try { return createClient(); } catch { return null; } }, []);

  const toast = useCallback<Store["toast"]>((text, options) => {
    const id = Date.now() + Math.random();
    setToasts(t => [...(options?.photo ? [] : t.slice(-1)), { id, text, ...options }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), options?.bad || options?.action ? 6000 : 3600);
  }, []);

  // The unsaved mark survives a reload, so a change made just before leaving the page is sent on the next one.
  const saveNow = useCallback(async (items: BagItem[]) => {
    const { error } = (await db?.rpc("save_bag", { p_items: items })) ?? {};
    if (error) { console.error("bag:", error.message); return false; }
    if (bagRef.current === items) localStorage.removeItem(UNSAVED);
    return true;
  }, [db]);
  const saveRemote = useCallback((items: BagItem[]) => {
    writeJson(UNSAVED, true);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { void saveNow(items); }, 400);
  }, [saveNow]);

  const update = useCallback((change: (items: BagItem[]) => BagItem[]) => {
    const next = change(bagRef.current);
    bagRef.current = next;
    setBag(next);
    writeJson(BAG, next);
    if (userId) saveRemote(next);
  }, [userId, saveRemote]);

  const refreshWishlist = useCallback(async () => {
    if (!db || !userId) return;
    const { data } = await db.from("wishlist_items").select("product_id");
    if (data) setWishlist([...new Set(data.map(r => r.product_id as string))]);
  }, [db, userId]);

  useEffect(() => {
    bagRef.current = localBag();
    setBag(bagRef.current);
    setWishlist(readJson<string[]>(WISH, []).filter(x => typeof x === "string"));
    setCompare(readJson<string[]>(COMPARE, []));
    const sameBag = (e: StorageEvent) => {
      if (e.key === BAG) { bagRef.current = readJson(BAG, []); setBag(bagRef.current); }
      if (e.key === COMPARE) setCompare(readJson(COMPARE, []));
    };
    window.addEventListener("storage", sameBag);
    if (!db) { setReady(true); return () => window.removeEventListener("storage", sameBag); }
    const { data: { subscription } } = db.auth.onAuthStateChange((_event, session) => { setUser(session?.user ?? null); setReady(true); });
    return () => { subscription.unsubscribe(); window.removeEventListener("storage", sameBag); };
  }, [db]);

  // On sign-in, join this browser's bag and wishlist with the ones saved to the account.
  useEffect(() => {
    if (!db || !ready) return;
    const owner = localStorage.getItem(BAG_OWNER);
    if (!userId) {
      if (owner) { // signed out: the bag belongs to the account, not to the next person on this device
        localStorage.removeItem(BAG_OWNER); localStorage.removeItem(UNSAVED);
        bagRef.current = []; setBag([]); writeJson(BAG, []); setWishlist([]); writeJson(WISH, []);
      }
      return;
    }
    let live = true;
    void (async () => {
      const { data, error } = await db.from("cart_items").select("product_id,variant_id,quantity,saved_for_later");
      if (!live || error) return;
      const remote: BagItem[] = data.map(r => ({ product_id: r.product_id, variant_id: r.variant_id, quantity: r.quantity, saved: r.saved_for_later }));
      const returning = owner === userId;
      const unsaved = returning && readJson(UNSAVED, false);
      const here = returning ? [] : bagRef.current;
      const merged = unsaved ? bagRef.current : [...remote];
      for (const item of here) {
        const same = merged.find(m => itemKey(m) === itemKey(item));
        if (same) { same.quantity = Math.max(same.quantity, item.quantity); same.saved = same.saved && item.saved; } else merged.push(item);
      }
      bagRef.current = merged; setBag(merged); writeJson(BAG, merged);
      if ((here.length || unsaved) && !(await saveNow(merged))) return;

      const guestWishes = returning ? [] : readJson<string[]>(WISH, []);
      if (guestWishes.length) {
        const list = await defaultList(db, userId);
        if (list) for (const product_id of guestWishes) await db.from("wishlist_items").upsert({ wishlist_id: list, product_id }, { ignoreDuplicates: true });
        writeJson(WISH, []);
      }
      // Marked only once everything is saved: if the page closes halfway, the next one starts the join again.
      localStorage.setItem(BAG_OWNER, userId);
      if (live) await refreshWishlist();
    })();
    return () => { live = false; };
  }, [db, ready, userId, saveNow, refreshWishlist]);

  const toggleWish = useCallback((id: string) => {
    if (wishBusy.current.has(id)) return;
    const had = wishlist.includes(id);
    const next = had ? wishlist.filter(x => x !== id) : [...wishlist, id];
    setWishlist(next);
    toast(had ? "Removed from your wishlist" : "Saved to your wishlist", had ? undefined : { href: "/wishlist", action: "View" });
    if (!userId || !db) { writeJson(WISH, next); return; }
    wishBusy.current.add(id);
    void (async () => {
      const list = await defaultList(db, userId);
      const { error } = had
        ? await db.from("wishlist_items").delete().eq("product_id", id)
        : await db.from("wishlist_items").upsert({ wishlist_id: list, product_id: id }, { ignoreDuplicates: true });
      wishBusy.current.delete(id);
      if (error) { setWishlist(wishlist); toast("Your wishlist could not be updated. Try again.", { bad: true }); }
    })();
  }, [wishlist, userId, db, toast]);

  const value = useMemo<Store>(() => ({
    ready, user, bag, count: bag.reduce((n, i) => n + (i.saved ? 0 : i.quantity), 0),
    addToBag: ({ product_id, variant_id = null, quantity = 1, photo, name }) => {
      update(items => {
        const key = itemKey({ product_id, variant_id });
        const found = items.find(i => itemKey(i) === key);
        return found
          ? items.map(i => (itemKey(i) === key ? { ...i, quantity: Math.min(10, (i.saved ? 0 : i.quantity) + quantity), saved: false } : i))
          : [...items, { product_id, variant_id, quantity: Math.min(10, quantity), saved: false }];
      });
      toast("Added to your bag", { href: "/cart", action: "View bag", photo, detail: name });
    },
    setQuantity: (key, quantity) => update(items => items.map(i => (itemKey(i) === key ? { ...i, quantity: Math.max(1, Math.min(10, quantity)) } : i))),
    setSaved: (key, saved) => update(items => items.map(i => (itemKey(i) === key ? { ...i, saved } : i))),
    removeFromBag: key => update(items => items.filter(i => itemKey(i) !== key)),
    restoreToBag: item => update(items => [...items.filter(i => itemKey(i) !== itemKey(item)), item]),
    clearBag: ordered => { const gone = new Set(ordered.map(itemKey)); update(items => items.filter(i => i.saved || !gone.has(itemKey(i)))); },
    wishlist, toggleWish, refreshWishlist,
    compare,
    toggleCompare: id => {
      if (!compare.includes(id) && compare.length >= 4) { toast("You can compare up to 4 products.", { bad: true, href: "/compare", action: "Compare" }); return; }
      const next = compare.includes(id) ? compare.filter(x => x !== id) : [...compare, id];
      setCompare(next); writeJson(COMPARE, next);
      if (!compare.includes(id)) toast(`Added to compare (${next.length} of 4)`, { href: "/compare", action: "Compare" });
    },
    clearCompare: () => { setCompare([]); writeJson(COMPARE, []); },
    toast, toasts, whatsapp,
  }), [whatsapp, ready, user, bag, update, wishlist, toggleWish, refreshWishlist, compare, toast, toasts]);

  return <Ctx.Provider value={value}>{children}<Toasts toasts={toasts} close={id => setToasts(t => t.filter(x => x.id !== id))} /></Ctx.Provider>;
}

export async function defaultList(db: ReturnType<typeof createClient>, userId: string) {
  const { data } = await db.from("wishlists").select("id").eq("user_id", userId).order("created_at").limit(1).maybeSingle();
  if (data) return data.id as string;
  return (await db.from("wishlists").insert({ user_id: userId, name: "My wishlist" }).select("id").single()).data?.id as string | undefined;
}

function Toasts({ toasts, close }: { toasts: Toast[]; close: (id: number) => void }) {
  return (
    <div aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 z-[60] grid justify-items-center gap-2 px-4 lg:justify-items-end lg:px-[var(--gutter)]" style={{ bottom: "calc(var(--bottom-nav) + var(--buy-bar, 0px) + 14px)" }}>
      {toasts.map(t => (
        <div key={t.id} className={`pointer-events-auto flex min-h-12 w-full max-w-[420px] animate-[toast-in_.24s_var(--ease-out)] items-center gap-3 rounded-[10px] px-4 py-2 text-white shadow-lift ring-1 ring-white/25 ${t.bad ? "bg-alert" : "bg-ink"}`}>
          {t.photo && <span className="relative -ml-2 h-14 w-12 shrink-0 overflow-hidden rounded-md bg-mist"><Photo src={t.photo} alt="" sizes="48px" /></span>}
          <span className="min-w-0 flex-1"><span className={t.detail ? "block font-semibold" : ""}>{t.text}</span>{t.detail && <span className="block truncate text-[#c9cfdb]">{t.detail}</span>}</span>
          {t.onAction ? <button type="button" onClick={() => { t.onAction!(); close(t.id); }} className="tap shrink-0 font-semibold underline underline-offset-4">{t.action}</button>
            : t.href && <Link href={t.href} onClick={() => close(t.id)} className="tap shrink-0 font-semibold underline underline-offset-4">{t.action}</Link>}
        </div>
      ))}
    </div>
  );
}

export function useStore() {
  const store = useContext(Ctx);
  if (!store) throw new Error("useStore must be used inside StoreProvider");
  return store;
}
