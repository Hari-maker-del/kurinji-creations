"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Heart, House, LayoutGrid, ShoppingBag, User as UserIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { CategoryNode } from "@/lib/types";
import type { Announcement } from "@/lib/catalog";
import { useStore } from "../store-provider";
import { Logo } from "./logo";
import { SearchBox } from "./search";

/** The badge gives a small jump when the number changes, so adding something is felt even if the message is missed. */
function Count({ n }: { n: number }) {
  const was = useRef(n);
  const jump = was.current !== n;
  if (n <= 0) return null;
  return <span key={n} className={`absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-sapphire px-1 text-[.8rem] font-semibold leading-none text-white ${jump ? "pop" : ""}`}>{n > 99 ? "99+" : n}</span>;
}

function useUnread() {
  const { user } = useStore();
  const [unread, setUnread] = useState(0);
  const path = usePathname();
  useEffect(() => {
    if (!user) { setUnread(0); return; }
    void (async () => { const { count } = await createClient().from("notifications").select("id", { count: "exact", head: true }).is("read_at", null); setUnread(count ?? 0); })();
  }, [user, path]);
  return unread;
}

export function Header({ categories, announcement, photoSearch }: { categories: CategoryNode[]; announcement: Announcement; photoSearch: boolean }) {
  const { count, wishlist, user } = useStore();
  const unread = useUnread();
  const path = usePathname();
  const bare = path.startsWith("/checkout");
  if (bare) return <header className="border-b"><div className="wrap flex h-16 items-center justify-between"><Logo /><Link href="/cart" className="tap link">Back to bag</Link></div></header>;
  // On phones only the home page spends a whole row on the name. The tab bar holds the bag, so the header shows it only where that bar is missing.
  const home = path === "/", product = path.startsWith("/products/");
  return <>
    {announcement.text && (announcement.href?.startsWith("/")
      ? <Link href={announcement.href} className="block bg-ink px-4 py-2.5 text-center font-medium text-white">{announcement.text}</Link>
      : <p className="bg-ink px-4 py-2.5 text-center font-medium text-white">{announcement.text}</p>)}
    <header className={`${home ? "" : "one-row"} sticky top-[calc(var(--header-hide,0px)*-1)] z-40 border-b bg-paper`}>
      <div className={`wrap flex items-center lg:gap-x-6 lg:py-3 ${home ? "flex-wrap gap-x-6 pb-2.5 pt-1.5 lg:flex-nowrap" : "gap-x-2.5 py-1.5"}`}>
        <Logo short={!home} />
        <div className={`flex items-center lg:order-3 lg:ml-0 ${home ? "ml-auto" : "order-3 -mr-2.5 lg:mr-0"}`}>
          <Link href="/account/notifications" className={`icon-btn relative ${product ? "hidden lg:inline-grid" : ""}`} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}><Bell size={22} />{unread > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-paper bg-violet" />}</Link>
          <Link href="/account" className="icon-btn hidden lg:inline-grid" aria-label={user ? "Your account" : "Sign in"}><UserIcon size={22} /></Link>
          <Link href="/wishlist" className="icon-btn relative hidden lg:inline-grid" aria-label={`Wishlist, ${wishlist.length} saved`}><Heart size={22} /><Count n={wishlist.length} /></Link>
          <Link href="/cart" className={`icon-btn relative ${product ? "" : "hidden lg:inline-grid"}`} aria-label={`Bag, ${count} items`}><ShoppingBag size={22} /><Count n={count} /></Link>
        </div>
        <div className={`min-w-0 lg:order-2 lg:mt-0 lg:flex-1 ${home ? "mt-1 w-full" : "order-2 flex-1"}`}><SearchBox photoSearch={photoSearch} short={!home} /></div>
      </div>
      <nav aria-label="Categories" className="hidden border-t lg:block">
        <ul className="wrap relative flex gap-7">
          {categories.map(c => (
            <li key={c.id} className="group">
              <Link href={`/category/${c.slug}`} aria-current={path === `/category/${c.slug}` ? "page" : undefined} className="tap border-b-2 border-transparent font-medium hover:border-sapphire aria-[current]:border-sapphire">{c.name}</Link>
              {c.children.length > 0 && <div className="invisible absolute inset-x-0 top-full z-50 bg-paper px-[var(--gutter)] opacity-0 shadow-lift transition-opacity delay-75 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                <ul className="grid grid-cols-4 gap-x-8 py-6">{c.children.map(s => <li key={s.id}><Link href={`/category/${s.slug}`} className="tap hover:text-sapphire hover:underline">{s.name}</Link></li>)}</ul>
              </div>}
            </li>
          ))}
          <li className="ml-auto"><Link href="/shop?deals=1&sort=discount" className="tap font-medium text-sapphire">Offers</Link></li>
        </ul>
      </nav>
    </header>
  </>;
}

export function BottomNav() {
  const path = usePathname();
  const { count, wishlist } = useStore();
  if (path.startsWith("/checkout") || path.startsWith("/products/")) return null;
  const tabs = [
    { href: "/", label: "Home", icon: House, on: path === "/" },
    { href: "/categories", label: "Shop", icon: LayoutGrid, on: path === "/categories" || path.startsWith("/category") || path.startsWith("/shop") },
    { href: "/wishlist", label: "Wishlist", icon: Heart, on: path.startsWith("/wishlist"), n: wishlist.length },
    { href: "/cart", label: "Bag", icon: ShoppingBag, on: path === "/cart", n: count },
    { href: "/account", label: "Account", icon: UserIcon, on: path.startsWith("/account") || path === "/login" },
  ];
  return (
    <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-40 border-t bg-paper shadow-[0_-8px_20px_-10px_rgb(16_24_58/.22)] pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="grid grid-cols-5">
        {tabs.map(({ href, label, icon: Icon, on, n }) => (
          <li key={href}><Link href={href} aria-current={on ? "page" : undefined} className="flex h-[59px] flex-col items-center justify-center gap-0.5 text-[.86rem] text-slate aria-[current]:font-semibold aria-[current]:text-sapphire">
            <span className="relative"><Icon size={23} strokeWidth={on ? 2.3 : 1.9} aria-hidden />{n ? <Count n={n} /> : null}</span>{label}
          </Link></li>
        ))}
      </ul>
    </nav>
  );
}
