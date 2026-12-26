import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Listing } from "@/components/listing";
import { getCategories } from "@/lib/catalog";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const find = async (slug: string) => { const all = await getCategories(); const category = all.find(c => c.slug === slug); return { all, category, parent: all.find(c => c.id === category?.parent_id) }; };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { category } = await find((await params).slug);
  if (!category) return { title: "Category not found" };
  return { title: `${category.name} online`, description: category.description ?? `Shop ${category.name.toLowerCase()} from Kurinji Creations and independent Indian makers. Delivered across India.`, alternates: { canonical: `/category/${category.slug}` }, robots: Object.keys(await searchParams).length ? { index: false, follow: true } : undefined };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { all, category, parent } = await find((await params).slug);
  if (!category) notFound();
  const nearby = all.filter(c => c.parent_id === (parent ? parent.id : category.id));
  return (
    <div className="wrap pt-3 lg:pt-6">
      <Breadcrumbs trail={[...(parent ? [{ name: parent.name, href: `/category/${parent.slug}` }] : []), { name: category.name, href: `/category/${category.slug}` }]} />
      <h1>{category.name}</h1>
      {category.description && <p className="mt-2 max-w-[65ch] text-slate">{category.description}</p>}
      {nearby.length > 0 && <nav aria-label="Related categories" className="rail my-4 lg:mx-0 lg:mb-8 lg:flex-wrap lg:px-0">{nearby.map(c => <Link key={c.id} href={`/category/${c.slug}`} className="chip" aria-current={c.id === category.id ? "page" : undefined}>{c.name}</Link>)}</nav>}
      <Listing params={await searchParams} fixed={{ category: category.slug }} path={`/category/${category.slug}`} sponsoredIn={category.slug} />
    </div>
  );
}
