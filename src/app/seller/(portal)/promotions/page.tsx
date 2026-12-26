import { Ads, Coupons } from "@/components/work/lists";
import { Head, Tabs } from "@/components/work/ui";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Coupons and ads" };
export default async function Promotions({ searchParams }: { searchParams: Promise<{ show?: string }> }) { const { show = "" } = await searchParams; const { db, seller } = await requireSeller(); const { data } = show === "ads" ? await db.from("products").select("id,name").eq("seller_id", seller.id).eq("approval_status", "approved").eq("is_active", true).order("name") : { data: null };
  return <><Head title="Coupons and ads" /><Tabs base="/seller/promotions" now={show} tabs={[["", "Coupons"], ["ads", "Sponsored products"]]} />{show === "ads" ? <Ads db={db} seller={seller.id} products={(data ?? []).map(p => [p.id, p.name])} /> : <><p className="mb-4 max-w-[64ch] text-slate">Your coupons work on your own products. The discount comes out of your sales.</p><Coupons db={db} seller={seller.id} /></>}</>; }
