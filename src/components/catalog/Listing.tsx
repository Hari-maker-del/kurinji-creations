import Link from "next/link";
import { SearchX, X } from "lucide-react";
import { ProductGrid } from "@/components/product/ProductGrid";
import { getCategories, getFilterFacets, listProducts, NEW_ARRIVALS_SLUG, type ProductFilters } from "@/lib/catalog";
import { buildQuery, PRICE_RANGES, type RawParams } from "@/lib/listing-params";
import { FilterDrawerButton, FilterSidebar } from "./FilterPanel";
import { SortSelect } from "./SortSelect";

type Props = {
  basePath: string;
  params: RawParams;
  filters: ProductFilters & { price: string };
  /** Category fixed by the route (/category/[slug]); /shop uses ?category= instead. */
  fixedCategory?: string | null;
};

function Pagination({ basePath, params, page, pageCount }: { basePath: string; params: RawParams; page: number; pageCount: number }) {
  if (pageCount <= 1) return null;
  const pages = Array.from({ length: pageCount }, (_, i) => i + 1).filter((p) => p === 1 || p === pageCount || Math.abs(p - page) <= 1);
  const href = (p: number) => `${basePath}${buildQuery(params, { page: p === 1 ? null : String(p) })}`;
  return (
    <nav className="ui-pagination" aria-label="Pagination">
      {page > 1 && <Link href={href(page - 1)} rel="prev">Previous</Link>}
      {pages.map((p, i) => (
        <span key={p} style={{ display: "contents" }}>
          {i > 0 && p - pages[i - 1] > 1 && <span aria-hidden="true">…</span>}
          {p === page ? <span aria-current="page">{p}</span> : <Link href={href(p)}>{p}</Link>}
        </span>
      ))}
      {page < pageCount && <Link href={href(page + 1)} rel="next">Next</Link>}
    </nav>
  );
}

export async function Listing({ basePath, params, filters, fixedCategory = null }: Props) {
  const category = fixedCategory ?? filters.category ?? null;
  const [listing, facets, categoriesResult] = await Promise.all([
    listProducts({ ...filters, category }),
    getFilterFacets(),
    getCategories(),
  ]);
  const { products, total, page, pageCount } = listing.data;
  const sort = filters.sort ?? (category === NEW_ARRIVALS_SLUG ? "newest" : "featured");
  const categoryLinks = [
    { slug: NEW_ARRIVALS_SLUG, name: "New Arrivals" },
    ...categoriesResult.data.map((c) => ({ slug: c.slug, name: c.name })),
  ];

  const chips: { label: string; key: string; value: string | null }[] = [];
  if (!fixedCategory && filters.category) {
    chips.push({ label: categoryLinks.find((c) => c.slug === filters.category)?.name ?? filters.category, key: "category", value: null });
  }
  if (filters.price) chips.push({ label: PRICE_RANGES.find((r) => r.value === filters.price)?.label ?? filters.price, key: "price", value: null });
  for (const [key, values] of [["material", filters.materials], ["colour", filters.colours], ["occasion", filters.occasions]] as const) {
    for (const value of values ?? []) {
      const rest = (values ?? []).filter((v) => v !== value);
      chips.push({ label: value, key, value: rest.length ? rest.join(",") : null });
    }
  }
  if (filters.inStockOnly) chips.push({ label: "In stock", key: "stock", value: null });

  const filterProps = {
    facets,
    categories: categoryLinks,
    activeCategory: category,
    categoryAsParam: !fixedCategory,
    activeCount: chips.length,
  };

  return (
    <div className="ui-container ui-listing">
      <FilterSidebar {...filterProps} />
      <div>
        <div className="ui-toolbar">
          <span aria-live="polite">
            {listing.error ? "" : `${total} ${total === 1 ? "piece" : "pieces"}`}
          </span>
          <div className="ui-toolbar__controls">
            <FilterDrawerButton {...filterProps} />
            <SortSelect value={sort} />
          </div>
        </div>
        {chips.length > 0 && (
          <div className="ui-active-filters">
            {chips.map((chip) => (
              <Link key={`${chip.key}-${chip.label}`} className="ui-chip" href={`${basePath}${buildQuery(params, { [chip.key]: chip.value, page: null })}`} aria-label={`Remove filter ${chip.label}`}>
                {chip.label} <X size={12} />
              </Link>
            ))}
            <Link className="ui-textbtn" href={`${basePath}${filters.q ? `?q=${encodeURIComponent(filters.q)}` : ""}`}>Clear all</Link>
          </div>
        )}
        {listing.error ? (
          <p className="ui-alert ui-alert--error" role="alert">{listing.error}</p>
        ) : products.length === 0 ? (
          <div className="ui-empty">
            <SearchX size={28} strokeWidth={1.4} />
            <h2>No pieces found</h2>
            <p>{chips.length ? "Try removing a filter or two to see more of the collection." : "New pieces are on their way. Please check back soon."}</p>
            <Link href="/shop" className="ui-btn ui-btn--outline">Browse all jewellery</Link>
          </div>
        ) : (
          <>
            <ProductGrid products={products} priorityCount={4} />
            <Pagination basePath={basePath} params={params} page={page} pageCount={pageCount} />
          </>
        )}
      </div>
    </div>
  );
}
