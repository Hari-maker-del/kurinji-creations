import "server-only";
import { cacheOrDefault, cacheSuccess } from "@/lib/cache";
import { createPublicClient } from "@/lib/supabase/public";

/** Server-side catalogue queries. Every read goes through RLS as the anon role. */

export const CATALOG_TAG = "catalog";
export const PAGE_SIZE = 24;
const NEW_ARRIVAL_DAYS = 45;

export type CatalogImage = { url: string; alt: string | null };
export type CatalogVariant = {
  id: string;
  name: string;
  sku: string | null;
  pricePaise: number;
  compareAtPaise: number | null;
  stock: number;
  attributes: Record<string, string>;
};
export type CatalogCategoryRef = { id: string; name: string; slug: string };
export type CatalogProduct = {
  id: string;
  slug: string;
  name: string;
  shortDescription: string | null;
  description: string | null;
  pricePaise: number;
  compareAtPaise: number | null;
  sku: string | null;
  stock: number;
  material: string | null;
  colour: string | null;
  occasion: string[];
  dimensions: string | null;
  weightGrams: number | null;
  care: string | null;
  isFeatured: boolean;
  isNewArrival: boolean;
  salesCount: number;
  createdAt: string;
  allowsCustomization: boolean;
  customizationNotes: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  category: CatalogCategoryRef | null;
  images: CatalogImage[];
  variants: CatalogVariant[];
};
export type CatalogCategory = {
  id: string;
  name: string;
  slug: string;
  kind: "category" | "collection";
  description: string | null;
  imageUrl: string | null;
  showOnHome: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
};

import { NEW_ARRIVALS_SLUG, SORT_OPTIONS, type SortKey } from "@/lib/catalog-shared";
export { NEW_ARRIVALS_SLUG, SORT_OPTIONS, type SortKey };

export type ProductFilters = {
  category?: string | null;
  q?: string | null;
  minPaise?: number | null;
  maxPaise?: number | null;
  materials?: string[];
  colours?: string[];
  occasions?: string[];
  inStockOnly?: boolean;
  featuredOnly?: boolean;
  sort?: SortKey;
  pageSize?: number;
  page?: number;
};

export type Result<T> = { data: T; error: string | null };

const PRODUCT_FIELDS =
  "id,slug,name,short_description,description,price_paise,compare_at_price_paise,sku,stock_quantity,material,colour,occasion," +
  "dimensions,weight_grams,care_instructions,is_featured,is_new_arrival,sales_count,created_at,allows_customization," +
  "customization_notes,seo_title,seo_description,category:product_categories!products_category_id_fkey(id,name,slug)," +
  "product_images(image_url,alt_text,sort_order,is_primary)," +
  "product_variants(id,name,sku,price_paise,compare_at_price_paise,stock_quantity,attributes,sort_order,is_active)";

type Row = Record<string, unknown>;

