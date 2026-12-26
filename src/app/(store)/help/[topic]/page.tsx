import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { getSettings } from "@/lib/catalog";
import { contact, topics } from "@/lib/help";
type Props = { params: Promise<{ topic: string }> };
export const generateStaticParams = () => Object.keys(topics).map(topic => ({ topic }));
export async function generateMetadata({ params }: Props): Promise<Metadata> { const { topic } = await params; const t = topics[topic]; return t ? { title: t.title, description: t.summary, alternates: { canonical: `/help/${topic}` } } : {}; }
export default async function Topic({ params }: Props) {
  const t = topics[(await params).topic]; if (!t) notFound();
  return <div className="wrap max-w-[860px] pt-4"><Breadcrumbs trail={[{ name: "Help", href: "/help" }, { name: t.title, href: `/help/${(await params).topic}` }]} /><h1 className="mt-2">{t.title}</h1><div className="prose mt-4">{t.body(await getSettings())}</div>{contact}</div>;
}
