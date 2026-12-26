import { WorkShell } from "@/components/work/shell";
import { requireSeller } from "@/lib/viewer";
export default async function Portal({ children }: { children: React.ReactNode }) {
  const v = await requireSeller();
  const [{ count: pack }, { count: returns }] = await Promise.all([v.db.from("store_order_items").select("id", { count: "exact", head: true }).eq("seller_id", v.seller.id).in("status", ["confirmed", "processing", "packed", "ready_for_dispatch"]), v.db.from("return_requests").select("id", { count: "exact", head: true }).eq("seller_id", v.seller.id).in("status", ["requested", "approved", "picked_up"])]);
  return <WorkShell title={v.seller.business_name} home="/seller/dashboard" quick={[{ href: "/seller/dashboard", label: "Home" }, { href: "/seller/orders", label: "Orders" }, { href: "/seller/products", label: "Products" }, { href: "/seller/inventory", label: "Stock" }]} groups={[
    { title: "Sell", links: [{ href: "/seller/dashboard", label: "Home" }, { href: "/seller/orders", label: "Orders", count: pack ?? 0 }, { href: "/seller/returns", label: "Returns", count: returns ?? 0 }, { href: "/seller/products", label: "Products" }, { href: "/seller/inventory", label: "Stock" }] },
    { title: "Grow", links: [{ href: "/seller/promotions", label: "Coupons and ads" }, { href: "/seller/questions", label: "Questions and reviews" }, { href: "/seller/analytics", label: "Reports" }] },
    { title: "Business", links: [{ href: "/seller/finance", label: "Payouts" }, { href: "/seller/settings", label: "Shop settings" }] }]}>{children}</WorkShell>;
}
