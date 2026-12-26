import { Ledger } from "@/components/work/ledger";
import { Head } from "@/components/work/ui";
import { requireSeller } from "@/lib/viewer";
export const metadata = { title: "Payouts" };
export default async function Finance() { const { db, seller } = await requireSeller(); return <><Head title="Payouts" lead={`Your commission is ${seller.commission_bps / 100}% of the selling price. Money from a sale is ready once the customer's return window closes.`} /><Ledger db={db} seller={seller.id} /></>; }
