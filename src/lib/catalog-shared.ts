/** Catalogue constants that client components may import (catalog.ts is server-only). */
export type SortKey = "featured" | "newest" | "price_asc" | "price_desc" | "best_selling";
export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "best_selling", label: "Best selling" },
];
/** Virtual category: recently added or flagged pieces. */
export const NEW_ARRIVALS_SLUG = "new-arrivals";
