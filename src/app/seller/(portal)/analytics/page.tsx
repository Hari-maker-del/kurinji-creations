import { getReport, ReportView } from "@/components/work/report";
import { Head } from "@/components/work/ui";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Reports" };
export default async function Analytics({ searchParams }: { searchParams: Promise<{ days?: string }> }) { const n = Number((await searchParams).days); const days = [7, 30, 90].includes(n) ? n : 30; const { db, seller } = await requireSeller(); const [report, before] = await Promise.all([getReport(db, days, seller.id), getReport(db, days, seller.id, true)]); return <><Head title="Reports" /><ReportView report={report} before={before} days={days} base="/seller/analytics" productBase="/seller/products" /></>; }
