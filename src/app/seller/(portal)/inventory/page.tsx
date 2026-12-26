import { StockPage } from "@/components/work/stock-page";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Stock" };
export default async function Inventory({ searchParams }: { searchParams: Promise<{ show?: string; q?: string }> }) { const { db, seller } = await requireSeller(); return <StockPage db={db} seller={seller.id} base="/seller/inventory" query={await searchParams} />; }
