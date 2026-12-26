import { EditorPage } from "@/components/work/product-pages";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Edit product" };
export default async function Edit({ params }: { params: Promise<{ id: string }> }) { const { db } = await requirePermission("catalogue"); return <EditorPage db={db} id={(await params).id} staff sellerId="" base="/admin/products" />; }