function toProduct(row: Row): CatalogProduct {
  const images = ((row.product_images as Row[] | null) ?? [])
    .slice()
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || Number(a.sort_order) - Number(b.sort_order))
    .map((image) => ({ url: String(image.image_url), alt: (image.alt_text as string | null) ?? null }));
  const variants = ((row.product_variants as Row[] | null) ?? [])
    .filter((variant) => variant.is_active !== false)
    .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
    .map((variant) => ({
      id: String(variant.id),
      name: String(variant.name),
      sku: (variant.sku as string | null) ?? null,
      pricePaise: variant.price_paise === null || variant.price_paise === undefined ? Number(row.price_paise) : Number(variant.price_paise),
      compareAtPaise: variant.compare_at_price_paise ? Number(variant.compare_at_price_paise) : null,
      stock: Math.max(0, Number(variant.stock_quantity) || 0),
      attributes: (variant.attributes as Record<string, string>) ?? {},
    }));
  const category = Array.isArray(row.category) ? (row.category[0] as Row | undefined) : (row.category as Row | null);
  const createdAt = String(row.created_at);
  const isRecent = Date.now() - new Date(createdAt).getTime() < NEW_ARRIVAL_DAYS * 86_400_000;
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    shortDescription: (row.short_description as string | null) ?? null,
    description: (row.description as string | null) ?? null,
    pricePaise: Number(row.price_paise),
    compareAtPaise: row.compare_at_price_paise ? Number(row.compare_at_price_paise) : null,
    sku: (row.sku as string | null) ?? null,
    stock: Math.max(0, Number(row.stock_quantity) || 0),
    material: (row.material as string | null) ?? null,
    colour: (row.colour as string | null) ?? null,
    occasion: (row.occasion as string[] | null) ?? [],
    dimensions: (row.dimensions as string | null) ?? null,
    weightGrams: row.weight_grams === null || row.weight_grams === undefined ? null : Number(row.weight_grams),
    care: (row.care_instructions as string | null) ?? null,
    isFeatured: Boolean(row.is_featured),
    isNewArrival: Boolean(row.is_new_arrival) || isRecent,
    salesCount: Number(row.sales_count) || 0,
    createdAt,
    allowsCustomization: Boolean(row.allows_customization),
    customizationNotes: (row.customization_notes as string | null) ?? null,
    seoTitle: (row.seo_title as string | null) ?? null,
    seoDescription: (row.seo_description as string | null) ?? null,
    category: category ? { id: String(category.id), name: String(category.name), slug: String(category.slug) } : null,
    images,
    variants,
  };
}

function toCategory(row: Row): CatalogCategory {
  return {
    id: String(row.id),
    name: String(row.name),
    slug: String(row.slug),
    kind: row.kind === "collection" ? "collection" : "category",
    description: (row.description as string | null) ?? null,
    imageUrl: (row.image_url as string | null) ?? null,
    showOnHome: Boolean(row.show_on_home),
    seoTitle: (row.seo_title as string | null) ?? null,
    seoDescription: (row.seo_description as string | null) ?? null,
  };
}

const UNAVAILABLE = "The collection could not be loaded right now. Please try again shortly.";

export const getCategories = cacheSuccess(
  async (): Promise<Result<CatalogCategory[]>> => {
    const supabase = createPublicClient();
    if (!supabase) return { data: [], error: UNAVAILABLE };
    const { data, error } = await supabase
      .from("product_categories")
      .select("id,name,slug,kind,description,image_url,show_on_home,seo_title,seo_description,sort_order")
      .eq("is_active", true)
      .order("sort_order")
      .order("name");
    if (error) return { data: [], error: UNAVAILABLE };
    return { data: (data ?? []).map(toCategory), error: null };
  },
  ["catalog-categories-v1"],
  { revalidate: 300, tags: [CATALOG_TAG] },
  (result) => result.error !== null
);

export const getCategoryBySlug = async (slug: string): Promise<CatalogCategory | null> => {
  const { data } = await getCategories();
  return data.find((category) => category.slug === slug) ?? null;
};


async function collectionProductIds(collectionId: string): Promise<string[] | null> {
  const supabase = createPublicClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("product_collections").select("product_id").eq("collection_id", collectionId);
  if (error) return null;
  return (data ?? []).map((row) => String(row.product_id));
}

async function searchProductIds(query: string, limit = 96): Promise<string[] | null> {
  const supabase = createPublicClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("search_products", { p_query: query, p_limit: limit });
  if (error) return null;
  return ((data as Row[] | null) ?? []).map((row) => String(row.id));
}

export type ProductListing = { products: CatalogProduct[]; total: number; page: number; pageCount: number };

