import { Fragment } from "react";
import Link from "next/link";
import { PackageSearch } from "lucide-react";
import { CategoryArt } from "./category-art";
import { rpc, searchProducts } from "@/lib/catalog";
import { pageSize, parseFilters } from "@/lib/filters";
import { plural } from "@/lib/format";
import type { ProductCard as Product } from "@/lib/types";
import { Filters } from "./filters";
import { PetalIcon } from "./petals";
import { ProductCard } from "./product-card";
import { publicClient } from "@/lib/supabase/public";

type Params = Record<string, string | string[] | undefined>;

export async function Listing({ params, fixed = {}, path, sponsoredIn }: { params: Params; fixed?: Record<string, unknown>; path: string; sponsoredIn?: string | null }) {
  const { filters, page } = parseFilters(params, fixed);
  const wantAds = page === 1 && filters.sort === "relevance" && sponsoredIn !== undefined;
  const [result, ads] = await Promise.all([searchProducts(filters), wantAds ? rpc<Product[]>("sponsored", { p_category: sponsoredIn }, []) : []]);
  const q = filters.q as string | undefined;
  if (q && page === 1) await publicClient()?.rpc("log_search", { p_term: q, p_results: result.total });
  const list = params.view === "list";
  const pages = Math.ceil(result.total / pageSize);
  const link = (n: number) => {
    const next = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === "string" && k !== "page" ? [[k, v]] : [])));
    if (n > 1) next.set("page", String(n));
    return `${path}${next.size ? `?${next}` : ""}`;
  };
  const narrowed = Object.keys(params).some(k => !["sort", "view", "page", "q"].includes(k) && params[k]);
  const adIds = new Set(ads.map(a => a.id));
  const items: Product[] = [...ads, ...result.items.filter(p => !adIds.has(p.id))];

  return (
    <div className={result.total || q || narrowed ? "lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-10" : ""}>
      <Filters facets={result.facets} total={result.total} path={path} />
      <div className="min-w-0">
        <p className={`mb-4 hidden text-slate ${items.length ? "lg:block" : ""}`} aria-live="polite">{plural(result.total, "product")}</p>
        {items.length === 0 && !q && !narrowed ? (
          <div className="grid justify-items-center gap-3 py-10 text-center lg:col-span-2">
            <span className="petal-block w-28"><span className="petal grid place-items-center !bg-petal pt-3"><CategoryArt slug={path.split("/").pop()!} className="w-16" /></span></span>
            <h2>Nothing here yet</h2>
            <p className="max-w-[42ch] text-slate">New pieces are added as makers list them. Have a look at the other categories.</p>
            <Link href="/categories" className="btn btn-main mt-2">See all categories</Link>
          </div>
        ) : items.length === 0 ? (
          <div className="grid justify-items-center gap-3 py-14 text-center">
            <PetalIcon icon={PackageSearch} />
            <h2>{q ? `No products match “${q}”` : "No products match these filters"}</h2>
            <p className="max-w-[42ch] text-slate">{q ? "Check the spelling, or try a shorter word such as “earrings”." : "Remove a filter to see more."}</p>
            <Link href={path === "/shop" ? "/shop" : path} className="btn btn-line mt-2">{q ? "Browse everything" : "Clear filters"}</Link>
          </div>
        ) : (
          <div className={list ? "grid gap-6 xl:grid-cols-2" : "grid-products lg:!grid-cols-3 xl:!grid-cols-4"}>
            {items.map((p, i) => <ProductCard key={p.id} product={p} list={list} priority={i < 4} />)}
          </div>
        )}
        {pages > 1 && <nav aria-label="Pages" className="mt-12 flex flex-wrap justify-center gap-2">
          {page > 1 && <Link className="chip" rel="prev" href={link(page - 1)}>Previous</Link>}
          {[...new Set([1, page - 1, page, page + 1, pages])].filter(n => n >= 1 && n <= pages).map((n, i, all) => <Fragment key={n}>
            {i > 0 && n - all[i - 1] > 1 && <span className="self-center">…</span>}
            <Link className="chip min-w-11 justify-center" href={link(n)} aria-current={n === page ? "page" : undefined} aria-label={`Page ${n}`}>{n}</Link>
          </Fragment>)}
          {page < pages && <Link className="chip" rel="next" href={link(page + 1)}>Next</Link>}
        </nav>}
      </div>
    </div>
  );
}
