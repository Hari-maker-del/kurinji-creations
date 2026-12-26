import type { Metadata } from "next";
import Link from "next/link";
import { Bell, ChevronRight, Gift, MapPin, MessageCircle, Package, ShieldCheck, Star, type LucideIcon } from "lucide-react";
import { ForYou } from "@/components/for-you";
import { OrderList, orderColumns, type OrderRow } from "@/components/order/list";
import { requireViewer } from "@/lib/viewer";
import { accountLinks } from "./links";
import { SignOut } from "./nav";
export const metadata: Metadata = { title: "Your account" };
const icons: Record<string, LucideIcon> = { "/account/orders": Package, "/account/addresses": MapPin, "/account/rewards": Gift, "/account/notifications": Bell, "/account/reviews": Star, "/account/support": MessageCircle, "/account/security": ShieldCheck };
export default async function Account() {
  const v = await requireViewer("/account");
  const { data } = await v.db.from("store_orders").select(orderColumns).eq("user_id", v.user.id).order("created_at", { ascending: false }).limit(2);
  const orders = (data ?? []) as unknown as OrderRow[];
  return <>
    <h1>{v.name ? `Hello, ${v.name.split(" ")[0]}` : "Your account"}</h1>
    {!v.user.phone_confirmed_at && <p className="note mt-4">Add your mobile number to see past guest orders and use reward points. <Link href="/account/security" className="link">Add it now</Link></p>}
    {orders.length > 0 && <section className="mt-6"><div className="flex items-center justify-between"><h2>Recent orders</h2><Link href="/account/orders" className="tap link">All orders</Link></div><OrderList orders={orders} /></section>}
    <ul className="mt-6 border-t sm:grid sm:grid-cols-2 sm:gap-x-10 lg:hidden">{accountLinks.map(([href, label, detail]) => { const Icon = icons[href]; return <li key={href} className="border-b"><Link href={href} className="flex min-h-[68px] items-center gap-4 py-2.5"><span className="petal grid w-10 shrink-0 place-items-center !bg-petal pt-1.5 text-sapphire-deep"><Icon size={18} aria-hidden /></span><span className="min-w-0 flex-1"><span className="block font-semibold">{label}</span><span className="text-slate">{detail}</span></span><ChevronRight size={20} className="text-slate" aria-hidden /></Link></li>; })}</ul>
    <div className="mt-6 flex flex-wrap gap-3 lg:hidden">{v.seller ? <Link href="/seller" className="btn btn-line">Seller portal</Link> : <Link href="/sell" className="btn btn-line">Sell with us</Link>}{v.permissions.length > 0 && <Link href="/admin" className="btn btn-line">Store admin</Link>}<SignOut /></div>
    <div className="mt-10 grid gap-10"><ForYou /></div>
  </>;
}
