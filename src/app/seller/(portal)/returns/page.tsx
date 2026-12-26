import { ReturnsList } from "@/components/work/lists";
import { Head } from "@/components/work/ui";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Returns" };
export default async function Returns({ searchParams }: { searchParams: Promise<{ show?: string }> }) { const { db, seller } = await requireSeller(); return <><Head title="Returns" lead="Answer within two days. Kurinji sends the refund once you mark the item as received." /><ReturnsList db={db} seller={seller.id} base="/seller/returns" show={(await searchParams).show ?? ""} /></>; }
