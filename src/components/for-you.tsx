"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { ProductCard, SearchResult } from "@/lib/types";
import { ProductRail } from "./product-card";
import { readJson, writeJson } from "./store-provider";

const RECENT = "kurinji_recently_viewed_v1";
const uuid = /^[0-9a-f-]{36}$/i;
export const recentIds = () => readJson<string[]>(RECENT, []).filter(x => typeof x === "string" && uuid.test(x));
export const remember = (id: string) => writeJson(RECENT, [id, ...recentIds().filter(x => x !== id)].slice(0, 20));

/** Products chosen from what this browser looked at. Nothing is shown until there is something to go on. */
export function ForYou({ exclude }: { exclude?: string }) {
  const [seen, setSeen] = useState<ProductCard[]>([]);
  const [more, setMore] = useState<ProductCard[]>([]);
  useEffect(() => {
    const ids = recentIds().filter(x => x !== exclude);
    if (!ids.length) return;
    void (async () => {
      const db = createClient();
      const [a, b] = await Promise.all([db.rpc("search_products", { f: { ids: ids.slice(0, 10) } }), db.rpc("recommend_for", { p_ids: ids })]);
      const items = (a.data as SearchResult | null)?.items ?? [];
      setSeen(ids.flatMap(id => items.find(i => i.id === id) ?? []));
      setMore((b.data as ProductCard[] | null)?.filter(p => p.id !== exclude) ?? []);
    })();
  }, [exclude]);
  return <>
    {more.length > 2 && !exclude && <section className="min-w-0"><h2 className="mb-4">Because of what you looked at</h2><ProductRail products={more} /></section>}
    {seen.length > 0 && <section className="min-w-0"><h2 className="mb-4">You looked at these</h2><ProductRail products={seen} /></section>}
  </>;
}
