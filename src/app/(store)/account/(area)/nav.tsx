"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { useStore } from "@/components/store-provider";
import { createClient } from "@/lib/supabase/client";

export const accountLinks = [["/account/orders", "Orders", "Track, cancel, return or buy again"], ["/account/addresses", "Addresses", "Where we deliver"], ["/account/rewards", "Rewards", "Points, tier and referrals"], ["/account/notifications", "Notifications", "Updates and what we email you"], ["/account/reviews", "Reviews and questions", "What you have written"], ["/account/support", "Support", "Ask us anything"], ["/account/security", "Profile and security", "Name, mobile, password, delete account"]] as const;

export function SignOut() {
  const router = useRouter(); const { toast } = useStore();
  return <button type="button" className="tap link" onClick={async () => { await createClient().auth.signOut({ scope: "local" }); toast("Signed out"); router.push("/"); router.refresh(); }}>Sign out</button>;
}
export function AccountNav({ staff, seller }: { staff: boolean; seller: boolean }) {
  const path = usePathname();
  return <>
    {path !== "/account" && <Link href={path.split("/").length > 3 ? path.split("/").slice(0, 3).join("/") : "/account"} className="tap no-print mb-1 gap-1 text-slate lg:hidden"><ChevronLeft size={18} aria-hidden />{path.split("/").length > 3 ? "Back" : "Account"}</Link>}
    <nav aria-label="Account" className="no-print hidden lg:block"><ul className="sticky top-[150px]">{[["/account", "Overview"], ...accountLinks].map(([href, label]) => <li key={href}><Link href={href} aria-current={path === href || (href !== "/account" && path.startsWith(href)) ? "page" : undefined} className="tap w-full border-l-[3px] border-transparent pl-4 hover:text-sapphire aria-[current]:border-sapphire aria-[current]:font-semibold">{label}</Link></li>)}
      {seller && <li><Link href="/seller" className="tap w-full border-l-[3px] border-transparent pl-4 hover:text-sapphire">Seller portal</Link></li>}{staff && <li><Link href="/admin" className="tap w-full border-l-[3px] border-transparent pl-4 hover:text-sapphire">Store admin</Link></li>}<li className="pl-[19px]"><SignOut /></li></ul></nav>
  </>;
}
