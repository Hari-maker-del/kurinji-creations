import Link from "next/link";
import { brand } from "@/lib/brand";
import { JsonLd } from "./json-ld";

export function Breadcrumbs({ trail }: { trail: { name: string; href: string }[] }) {
  const all = [{ name: "Home", href: "/" }, ...trail];
  return <>
    <nav aria-label="Breadcrumb"><ol className="rail !gap-0 text-[.95rem] text-slate lg:mx-0 lg:px-0">
      {all.map((t, i) => <li key={t.href} className="flex items-center whitespace-nowrap">{i > 0 && <span aria-hidden className="px-2 text-silver">/</span>}{i === all.length - 1 ? <span aria-current="page" className="tap">{t.name}</span> : <Link href={t.href} className="tap !min-w-0 hover:underline">{t.name}</Link>}</li>)}
    </ol></nav>
    <JsonLd data={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: all.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: `${brand.siteUrl}${t.href}` })) }} />
  </>;
}
