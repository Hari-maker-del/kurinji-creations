"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Heart, Plus } from "lucide-react";
import { PetalIcon } from "@/components/petals";
import { ProductCard } from "@/components/product-card";
import { Sheet } from "@/components/sheet";
import { useStore } from "@/components/store-provider";
import { errorText } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { money } from "@/lib/format";
import type { ProductCard as Product, SearchResult } from "@/lib/types";

type List = { id: string; name: string; is_shared: boolean; share_token: string; wishlist_items: { product_id: string; price_when_added: number | null }[] };

export function WishlistView() {
  const { user, ready, wishlist, addToBag, toast, refreshWishlist } = useStore();
  const [lists, setLists] = useState<List[]>([]);
  const [at, setAt] = useState<string | null>(null);
  const [items, setItems] = useState<Product[] | null>(null);
  const [edit, setEdit] = useState<"new" | "rename" | null>(null);
  const [moving, setMoving] = useState<Product | null>(null);

  const load = useCallback(async () => {
    if (!user) { setLists([]); return; }
    const { data } = await createClient().from("wishlists").select("id,name,is_shared,share_token,wishlist_items(product_id,price_when_added)").eq("user_id", user.id).order("created_at");
    setLists((data ?? []) as List[]);
  }, [user]);
  useEffect(() => { if (ready) void load(); }, [ready, load, wishlist.length]);

  const list = lists.find(l => l.id === at) ?? lists[0];
  const ids = (user ? list?.wishlist_items.map(i => i.product_id) ?? [] : wishlist).join();
  useEffect(() => {
    if (!ready) return;
    if (!ids) { setItems([]); return; }
    void createClient().rpc("search_products", { f: { ids: ids.split(","), limit: 60 } }).then(({ data }) => setItems((data as SearchResult | null)?.items ?? []));
  }, [ids, ready]);

  const run = async (work: PromiseLike<{ error: unknown }>, done: string) => { const { error } = await work; if (error) toast(errorText(error), { bad: true }); else { toast(done); await load(); await refreshWishlist(); } return !error; };
  const shareList = async () => {
    if (!list) return;
    if (!list.is_shared && !(await run(createClient().from("wishlists").update({ is_shared: true }).eq("id", list.id), "Anyone with the link can now see this list"))) return;
    const url = `${location.origin}/wishlist/shared/${list.share_token}`;
    try { if (navigator.share) await navigator.share({ title: list.name, url }); else { await navigator.clipboard.writeText(url); toast("Link copied"); } } catch { /* closed */ }
  };
  const moveTo = async (target: string) => {
    if (!moving || !list) return;
    const db = createClient();
    const { error } = await db.from("wishlist_items").upsert({ wishlist_id: target, product_id: moving.id, price_when_added: moving.price_paise }, { ignoreDuplicates: true });
    if (error) { toast(errorText(error), { bad: true }); return; }
    await run(db.from("wishlist_items").delete().eq("wishlist_id", list.id).eq("product_id", moving.id), "Moved"); setMoving(null);
  };

  return (
    <div className="wrap pt-6">
      <h1>{list && user ? list.name : "Wishlist"}</h1>
      {!user && ready && <p className="note mt-3">These are saved on this device only. <Link href="/login?next=/wishlist" className="link">Sign in</Link> to keep them, make more lists and hear about price drops.</p>}
      {user && <>
        <div className="rail my-4">{lists.map(l => <button type="button" key={l.id} className="chip" aria-pressed={l.id === list?.id} onClick={() => setAt(l.id)}>{l.name} ({l.wishlist_items.length})</button>)}<button type="button" className="chip" onClick={() => setEdit("new")}><Plus size={17} aria-hidden />New list</button></div>
        {list && <div className="flex flex-wrap gap-x-6"><button type="button" className="tap link" onClick={() => void shareList()}>Share this list</button>
          {list.is_shared && <button type="button" className="tap link" onClick={() => void run(createClient().from("wishlists").update({ is_shared: false, share_token: crypto.randomUUID() }).eq("id", list.id), "The old link no longer works")}>Stop sharing</button>}
          <button type="button" className="tap link" onClick={() => setEdit("rename")}>Rename</button>
          {lists.length > 1 && <button type="button" className="tap link" onClick={() => { if (confirm(`Delete “${list.name}” and the ${list.wishlist_items.length} products saved in it?`)) { setAt(null); void run(createClient().from("wishlists").delete().eq("id", list.id), "List deleted"); } }}>Delete list</button>}</div>}
      </>}
      {items === null ? <div className="grid-products mt-5">{[1, 2, 3, 4].map(i => <div key={i} className="skeleton aspect-[4/5]" />)}</div>
        : items.length === 0 ? <div className="grid justify-items-center gap-3 py-14 text-center"><PetalIcon icon={Heart} /><h2>No saved products</h2><p className="text-slate">Tap the heart on anything you like.</p><Link href="/shop" className="btn btn-main mt-2">Browse products</Link></div>
        : <div className="grid-products mt-5">{items.map(p => { const was = list?.wishlist_items.find(i => i.product_id === p.id)?.price_when_added; return (
          <div key={p.id} className="flex min-w-0 flex-col"><ProductCard product={p} quick={false} />
            {was && was > p.price_paise ? <p className="font-medium text-leaf">{money(was - p.price_paise)} less than when you saved it</p> : null}
            <div className="mt-auto pt-2">{p.stock === 0 || p.has_variants ? <Link href={`/products/${p.slug}`} className="btn btn-line btn-sm w-full">{p.stock === 0 ? "See details" : "Choose options"}</Link> : <button type="button" className="btn btn-line btn-sm w-full" onClick={() => addToBag({ product_id: p.id, photo: p.images[0], name: p.name })}>Add to bag</button>}
              {lists.length > 1 && <button type="button" className="tap link w-full justify-center" onClick={() => setMoving(p)}>Move to another list</button>}</div></div>); })}</div>}
      <Sheet open={edit !== null} onClose={() => setEdit(null)} title={edit === "new" ? "New list" : "Rename list"} foot={<button form="list-form" className="btn btn-main">Save</button>}>
        <form id="list-form" onSubmit={async e => { e.preventDefault(); const name = String(new FormData(e.currentTarget).get("name")).trim(); if (!name || !user) return; const db = createClient(); if (await run(edit === "new" ? db.from("wishlists").insert({ user_id: user.id, name }) : db.from("wishlists").update({ name }).eq("id", list!.id), "Saved")) setEdit(null); }}>
          <label className="field"><span>List name</span><input name="name" className="input" maxLength={60} required defaultValue={edit === "rename" ? list?.name : ""} placeholder="Wedding, gifts for Amma" /></label></form>
      </Sheet>
      <Sheet open={moving !== null} onClose={() => setMoving(null)} title="Move to">{lists.filter(l => l.id !== list?.id).map(l => <button type="button" key={l.id} className="btn btn-soft mb-2 w-full" onClick={() => void moveTo(l.id)}>{l.name}</button>)}</Sheet>
    </div>
  );
}
