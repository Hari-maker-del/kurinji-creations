import { StockPage } from "@/components/work/stock-page";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Stock" };
export default async function Inventory({ searchParams }: { searchParams: Promise<{ show?: string; q?: string }> }) { const { db } = await requirePermission("catalogue", "logistics"); return <StockPage db={db} base="/admin/inventory" query={await searchParams} />; }
