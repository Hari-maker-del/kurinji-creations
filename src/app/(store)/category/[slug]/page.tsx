import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Listing } from "@/components/catalog/Listing";
import { getCategoryBySlug, NEW_ARRIVALS_SLUG } from "@/lib/catalog";
import { parseListingParams, type RawParams } from "@/lib/listing-params";
import { SITE_URL } from "@/lib/env";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<RawParams> };

async function resolveCategory(slug: string) {
  if (slug === NEW_ARRIVALS_SLUG) {
    return { name: "New Arrivals", description: "The latest pieces to join the Kurinji Creations collection.", seoTitle: null, seoDescription: null };
  }
  return getCategoryBySlug(slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const category = await resolveCategory(slug);
  if (!category) return { title: "Category not found" };
  return {
    title: category.seoTitle || category.name,
    description: category.seoDescription || category.description || `Shop ${category.name.toLowerCase()} from Kurinji Creations.`,
    alternates: { canonical: `/category/${slug}` },
  };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const category = await resolveCategory(slug);
  if (!category) notFound();
  const filters = parseListingParams(query);
  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Shop", item: `${SITE_URL}/shop` },
      { "@type": "ListItem", position: 3, name: category.name, item: `${SITE_URL}/category/${slug}` },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs).replace(/</g, "\\u003c") }} />
      <header className="ui-page-head ui-container">
        <ol className="ui-crumbs">
          <li><Link href="/">Home</Link></li>
          <li><Link href="/shop">Shop</Link></li>
          <li aria-current="page">{category.name}</li>
        </ol>
        <h1 className="ui-display ui-h1">{category.name}</h1>
        {category.description && <p className="ui-lede" style={{ margin: 0 }}>{category.description}</p>}
      </header>
      <Listing basePath={`/category/${slug}`} params={query} filters={filters} fixedCategory={slug} />
    </>
  );
}
