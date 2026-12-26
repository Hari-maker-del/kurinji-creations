export type ProductCard = {
  id: string; slug: string; name: string; price_paise: number; mrp_paise: number; sale_ends_at: string | null; stock: number;
  rating: number | null; ratings: number; brand: string | null; category: string | null; colour: string | null; material: string | null;
  has_variants: boolean; images: string[]; campaign_id?: string;
};
export type Facet = { value: string; label: string; count: number };
export type SearchResult = {
  total: number; items: ProductCard[];
  facets: { brands: Facet[]; colours: Facet[]; sizes: Facet[]; materials: Facet[]; sellers: Facet[]; min_price: number | null; max_price: number | null };
};
export type Category = { id: string; name: string; slug: string; description: string | null; image_url: string | null; parent_id: string | null; sort_order: number };
export type CategoryNode = Category & { children: Category[] };
export type Variant = { id: string; colour: string | null; size: string | null; sku: string | null; price_paise: number | null; stock_quantity: number };

export type BagItem = { product_id: string; variant_id: string | null; quantity: number; saved: boolean };
export type BagLine = {
  product_id: string; variant_id: string | null; name: string; slug: string; variant_title: string | null; image: string | null; quantity: number;
  unit_price_paise: number; mrp_paise: number; stock: number; seller_id: string; seller_name: string; return_days: number; discount_paise: number;
};
export type Quote = {
  lines: BagLine[]; problems: { product_id?: string; variant_id?: string | null; code: string; message: string; available?: number }[];
  count: number; mrp_paise: number; subtotal_paise: number; discount_paise: number; coupon: string | null; coupon_error: string | null;
  shipping_paise: number; cod_fee_paise: number; gift_wrap_paise: number; total_paise: number; cod_available: boolean; express_available: boolean;
  express_paise: number | null; standard_paise: number; free_above_paise: number | null; gift_wrap_price_paise: number | null; cod_fee_setting_paise: number;
  delivery: { valid: boolean; known: boolean; serviceable: boolean; min_date?: string; max_date?: string; cod?: boolean; express?: boolean };
};
export type Address = { id: string; label: string; name: string; phone: string; line1: string; line2: string | null; city: string; state: string; pincode: string; is_default: boolean };
