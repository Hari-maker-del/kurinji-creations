import { EditorPage } from "@/components/work/product-pages";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Add a product" };
export default async function New() { const { db, seller } = await requireSeller(); return <EditorPage db={db} id={null} staff={false} sellerId={seller.id} base="/seller/products" />; }
