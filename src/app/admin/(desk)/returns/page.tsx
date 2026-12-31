import { ReturnsList } from "@/components/work/lists";
import { Head } from "@/components/work/ui";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Returns" };
export default async function Returns({ searchParams }: { searchParams: Promise<{ show?: string }> }) { const { db } = await requirePermission("orders"); return <><Head title="Returns" lead="Answer each request within two days." /><ReturnsList db={db} base="/admin/returns" show={(await searchParams).show ?? ""} /></>; }
