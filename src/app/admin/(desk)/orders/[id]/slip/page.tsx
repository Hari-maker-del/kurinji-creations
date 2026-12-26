import { notFound } from "next/navigation";
import { PackingSlip } from "@/components/work/packing-slip";
import { staffOrder } from "@/lib/staff-orders";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Packing slip" };
export default async function Slip({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ seller?: string }> }) { const { db } = await requirePermission("orders", "logistics"); const { id } = await params; const { seller } = await searchParams; const part = (await staffOrder(db, id))?.parts.find(p => !seller || p.seller_id === seller); if (!part) notFound(); const { data: from } = await db.from("warehouses").select("address,pincode").eq("seller_id", part.seller_id!).order("created_at").limit(1).maybeSingle(); return <PackingSlip order={part} seller={part.seller_name!} from={from} back={`/admin/orders/${id}`} />; }
