import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/product-card";
import { rpc } from "@/lib/catalog";
import type { ProductCard as Product } from "@/lib/types";
export const metadata: Metadata = { title: "Shared wishlist", robots: { index: false } };
export default async function Shared({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();
  const list = await rpc<{ name: string; items: Product[] } | null>("shared_wishlist", { p_token: token }, null);
  if (!list) notFound();
  return <div className="wrap pt-6"><h1>{list.name}</h1><p className="text-slate">Someone shared this wishlist with you.</p>{list.items.length ? <div className="grid-products mt-5">{list.items.map(p => <ProductCard key={p.id} product={p} />)}</div> : <p className="py-10">This list is empty right now.</p>}</div>;
}
