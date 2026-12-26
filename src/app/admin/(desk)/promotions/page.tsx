import { Ads, Coupons } from "@/components/work/lists";
import { Head, Tabs } from "@/components/work/ui";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Coupons and ads" };
export default async function Promotions({ searchParams }: { searchParams: Promise<{ show?: string }> }) { const { show = "" } = await searchParams; const { db } = await requirePermission("marketing"); const [{ data: cats }, { data: sellers }] = await Promise.all([db.from("product_categories").select("id,name").eq("is_active", true).order("name"), db.from("sellers").select("id,business_name").eq("status", "approved").order("business_name")]);
  const scopes: [string, string][] = [["all", "Everything"], ...(cats ?? []).map(c => [`category:${c.id}`, `Category: ${c.name}`] as [string, string]), ...(sellers ?? []).map(s => [`seller:${s.id}`, `Seller: ${s.business_name}`] as [string, string])];
  return <><Head title="Coupons and ads" /><Tabs base="/admin/promotions" now={show} tabs={[["", "Coupons"], ["ads", "Sponsored products"]]} />{show === "ads" ? <Ads db={db} /> : <><p className="mb-4 max-w-[64ch] text-slate">The store pays for coupons made here. Sellers pay for their own.</p><Coupons db={db} scopes={scopes} /></>}</>; }
