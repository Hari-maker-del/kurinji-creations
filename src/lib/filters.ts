type Params = Record<string, string | string[] | undefined>;
export const listFilters = ["brand", "colour", "size", "material", "sellers"] as const;
export const sorts = [["relevance", "Best match"], ["popular", "Most popular"], ["newest", "Newest"], ["price_asc", "Price: low to high"], ["price_desc", "Price: high to low"], ["discount", "Biggest discount"], ["rating", "Highest rated"]] as const;
export const pageSize = 24;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.slice(0, 200);
const whole = (v: string | undefined, max: number) => { const n = Number(v); return v && Number.isInteger(n) && n >= 0 && n <= max ? n : undefined; };

/** Turns a page's query string into the filter object the database search accepts. Anything odd is ignored. */
export function parseFilters(params: Params, fixed: Record<string, unknown> = {}) {
  const lists = Object.fromEntries(listFilters.map(k => [k, one(params[k])?.split(",").map(s => s.trim()).filter(Boolean).slice(0, 20)]).filter(([, v]) => v?.length));
  const sort = one(params.sort);
  const min = whole(one(params.min), 1e7), max = whole(one(params.max), 1e7), rating = whole(one(params.rating), 5), discount = whole(one(params.discount), 95);
  const page = Math.max(1, whole(one(params.page), 500) ?? 1);
  const audience = one(params.audience);
  return {
    page,
    filters: {
      ...lists,
      ...(one(params.q)?.trim() ? { q: one(params.q)!.trim().slice(0, 80) } : {}),
      ...(min !== undefined ? { min: min * 100 } : {}), ...(max !== undefined ? { max: max * 100 } : {}),
      ...(rating ? { rating } : {}), ...(discount ? { discount } : {}),
      ...(["women", "men", "kids"].includes(audience ?? "") ? { audience } : {}),
      ...(one(params.in_stock) === "1" ? { in_stock: "1" } : {}), ...(one(params.deals) === "1" ? { deals: "1" } : {}), ...(one(params.featured) === "1" ? { featured: "1" } : {}),
      ...(one(params.seller) ? { seller: one(params.seller) } : {}),
      sort: sorts.some(([k]) => k === sort) ? sort : "relevance",
      ...fixed, limit: pageSize, offset: (page - 1) * pageSize,
    } as Record<string, unknown>,
  };
}
