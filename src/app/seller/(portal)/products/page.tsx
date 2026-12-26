import Link from "next/link";
import { ProductTable, type ListQuery } from "@/components/work/product-pages";
import { Head } from "@/components/work/ui";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Products" };
export default async function Products({ searchParams }: { searchParams: Promise<ListQuery> }) { const { db, seller } = await requireSeller(); return <><Head title="Products"><Link href="/seller/products/import" className="btn btn-line">Upload many</Link><Link href="/seller/products/new" className="btn btn-main">Add a product</Link></Head><ProductTable db={db} seller={seller.id} base="/seller/products" query={await searchParams} /></>; }
