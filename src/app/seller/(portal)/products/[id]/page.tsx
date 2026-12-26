import { EditorPage } from "@/components/work/product-pages";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Edit product" };
export default async function Edit({ params }: { params: Promise<{ id: string }> }) { const { db, seller } = await requireSeller(); return <EditorPage db={db} id={(await params).id} staff={false} sellerId={seller.id} base="/seller/products" />; }