async function listProductsUncached(filters: ProductFilters): Promise<Result<ProductListing>> {
  const empty: ProductListing = { products: [], total: 0, page: 1, pageCount: 0 };
  const supabase = createPublicClient();
  if (!supabase) return { data: empty, error: UNAVAILABLE };

  let restrictIds: string[] | null = null;
  let categoryId: string | null = null;
  let newArrivalsOnly = false;

  if (filters.category === NEW_ARRIVALS_SLUG) {
    newArrivalsOnly = true;
  } else if (filters.category) {
    const category = await getCategoryBySlug(filters.category);
    if (!category) return { data: empty, error: null };
    if (category.kind === "collection") {
      restrictIds = await collectionProductIds(category.id);
      if (restrictIds === null) return { data: empty, error: UNAVAILABLE };
    } else {
      categoryId = category.id;
    }
  }

  const query = filters.q?.trim();
  if (query) {
    const ids = await searchProductIds(query);
    if (ids === null) return { data: empty, error: UNAVAILABLE };
    restrictIds = restrictIds ? restrictIds.filter((id) => ids.includes(id)) : ids;
  }
  if (restrictIds && restrictIds.length === 0) return { data: empty, error: null };

  const page = Math.max(1, Math.floor(filters.page ?? 1));
  let request = supabase.from("products").select(PRODUCT_FIELDS, { count: "exact" }).eq("is_active", true);
  if (categoryId) request = request.eq("category_id", categoryId);
  if (restrictIds) request = request.in("id", restrictIds.slice(0, 300));
  if (newArrivalsOnly) {
    const since = new Date(Date.now() - NEW_ARRIVAL_DAYS * 86_400_000).toISOString();
    request = request.or(`is_new_arrival.eq.true,created_at.gte.${since}`);
  }
  if (filters.minPaise) request = request.gte("price_paise", filters.minPaise);
  if (filters.maxPaise) request = request.lte("price_paise", filters.maxPaise);
  if (filters.materials?.length) request = request.in("material", filters.materials);
  if (filters.colours?.length) request = request.in("colour", filters.colours);
  if (filters.occasions?.length) request = request.overlaps("occasion", filters.occasions);
  if (filters.inStockOnly) request = request.gt("stock_quantity", 0);
  if (filters.featuredOnly) request = request.eq("is_featured", true);

  switch (filters.sort ?? (newArrivalsOnly ? "newest" : "featured")) {
    case "newest":
      request = request.order("created_at", { ascending: false });
      break;
    case "price_asc":
      request = request.order("price_paise", { ascending: true });
      break;
    case "price_desc":
      request = request.order("price_paise", { ascending: false });
      break;
    case "best_selling":
      request = request.order("sales_count", { ascending: false }).order("created_at", { ascending: false });
      break;
    default:
      request = request
        .order("is_featured", { ascending: false })
        .order("sales_count", { ascending: false })
        .order("created_at", { ascending: false });
  }
  const pageSize = Math.max(1, Math.min(PAGE_SIZE, Math.floor(filters.pageSize ?? PAGE_SIZE)));
  const from = (page - 1) * pageSize;
  const { data, error, count } = await request.range(from, from + pageSize - 1);
  if (error) return { data: empty, error: UNAVAILABLE };
  const total = count ?? 0;
  return {
    data: {
      products: ((data as unknown as Row[]) ?? []).map(toProduct),
      total,
      page,
      pageCount: Math.ceil(total / pageSize),
    },
    error: null,
  };
}

export const listProducts = cacheSuccess(listProductsUncached, ["catalog-list-v1"], { revalidate: 60, tags: [CATALOG_TAG] }, (result) => result.error !== null);

export const getProductBySlug = cacheSuccess(
  async (slug: string): Promise<Result<CatalogProduct | null>> => {
    const supabase = createPublicClient();
    if (!supabase) return { data: null, error: UNAVAILABLE };
    const { data, error } = await supabase.from("products").select(PRODUCT_FIELDS).eq("slug", slug).eq("is_active", true).maybeSingle();
    if (error) return { data: null, error: UNAVAILABLE };
    return { data: data ? toProduct(data as unknown as Row) : null, error: null };
  },
  ["catalog-product-v1"],
  { revalidate: 60, tags: [CATALOG_TAG] },
  (result) => result.error !== null
);

export const getProductsByIds = async (ids: string[]): Promise<Result<CatalogProduct[]>> => {
  const unique = [...new Set(ids)].slice(0, 60);
  if (unique.length === 0) return { data: [], error: null };
  const supabase = createPublicClient();
  if (!supabase) return { data: [], error: UNAVAILABLE };
  const { data, error } = await supabase.from("products").select(PRODUCT_FIELDS).in("id", unique).eq("is_active", true);
  if (error) return { data: [], error: UNAVAILABLE };
  return { data: ((data as unknown as Row[]) ?? []).map(toProduct), error: null };
};

