import { QuestionsList, ReviewsList } from "@/components/work/lists";
import { Head, Tabs } from "@/components/work/ui";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Questions and reviews" };
export default async function Questions({ searchParams }: { searchParams: Promise<{ show?: string }> }) { const { show = "" } = await searchParams; const { db, seller } = await requireSeller(); const { data } = await db.from("products").select("id").eq("seller_id", seller.id).order("sold_count", { ascending: false }).limit(200); const ids = (data ?? []).map(p => p.id);
  return <><Head title="Questions and reviews" /><Tabs base="/seller/questions" now={show} tabs={[["", "Questions"], ["reviews", "Reviews"]]} />{show === "reviews" ? <ReviewsList db={db} productIds={ids} staff={false} /> : <QuestionsList db={db} productIds={ids} staff={false} />}</>; }
