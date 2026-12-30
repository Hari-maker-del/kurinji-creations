import type { Metadata } from "next";
import Link from "next/link";
import { WorkShell } from "@/components/work/shell";
import { StoreProvider } from "@/components/store-provider";
import { Logo } from "@/components/shell/logo";
import { requireViewer } from "@/lib/viewer";
export const metadata: Metadata = { title: { default: "Store admin", template: "%s | Store admin" }, robots: { index: false } };
export const dynamic = "force-dynamic";
export type Counts = Record<"sellers_pending" | "products_pending" | "returns_open" | "refunds_open" | "tickets_open" | "reviews_held" | "to_ship" | "ads_pending" | "customers" | "sellers" | "low_stock", number>;
export default async function Admin({ children }: { children: React.ReactNode }) {
  const v = await requireViewer("/admin");
  if (!v.permissions.length) return <main className="wrap max-w-[620px] py-10"><Logo /><h1 className="mt-8">This area is for store staff</h1><p className="mt-2 break-words">You are signed in as {v.user.email ?? v.user.phone}, which has no admin access. Sign in with a staff account, or ask the store owner to give this one a role.</p><div className="mt-5 flex flex-wrap gap-3"><Link className="btn btn-main" href="/admin/login">Admin sign-in</Link><Link className="btn btn-line" href="/">Go to the store</Link></div></main>;
  const [{ data }, { data: owner }] = await Promise.all([v.db.rpc("admin_counts"), v.db.from("store_admins").select("user_id").eq("user_id", v.user.id).maybeSingle()]); const n = (data ?? {}) as Partial<Counts>;
  const all: [string, string, string, string, number?][] = [
    ["Today", "", "/admin", "Overview"], ["Today", "orders logistics", "/admin/orders", "Orders", n.to_ship], ["Today", "orders", "/admin/returns", "Returns", n.returns_open], ["Today", "finance", "/admin/refunds", "Refunds", n.refunds_open], ["Today", "support", "/admin/support", "Support requests", n.tickets_open],
    ["Catalogue", "catalogue", "/admin/products", "Products", n.products_pending], ["Catalogue", "catalogue", "/admin/categories", "Categories and brands"], ["Catalogue", "catalogue logistics", "/admin/inventory", "Stock"], ["Catalogue", "support", "/admin/reviews", "Reviews and questions", n.reviews_held],
    ["People", "sellers", "/admin/sellers", "Sellers", n.sellers_pending], ["People", "customers", "/admin/customers", "Customers"], ["People", "*", "/admin/staff", "Staff"],
    ["Store", "marketing", "/admin/home", "Home page"], ["Store", "marketing", "/admin/pages", "Pages and text"], ["Store", "marketing", "/admin/promotions", "Coupons and ads", n.ads_pending], ["Store", "logistics", "/admin/delivery", "Delivery areas"], ["Store", "finance", "/admin/settings", "Charges and rules"],
    ["Reports", "analytics", "/admin/analytics", "Sales and searches"], ["Reports", "finance", "/admin/finance", "Payouts"], ["Reports", "analytics", "/admin/audit", "Activity record"], ...(owner ? [["Reports", "*", "/admin/store", "Earlier admin"] as [string, string, string, string]] : [])];
  const mine = all.filter(l => !l[1] || l[1].split(" ").some(v.can)); const groups = [...new Set(mine.map(l => l[0]))].map(title => ({ title, links: mine.filter(l => l[0] === title).map(([, , href, label, count]) => ({ href, label, count })) }));
  const quick = [["/admin", "Home"], ["/admin/orders", "Orders"], ["/admin/products", "Products"], ["/admin/support", "Support"], ["/admin/refunds", "Refunds"], ["/admin/delivery", "Delivery"]].filter(([href]) => mine.some(l => l[2] === href)).slice(0, 4).map(([href, label]) => ({ href, label }));
  return <StoreProvider><WorkShell title="Store admin" home="/admin" groups={groups} quick={quick} account={{ who: v.name || v.user.email || v.user.phone || "", href: "/admin/account" }}>{children}</WorkShell></StoreProvider>;
}
