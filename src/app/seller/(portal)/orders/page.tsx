import { SellerOrders, type SellerOrder } from "@/components/work/orders";
import { Empty, Head, Tabs } from "@/components/work/ui";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Orders" };
const sets: Record<string, string[] | null> = { "": ["confirmed", "processing"], packed: ["packed", "ready_for_dispatch"], shipped: ["shipped", "out_for_delivery"], delivered: ["delivered"], cancelled: ["cancelled"], all: null };
export default async function Orders({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show = "" } = await searchParams; const { db, seller } = await requireSeller(); const set = show in sets ? sets[show] : sets[""];
  const [{ data, error }, { data: warehouses }] = await Promise.all([db.rpc("seller_orders", { p_status: set, p_limit: 100 }), db.from("warehouses").select("id,name").eq("seller_id", seller.id).eq("is_active", true).order("created_at")]);
  const orders = (data ?? []) as SellerOrder[];
  return <><Head title="Orders" /><Tabs base="/seller/orders" now={show} tabs={[["", "To pack"], ["packed", "To ship"], ["shipped", "On the way"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["all", "All"]]} />{error && <p className="note note-bad">Orders could not be loaded. Reload the page.</p>}{orders.length ? <SellerOrders orders={orders} warehouses={warehouses ?? []} /> : <Empty>{show === "" ? "Nothing to pack. New orders appear here." : "No orders here."}</Empty>}</>;
}