export async function getRelatedProducts(product: CatalogProduct, limit = 4): Promise<CatalogProduct[]> {
  const { data } = await listProducts({ category: product.category?.slug ?? null, sort: "best_selling", page: 1 });
  const related = data.products.filter((item) => item.id !== product.id);
  if (related.length >= limit) return related.slice(0, limit);
  const { data: fallback } = await listProducts({ sort: "best_selling", page: 1 });
  const extra = fallback.products.filter((item) => item.id !== product.id && !related.some((r) => r.id === item.id));
  return [...related, ...extra].slice(0, limit);
}

export type FilterFacets = { materials: string[]; colours: string[]; occasions: string[]; maxPricePaise: number };

export const getFilterFacets = cacheOrDefault(
  async (): Promise<FilterFacets> => {
    const supabase = createPublicClient();
    const empty = { materials: [], colours: [], occasions: [], maxPricePaise: 0 };
    if (!supabase) return empty;
    const { data, error } = await supabase.from("products").select("material,colour,occasion,price_paise").eq("is_active", true).limit(2000);
    if (error) throw new Error("read failed");
    if (!data) return empty;
    const distinct = (values: (string | null | undefined)[]) =>
      [...new Set(values.map((v) => v?.trim()).filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b));
    return {
      materials: distinct(data.map((row) => row.material as string | null)),
      colours: distinct(data.map((row) => row.colour as string | null)),
      occasions: distinct(data.flatMap((row) => (row.occasion as string[] | null) ?? [])),
      maxPricePaise: Math.max(0, ...data.map((row) => Number(row.price_paise) || 0)),
    };
  },
  ["catalog-facets-v1"],
  { revalidate: 300, tags: [CATALOG_TAG] },
  { materials: [], colours: [], occasions: [], maxPricePaise: 0 }
);

export async function getAllProductSlugs(): Promise<{ slug: string; updatedAt: string }[]> {
  const supabase = createPublicClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("products").select("slug,updated_at").eq("is_active", true).limit(5000);
  if (error || !data) return [];
  return data.map((row) => ({ slug: String(row.slug), updatedAt: String(row.updated_at) }));
}

export type ProductReview = { id: string; authorName: string; rating: number; title: string | null; body: string; createdAt: string };

export const getProductReviews = cacheOrDefault(
  async (productId: string): Promise<ProductReview[]> => {
    const supabase = createPublicClient();
    if (!supabase) return [];
    const { data, error } = await supabase
      .from("reviews")
      .select("id,author_name,rating,title,body,created_at")
      .eq("product_id", productId)
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error("read failed");
    if (!data) return [];
    return data.map((row) => ({
      id: String(row.id),
      authorName: String(row.author_name),
      rating: Number(row.rating),
      title: (row.title as string | null) ?? null,
      body: String(row.body),
      createdAt: String(row.created_at),
    }));
  },
  ["catalog-reviews-v1"],
  { revalidate: 300, tags: [CATALOG_TAG] },
  []
);

export type Testimonial = ProductReview & { productName: string | null; productSlug: string | null };

export const getFeaturedTestimonials = cacheOrDefault(
  async (): Promise<Testimonial[]> => {
    const supabase = createPublicClient();
    if (!supabase) return [];
    const { data, error } = await supabase
      .from("reviews")
      .select("id,author_name,rating,title,body,created_at,product:products(name,slug)")
      .eq("status", "approved")
      .gte("rating", 4)
      .order("is_featured", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(6);
    if (error) throw new Error("read failed");
    if (!data) return [];
    return (data as Row[]).map((row) => {
      const product = (Array.isArray(row.product) ? row.product[0] : row.product) as Row | null;
      return {
        id: String(row.id),
        authorName: String(row.author_name),
        rating: Number(row.rating),
        title: (row.title as string | null) ?? null,
        body: String(row.body),
        createdAt: String(row.created_at),
        productName: product ? String(product.name) : null,
        productSlug: product ? String(product.slug) : null,
      };
    });
  },
  ["catalog-testimonials-v1"],
  { revalidate: 300, tags: [CATALOG_TAG] },
  []
);
