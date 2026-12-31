import Link from "next/link";
import { ImportForm } from "@/components/work/import-form";
import { Head } from "@/components/work/ui";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Upload many products" };
export default async function Import() { const { db } = await requirePermission("catalogue"); const [{ data }, { data: house }] = await Promise.all([db.from("product_categories").select("id,name,slug").eq("is_active", true).order("name"), db.from("sellers").select("id").eq("is_house", true).single()]); return <><Link className="tap link" href="/admin/products">All products</Link><Head title="Upload many products" lead="Fill in a spreadsheet, save it as CSV and upload it here. Products are saved as drafts, so you can add photos before publishing them." /><ImportForm sellerId={house!.id} categories={data ?? []} /></>; }
