import { getReport, ReportView } from "@/components/work/report";
import { Head } from "@/components/work/ui";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Reports" };
export default async function Analytics({ searchParams }: { searchParams: Promise<{ days?: string }> }) { const n = Number((await searchParams).days); const days = [7, 30, 90].includes(n) ? n : 30; const { db, seller } = await requireSeller(); return <><Head title="Reports" /><ReportView report={await getReport(db, days, seller.id)} days={days} base="/seller/analytics" productBase="/seller/products" /></>; }
