import { QuestionsList, ReviewsList } from "@/components/work/lists";
import { Head, Tabs } from "@/components/work/ui";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Reviews and questions" };
export default async function Reviews({ searchParams }: { searchParams: Promise<{ show?: string }> }) { const { show = "" } = await searchParams; const { db } = await requirePermission("support"); return <><Head title="Reviews and questions" /><Tabs base="/admin/reviews" now={show} tabs={[["", "To check"], ["all", "All reviews"], ["questions", "Questions"]]} />{show === "questions" ? <QuestionsList db={db} staff /> : <ReviewsList db={db} staff held={show !== "all"} />}</>; }
