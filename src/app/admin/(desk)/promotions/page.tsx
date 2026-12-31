import { Coupons } from "@/components/work/lists";
import { Head } from "@/components/work/ui";
import { requirePermission } from "@/lib/viewer";
export const metadata = { title: "Coupons" };
export default async function Promotions() { const { db } = await requirePermission("marketing"); const { data: cats } = await db.from("product_categories").select("id,name").eq("is_active", true).order("name");
  const scopes: [string, string][] = [["all", "Everything"], ...(cats ?? []).map(c => [`category:${c.id}`, `Category: ${c.name}`] as [string, string])];
  return <><Head title="Coupons" /><Coupons db={db} scopes={scopes} /></>; }
