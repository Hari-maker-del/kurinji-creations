import Link from "next/link";
import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { money } from "@/lib/format";
import { Photo } from "../photo";
import { Status } from "../status";
import { Act, RowAct } from "./kit";
import { ProductEditor, type EditProduct } from "./product-editor";
import { Empty, Head, like, Pages, SearchForm, Tabs } from "./ui";

const size = 25;
export type ListQuery = { q?: string; show?: string; page?: string };
/** The product list for a seller (their own) or for staff (everyone's). */
export async function ProductTable({ db, seller, base, query }: { db: SupabaseClient; seller?: string; base: string; query: ListQuery }) {
  const q = like(query.q ?? ""); const show = query.show ?? ""; const page = Math.max(1, Number(query.page) || 1);
  let find = db.from("products").select("id,name,slug,sku,price_paise,sale_price_paise,stock_quantity,low_stock_threshold,is_active,approval_status,review_note,sellers(business_name),product_images(image_url,sort_order),product_variants(id)", { count: "exact" });
  if (seller) find = find.eq("seller_id", seller);
  if (q) find = find.or(`name.ilike.%${q}%,sku.ilike.%${q}%`);
  if (["pending", "rejected", "draft"].includes(show)) find = find.eq("approval_status", show);
  if (show === "live") find = find.eq("approval_status", "approved").eq("is_active", true); if (show === "hidden") find = find.eq("is_active", false); if (show === "out") find = find.eq("stock_quantity", 0);
  const { data, count, error } = await find.order("created_at", { ascending: false }).range((page - 1) * size, page * size - 1);
  const keep = { ...(q && { q }), ...(show && { show }) };
  return <>
    <SearchForm base={base} value={q} label="Name or SKU" keep={show ? { show } : {}} />
    <Tabs base={base} now={show} keep={q ? { q } : {}} tabs={[["", "All"], ["live", "In the shop"], ["pending", "Waiting for approval"], ["rejected", "Needs changes"], ["draft", "Drafts"], ["out", "Sold out"], ["hidden", "Hidden"]]} />
    {error && <p className="note note-bad">The list could not be loaded. Reload the page.</p>}
    {data?.length ? <ul className="rows">{data.map(p => { const s = p.sellers as unknown as { business_name: string } | null; const cover = [...p.product_images].sort((a, b) => a.sort_order - b.sort_order)[0]?.image_url; const live = p.approval_status === "approved" && p.is_active; return (
      <li key={p.id} className="grid grid-cols-[54px_minmax(0,1fr)] items-center gap-x-4 py-3 lg:grid-cols-[54px_minmax(0,1fr)_auto]">
        <span className="relative h-[68px] w-[54px] shrink-0 overflow-hidden rounded bg-mist"><Photo src={cover} alt="" sizes="54px" /></span>
        <div className="min-w-0"><Link href={`${base}/${p.id}`} className="font-semibold hover:underline">{p.name}</Link><p className="text-slate">{money(p.sale_price_paise ?? p.price_paise)}, <span className={p.stock_quantity === 0 ? "font-medium text-alert" : p.stock_quantity <= p.low_stock_threshold ? "font-medium text-amber" : ""}>{p.stock_quantity} in stock</span>{p.product_variants.length > 0 && `, ${p.product_variants.length} options`}{!seller && s && `, ${s.business_name}`}</p>{p.approval_status === "rejected" && p.review_note && <p className="text-alert">{p.review_note}</p>}</div>
        <div className="col-start-2 flex flex-wrap items-center gap-x-5 lg:col-start-auto"><span className={`tag ${live ? "tag-good" : ""}`}>{p.approval_status === "approved" ? (p.is_active ? "In the shop" : "Hidden") : p.approval_status === "pending" ? "Waiting for approval" : p.approval_status === "draft" ? "Draft" : "Needs changes"}</span>
        <Link className="tap link" href={`${base}/${p.id}`}>Edit</Link>{live && <Link className="tap link" href={`/products/${p.slug}`}>View</Link>}{p.approval_status === "approved" && <RowAct label={p.is_active ? "Hide" : "Show"} table="products" id={p.id} change={{ is_active: !p.is_active }} done={p.is_active ? "Hidden from the shop" : "Shown in the shop"} />}
          {!seller && p.approval_status === "pending" && <><Act label="Approve" tone="link" rpc="approve_product" args={{ p_id: p.id, p_approve: true }} done="Product approved" /><Act label="Ask for changes" tone="link" rpc="approve_product" args={{ p_id: p.id, p_approve: false }} done="Sent back to the seller" ask={{ title: "Ask for changes", label: "What should the seller change?", required: true }} /></>}</div></li>); })}</ul>
      : <Empty>{q || show ? "Nothing matches." : "No products yet. Add your first one."}</Empty>}
    <Pages base={base} page={page} size={size} total={count ?? 0} keep={keep} /></>;
}

export async function EditorPage({ db, id, staff, sellerId, base }: { db: SupabaseClient; id: string | null; staff: boolean; sellerId: string; base: string }) {
  const [{ data: categories }, { data: brands }, product] = await Promise.all([db.from("product_categories").select("id,name,parent_id").eq("is_active", true).order("sort_order"), db.from("brands").select("id,name").eq("is_active", true).order("name"),
    id && /^[0-9a-f-]{36}$/i.test(id) ? db.from("products").select("*,product_images(*),product_variants(*),product_category_links(category_id)").eq("id", id).maybeSingle() : null]);
  const p = (product?.data ?? null) as EditProduct | null;
  if (id && (!p || (!staff && p.seller_id !== sellerId))) notFound();
  return <><Link href={base} className="tap link">All products</Link><Head title={p ? p.name : "Add a product"}>{p && <Status value={p.approval_status} />}</Head>
    {p?.approval_status === "rejected" && Boolean(p.review_note) && <p className="note note-bad mb-5">Changes needed: {String(p.review_note)}</p>}
    {staff && p?.approval_status === "pending" && <div className="note note-wait mb-5 flex flex-wrap items-center gap-3"><span className="flex-1">This listing is waiting for your decision.</span><Act label="Approve" tone="main" rpc="approve_product" args={{ p_id: p.id, p_approve: true }} done="Product approved" /><Act label="Ask for changes" rpc="approve_product" args={{ p_id: p.id, p_approve: false }} done="Sent back to the seller" ask={{ title: "Ask for changes", label: "What should the seller change?", required: true }} /></div>}
    <ProductEditor key={p?.id ?? "new"} product={p} options={{ categories: categories ?? [], brands: brands ?? [] }} staff={staff} sellerId={(p?.seller_id as string) ?? sellerId} base={base} ai={Boolean(process.env.ANTHROPIC_API_KEY)} />
    {p && <div className="mt-6"><RowAct label="Delete this product" table="products" id={p.id} done="Product deleted" confirm={`Delete “${p.name}”? Past orders keep their copy of it. This cannot be undone.`} /></div>}</>;
}
