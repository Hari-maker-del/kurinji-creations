import { notFound } from "next/navigation";
import type { SellerOrder } from "@/components/work/orders";
import { PackingSlip } from "@/components/work/packing-slip";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Packing slip" };
export default async function Slip({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { db, seller } = await requireSeller(); const [{ data }, { data: from }] = await Promise.all([db.rpc("seller_orders", { p_status: null, p_limit: 200 }), db.from("warehouses").select("address,pincode").eq("seller_id", seller.id).order("created_at").limit(1).maybeSingle()]);
  const order = (data as SellerOrder[] | null)?.find(x => x.order_id === id); if (!order) notFound();
  return <PackingSlip order={order} seller={seller.business_name} from={from} back="/seller/orders" />;
}
