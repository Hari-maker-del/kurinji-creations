import Image from "next/image";
import Link from "next/link";
import { getCategories, NEW_ARRIVALS_SLUG } from "@/lib/catalog";
import { getPublicSettings, CONTENT_PAGES } from "@/lib/site";
import { BRAND } from "@/lib/env";
import { HeaderIcons, MenuButton } from "./HeaderActions";

export async function SiteHeader() {
  const [{ data: categories }, settings] = await Promise.all([getCategories(), getPublicSettings()]);
  const productCategories = categories.filter((c) => c.kind === "category");
  const collections = categories.filter((c) => c.kind === "collection");
  const primary = [
    { href: "/shop", label: "Shop all" },
    { href: `/category/${NEW_ARRIVALS_SLUG}`, label: "New arrivals" },
  ];
  const desktop = [...primary, ...productCategories.slice(0, 4).map((c) => ({ href: `/category/${c.slug}`, label: c.name })), { href: "/about", label: "Our story" }];
  const messages = settings.announcement.enabled ? settings.announcement.messages.filter(Boolean).slice(0, 3) : [];
  return (
    <>
      <a href="#main" className="ui-skip">Skip to content</a>
      {messages.length > 0 && (
        <div className="ui-announce" role="region" aria-label="Announcements">
          {messages.map((message) => <span key={message}>{message}</span>)}
        </div>
      )}
      <header className="ui-header">
        <div className="ui-container ui-header__inner">
          <div className="ui-header__left">
            <MenuButton
              primary={[...primary, { href: "/about", label: "Our story" }]}
              categories={productCategories.map((c) => ({ href: `/category/${c.slug}`, label: c.name }))}
              collections={collections.map((c) => ({ href: `/category/${c.slug}`, label: c.name }))}
              help={CONTENT_PAGES.filter((p) => p.group === "help").map((p) => ({ href: `/${p.slug}`, label: p.title }))}
            />
            <Link href="/" className="ui-logo" aria-label={`${BRAND.name} — home`}>
              <Image src={BRAND.logo} alt={BRAND.name} width={98} height={112} priority style={{ width: "auto" }} />
            </Link>
          </div>
          <nav className="ui-nav" aria-label="Primary">
            {desktop.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}
          </nav>
          <div className="ui-header__right">
            <HeaderIcons />
          </div>
        </div>
      </header>
    </>
  );
}
