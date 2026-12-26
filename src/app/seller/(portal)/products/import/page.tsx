import Link from "next/link";
import { ImportForm } from "@/components/work/import-form";
import { Head } from "@/components/work/ui";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Upload many products" };
export default async function Import() { const { db, seller } = await requireSeller(); const { data } = await db.from("product_categories").select("id,name,slug").eq("is_active", true).order("name"); return <><Link className="tap link" href="/seller/products">All products</Link><Head title="Upload many products" lead="Fill in a spreadsheet, save it as CSV and upload it here. Products are saved as drafts, so you can add photos before sending them for approval." /><ImportForm sellerId={seller.id} categories={data ?? []} /></>; }
