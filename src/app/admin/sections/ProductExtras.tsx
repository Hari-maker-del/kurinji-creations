"use client";

import { useCallback, useEffect, useState } from "react";
import { formatINR } from "@/lib/format";
import { paiseToRupees, revalidateStorefront, rupeesToPaise, useAdmin } from "./shared";

type Image = { id: string; image_url: string; is_primary: boolean; sort_order: number; alt_text: string | null };
type Variant = { id: string; name: string; sku: string | null; price_paise: number | null; compare_at_price_paise: number | null; stock_quantity: number; is_active: boolean; sort_order: number };
type Collection = { id: string; name: string };
const EMPTY_VARIANT = { name: "", sku: "", price: "", compare: "", stock: "0" };

/** Photos, variants and collection membership for an existing product. */
export function ProductExtras({ productId, onChanged }: { productId: string; onChanged: () => void }) {
  const { supabase, notify } = useAdmin();
  const [images, setImages] = useState<Image[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [member, setMember] = useState<string[]>([]);
  const [variantForm, setVariantForm] = useState(EMPTY_VARIANT);
  const [editingVariant, setEditingVariant] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [img, vars, cols, links] = await Promise.all([
      supabase.from("product_images").select("id,image_url,is_primary,sort_order,alt_text").eq("product_id", productId).order("sort_order"),
      supabase.from("product_variants").select("id,name,sku,price_paise,compare_at_price_paise,stock_quantity,is_active,sort_order").eq("product_id", productId).order("sort_order"),
      supabase.from("product_categories").select("id,name").eq("kind", "collection").order("sort_order"),
      supabase.from("product_collections").select("collection_id").eq("product_id", productId),
    ]);
    setImages((img.data ?? []) as Image[]);
    setVariants((vars.data ?? []) as Variant[]);
    setCollections((cols.data ?? []) as Collection[]);
    setMember((links.data ?? []).map((row) => row.collection_id as string));
  }, [supabase, productId]);
  useEffect(() => {
    void load();
  }, [load]);

  async function after(error: { message: string } | null, success: string) {
    if (error) return notify(error.message);
    notify(success);
    await revalidateStorefront();
    onChanged();
    void load();
  }

  async function makePrimary(image: Image) {
    const { error: clearError } = await supabase.from("product_images").update({ is_primary: false }).eq("product_id", productId);
    const { error } = clearError ? { error: clearError } : await supabase.from("product_images").update({ is_primary: true }).eq("id", image.id);
    await after(error, "Main photo updated.");
  }

  async function removeImage(image: Image) {
    if (!window.confirm("Remove this photo from the product?")) return;
    const { error } = await supabase.from("product_images").delete().eq("id", image.id);
    const marker = "/product-images/";
    const index = image.image_url.indexOf(marker);
    if (!error && index >= 0) await supabase.storage.from("product-images").remove([decodeURIComponent(image.image_url.slice(index + marker.length))]);
    await after(error, "Photo removed.");
  }

  async function saveAlt(image: Image, alt: string) {
    if (alt === (image.alt_text ?? "")) return;
    const { error } = await supabase.from("product_images").update({ alt_text: alt.trim() || null }).eq("id", image.id);
    await after(error, "Photo description saved.");
  }

  async function saveVariant(event: React.FormEvent) {
    event.preventDefault();
    const price = rupeesToPaise(variantForm.price);
    const compare = rupeesToPaise(variantForm.compare);
    const stock = Math.floor(Number(variantForm.stock));
    if (!variantForm.name.trim()) return notify("Give the variant a name, e.g. 'Gold' or 'Size 7'.");
    if (Number.isNaN(price) || Number.isNaN(compare) || !Number.isFinite(stock) || stock < 0) return notify("Enter valid prices and stock.");
    const row = { name: variantForm.name.trim(), sku: variantForm.sku.trim() || null, price_paise: price, compare_at_price_paise: compare, stock_quantity: stock };
    const { error } = editingVariant
      ? await supabase.from("product_variants").update(row).eq("id", editingVariant)
      : await supabase.from("product_variants").insert({ ...row, product_id: productId, sort_order: variants.length });
    if (!error) {
      setVariantForm(EMPTY_VARIANT);
      setEditingVariant(null);
    }
    await after(error, "Variant saved. Product stock now equals the total of its active variants.");
  }

  async function toggleVariant(variant: Variant) {
    const { error } = await supabase.from("product_variants").update({ is_active: !variant.is_active }).eq("id", variant.id);
    await after(error, variant.is_active ? "Variant hidden." : "Variant visible.");
  }

  async function toggleCollection(collectionId: string) {
    const { error } = member.includes(collectionId)
      ? await supabase.from("product_collections").delete().eq("product_id", productId).eq("collection_id", collectionId)
      : await supabase.from("product_collections").insert({ product_id: productId, collection_id: collectionId });
    await after(error, "Collections updated.");
  }

  return (
    <div className="admin-panel admin-form" style={{ marginTop: 16 }}>
      <h2>Photos, variants &amp; collections</h2>
      <h3>Photos</h3>
      {images.length === 0 ? <p className="admin-help">No photos yet — add them with “Choose photos” above and save.</p> : (
        <div className="admin-list">
          {images.map((image) => (
            <div key={image.id} className="admin-list-row">
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- admin thumbnail */}
                <img className="admin-thumb" src={image.image_url} alt="" />
                <label style={{ flex: 1 }}>Description (alt text)<input defaultValue={image.alt_text ?? ""} maxLength={160} onBlur={(e) => void saveAlt(image, e.target.value)} /></label>
              </div>
              <div className="admin-row-actions" style={{ flexDirection: "column", alignItems: "flex-end" }}>
                {image.is_primary ? <span className="admin-status live">Main photo</span> : <button type="button" className="admin-text-button" onClick={() => void makePrimary(image)}>Make main photo</button>}
                <button type="button" className="admin-text-button" onClick={() => void removeImage(image)}>Remove</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <h3>Variants</h3>
      <p className="admin-help">Use variants for colours, sizes or finishes with their own stock. Leave price blank to use the product price.</p>
      {variants.length > 0 && (
        <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Variant</th><th>SKU</th><th>Price</th><th>Stock</th><th>Status</th><th /></tr></thead><tbody>
          {variants.map((variant) => (
            <tr key={variant.id}>
              <td>{variant.name}</td><td>{variant.sku ?? "—"}</td>
              <td>{variant.price_paise === null ? "Product price" : formatINR(variant.price_paise)}</td>
              <td>{variant.stock_quantity}</td>
              <td>{variant.is_active ? "Visible" : "Hidden"}</td>
              <td className="admin-row-actions">
                <button type="button" className="admin-text-button" onClick={() => { setEditingVariant(variant.id); setVariantForm({ name: variant.name, sku: variant.sku ?? "", price: paiseToRupees(variant.price_paise), compare: paiseToRupees(variant.compare_at_price_paise), stock: String(variant.stock_quantity) }); }}>Edit</button>
                <button type="button" className="admin-text-button" onClick={() => void toggleVariant(variant)}>{variant.is_active ? "Hide" : "Show"}</button>
              </td>
            </tr>
          ))}
        </tbody></table></div>
      )}
      <form onSubmit={saveVariant}>
      <div className="admin-form-grid">
        <label>Variant name<input maxLength={120} value={variantForm.name} onChange={(e) => setVariantForm({ ...variantForm, name: e.target.value })} placeholder="e.g. Rose gold" /></label>
        <label>SKU<input maxLength={60} value={variantForm.sku} onChange={(e) => setVariantForm({ ...variantForm, sku: e.target.value })} /></label>
        <label>Price (₹, optional)<input type="number" min="0" step="1" value={variantForm.price} onChange={(e) => setVariantForm({ ...variantForm, price: e.target.value })} /></label>
        <label>Compare-at price (₹, optional)<input type="number" min="0" step="1" value={variantForm.compare} onChange={(e) => setVariantForm({ ...variantForm, compare: e.target.value })} /></label>
        <label>Stock<input type="number" min="0" step="1" value={variantForm.stock} onChange={(e) => setVariantForm({ ...variantForm, stock: e.target.value })} /></label>
      </div>
      <div className="admin-form-actions">
        {editingVariant && <button type="button" className="admin-secondary" onClick={() => { setEditingVariant(null); setVariantForm(EMPTY_VARIANT); }}>Cancel</button>}
        <button type="submit" className="admin-secondary">{editingVariant ? "Save variant" : "Add variant"}</button>
      </div>
      </form>

      <h3>Collections</h3>
      {collections.length === 0 ? <p className="admin-help">No collections yet — create them under Categories.</p> : (
        <div className="admin-checks" style={{ flexWrap: "wrap" }}>
          {collections.map((collection) => (
            <label key={collection.id}><input type="checkbox" checked={member.includes(collection.id)} onChange={() => void toggleCollection(collection.id)} /> {collection.name}</label>
          ))}
        </div>
      )}
    </div>
  );
}
