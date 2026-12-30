import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { PageText } from "@/components/page-text";
import { StillStuck } from "@/components/still-stuck";
import { getPage } from "@/lib/catalog";
import { builtIn } from "@/lib/pages";
type Props = { params: Promise<{ topic: string }> };
export const revalidate = 60;
export const generateStaticParams = () => Object.keys(builtIn).filter(s => s !== "about").map(topic => ({ topic }));
const find = async (slug: string) => (slug === "about" ? null : getPage(slug));
export async function generateMetadata({ params }: Props): Promise<Metadata> { const t = await find((await params).topic); return t ? { title: t.title, description: t.summary || undefined, alternates: { canonical: `/help/${t.slug}` } } : {}; }
export default async function Topic({ params }: Props) {
  const t = await find((await params).topic); if (!t) notFound();
  return <div className="wrap max-w-[860px] pt-4"><Breadcrumbs trail={[{ name: "Help", href: "/help" }, { name: t.title, href: `/help/${t.slug}` }]} /><h1 className="mt-2">{t.title}</h1><div className="prose mt-4"><PageText text={t.body} /></div><StillStuck /></div>;
}
