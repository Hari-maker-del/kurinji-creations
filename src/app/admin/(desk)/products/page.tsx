import Link from "next/link";
import { ProductTable, type ListQuery } from "@/components/work/product-pages";
import { Head } from "@/components/work/ui";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Products" };
export default async function Products({ searchParams }: { searchParams: Promise<ListQuery> }) { const { db } = await requirePermission("catalogue"); return <><Head title="Products"><Link href="/admin/products/import" className="btn btn-line">Upload many</Link><Link href="/admin/products/new" className="btn btn-main">Add a product</Link></Head><ProductTable db={db} base="/admin/products" query={await searchParams} /></>; }
