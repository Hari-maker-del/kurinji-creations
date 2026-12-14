"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import type { FilterFacets } from "@/lib/catalog";
import { PRICE_RANGES } from "@/lib/listing-params";

type Props = {
  facets: FilterFacets;
  categories: { slug: string; name: string }[];
  activeCategory: string | null;
  /** When true, category links set ?category= (on /shop); otherwise they navigate to /category/[slug]. */
  categoryAsParam: boolean;
  activeCount: number;
};

function Options({ name, values, selected, onToggle }: { name: string; values: string[]; selected: string[]; onToggle: (value: string) => void }) {
  return (
    <div className="ui-filters__options">
      {values.map((value) => (
        <label key={value} className="ui-check">
          <input type="checkbox" name={name} value={value} checked={selected.includes(value)} onChange={() => onToggle(value)} />
          <span>{value}</span>
        </label>
      ))}
    </div>
  );
}

function Filters({ facets, categories, activeCategory, categoryAsParam, onNavigate }: Omit<Props, "activeCount"> & { onNavigate?: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function update(mutator: (search: URLSearchParams) => void, path = pathname) {
    const search = new URLSearchParams(params.toString());
    mutator(search);
    search.delete("page");
    const query = search.toString();
    router.push(`${path}${query ? `?${query}` : ""}`, { scroll: false });
    onNavigate?.();
  }

  const selected = (key: string) => (params.get(key) ?? "").split(",").filter(Boolean);
  const toggle = (key: string) => (value: string) =>
    update((search) => {
      const current = selected(key);
      const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
      if (next.length) search.set(key, next.join(","));
      else search.delete(key);
    });

  return (
    <>
      {categories.length > 0 && (
        <details className="ui-filters__group" open>
          <summary>Category</summary>
          <div className="ui-filters__options">
            {categoryAsParam ? (
              <>
                <button type="button" className="ui-textbtn" style={{ textAlign: "left", color: activeCategory ? undefined : "var(--c-gold-deep)" }} onClick={() => update((s) => s.delete("category"))}>
                  All jewellery
                </button>
                {categories.map((category) => (
                  <button
                    key={category.slug}
                    type="button"
                    className="ui-textbtn"
                    aria-current={category.slug === activeCategory}
                    style={{ textAlign: "left", color: category.slug === activeCategory ? "var(--c-gold-deep)" : undefined, fontWeight: category.slug === activeCategory ? 600 : undefined }}
                    onClick={() => update((s) => s.set("category", category.slug))}
                  >
                    {category.name}
                  </button>
                ))}
              </>
            ) : (
              <>
                <Link href="/shop">All jewellery</Link>
                {categories.map((category) => (
                  <Link key={category.slug} href={`/category/${category.slug}`} aria-current={category.slug === activeCategory}>
                    {category.name}
                  </Link>
                ))}
              </>
            )}
          </div>
        </details>
      )}
      <details className="ui-filters__group" open>
        <summary>Price</summary>
        <div className="ui-filters__options">
          {PRICE_RANGES.map((range) => (
            <label key={range.value} className="ui-check">
              <input
                type="radio"
                name="price"
                checked={params.get("price") === range.value}
                onChange={() => update((s) => s.set("price", range.value))}
              />
              <span>{range.label}</span>
            </label>
          ))}
          {params.get("price") && (
            <button type="button" className="ui-textbtn" style={{ justifySelf: "start" }} onClick={() => update((s) => s.delete("price"))}>
              Any price
            </button>
          )}
        </div>
      </details>
      {facets.materials.length > 0 && (
        <details className="ui-filters__group" open={selected("material").length > 0}>
          <summary>Material</summary>
          <Options name="material" values={facets.materials} selected={selected("material")} onToggle={toggle("material")} />
        </details>
      )}
      {facets.colours.length > 0 && (
        <details className="ui-filters__group" open={selected("colour").length > 0}>
          <summary>Colour</summary>
          <Options name="colour" values={facets.colours} selected={selected("colour")} onToggle={toggle("colour")} />
        </details>
      )}
      {facets.occasions.length > 0 && (
        <details className="ui-filters__group" open={selected("occasion").length > 0}>
          <summary>Occasion</summary>
          <Options name="occasion" values={facets.occasions} selected={selected("occasion")} onToggle={toggle("occasion")} />
        </details>
      )}
      <div className="ui-filters__group">
        <label className="ui-check">
          <input type="checkbox" checked={params.get("stock") === "1"} onChange={(e) => update((s) => (e.target.checked ? s.set("stock", "1") : s.delete("stock")))} />
          <span>In stock only</span>
        </label>
      </div>
    </>
  );
}

export function FilterSidebar(props: Props) {
  return (
    <aside className="ui-filters ui-filters--desktop" aria-label="Filters">
      <Filters {...props} />
    </aside>
  );
}

export function FilterDrawerButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="ui-btn ui-btn--outline ui-btn--sm ui-filters-toggle" onClick={() => setOpen(true)}>
        <SlidersHorizontal size={15} /> Filters{props.activeCount > 0 ? ` (${props.activeCount})` : ""}
      </button>
      {open && (
        <>
          <div className="ui-overlay" onClick={() => setOpen(false)} />
          <div className="ui-drawer ui-drawer--left" role="dialog" aria-modal="true" aria-label="Filters">
            <div className="ui-drawer__head">
              <h2>Filters</h2>
              <button type="button" className="ui-icon-btn" aria-label="Close filters" onClick={() => setOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="ui-drawer__body ui-filters">
              <Filters {...props} />
            </div>
            <div className="ui-drawer__foot">
              <button type="button" className="ui-btn ui-btn--block" onClick={() => setOpen(false)}>Show results</button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
