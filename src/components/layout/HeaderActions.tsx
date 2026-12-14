"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Heart, Menu, Search, ShoppingBag, UserRound, X } from "lucide-react";
import { useStore } from "@/components/store/StoreProvider";
import { SearchOverlay } from "./SearchOverlay";

export type NavLink = { href: string; label: string };

export function MenuButton({ primary, categories, collections, help }: { primary: NavLink[]; categories: NavLink[]; collections: NavLink[]; help: NavLink[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);
  return (
    <>
      <button type="button" className="ui-icon-btn ui-header__menu" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
        <Menu size={21} strokeWidth={1.6} />
      </button>
      {open && (
        <>
          <div className="ui-overlay" onClick={() => setOpen(false)} />
          <nav className="ui-drawer ui-drawer--left" aria-label="Menu">
            <div className="ui-drawer__head">
              <h2>Menu</h2>
              <button type="button" className="ui-icon-btn" aria-label="Close menu" onClick={() => setOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="ui-drawer__body ui-mobile-nav" onClick={(event) => (event.target as HTMLElement).closest("a") && setOpen(false)}>
              {primary.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}
              {categories.length > 0 && <small>Categories</small>}
              {categories.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}
              {collections.length > 0 && <small>Collections</small>}
              {collections.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}
              <small>Your account</small>
              <Link href="/account">My account</Link>
              <Link href="/wishlist">Wishlist</Link>
              <Link href="/track-order">Track an order</Link>
              <small>Help</small>
              {help.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}
            </div>
          </nav>
        </>
      )}
    </>
  );
}

export function HeaderIcons() {
  const { cartCount, wishlist, ready } = useStore();
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.key === "k" && (event.metaKey || event.ctrlKey)) || (event.key === "/" && !/input|textarea|select/i.test((event.target as HTMLElement).tagName))) {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <button type="button" className="ui-icon-btn" aria-label="Search jewellery" onClick={() => setSearchOpen(true)}>
        <Search size={20} strokeWidth={1.6} />
      </button>
      <Link href="/account" className="ui-icon-btn ui-hide-mobile" aria-label="My account">
        <UserRound size={20} strokeWidth={1.6} />
      </Link>
      <Link href="/wishlist" className="ui-icon-btn ui-hide-mobile" aria-label={`Wishlist${ready && wishlist.length ? `, ${wishlist.length} items` : ""}`}>
        <Heart size={20} strokeWidth={1.6} />
        {ready && wishlist.length > 0 && <span className="ui-count">{wishlist.length}</span>}
      </Link>
      <Link href="/cart" className="ui-icon-btn" aria-label={`Shopping bag${ready && cartCount ? `, ${cartCount} items` : ""}`}>
        <ShoppingBag size={20} strokeWidth={1.6} />
        {ready && cartCount > 0 && <span className="ui-count">{cartCount}</span>}
      </Link>
      {searchOpen && <SearchOverlay onClose={() => setSearchOpen(false)} />}
    </>
  );
}
