import type { ProductFilters, SortKey } from "@/lib/catalog";

/** URL search params <-> catalogue filters. Shared by /shop, /category and /search. */
export type RawParams = Record<string, string | string[] | undefined>;

const SORTS: SortKey[] = ["featured", "newest", "price_asc", "price_desc", "best_selling"];

export const PRICE_RANGES: { value: string; label: string; min: number | null; max: number | null }[] = [
  { value: "0-500", label: "Under ₹500", min: null, max: 500 },
  { value: "500-1000", label: "₹500 – ₹1,000", min: 500, max: 1000 },
  { value: "1000-2000", label: "₹1,000 – ₹2,000", min: 1000, max: 2000 },
  { value: "2000-5000", label: "₹2,000 – ₹5,000", min: 2000, max: 5000 },
  { value: "5000-", label: "₹5,000 & above", min: 5000, max: null },
];

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function list(value: string | string[] | undefined): string[] {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  return [...new Set(values.flatMap((v) => v.split(",")).map((v) => v.trim()).filter(Boolean))].slice(0, 12).map((v) => v.slice(0, 60));
}

export function parseListingParams(params: RawParams): ProductFilters & { price: string } {
  const sort = first(params.sort) as SortKey;
  const price = PRICE_RANGES.find((range) => range.value === first(params.price));
  const page = Number.parseInt(first(params.page), 10);
  return {
    q: first(params.q).slice(0, 80) || null,
    category: first(params.category) || null,
    sort: SORTS.includes(sort) ? sort : undefined,
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 500) : 1,
    minPaise: price?.min ? price.min * 100 : null,
    maxPaise: price?.max ? price.max * 100 : null,
    price: price?.value ?? "",
    materials: list(params.material),
    colours: list(params.colour),
    occasions: list(params.occasion),
    inStockOnly: first(params.stock) === "1",
  };
}

/** Build a query string from the current params with overrides (null removes a key). */
export function buildQuery(params: RawParams, overrides: Record<string, string | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    for (const v of Array.isArray(value) ? value : [value]) if (v) search.append(key, v);
  }
  for (const [key, value] of Object.entries(overrides)) {
    search.delete(key);
    if (value) search.set(key, value);
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}
