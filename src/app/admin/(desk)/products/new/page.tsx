import { EditorPage } from "@/components/work/product-pages";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Add a product" };
export default async function New() { const { db } = await requirePermission("catalogue"); const { data } = await db.from("sellers").select("id").eq("is_house", true).single(); return <EditorPage db={db} id={null} staff sellerId={data!.id} base="/admin/products" />; }
