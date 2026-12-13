export type ProductReaction = 'LIKE' | 'UNLIKE';

export interface ProductReactionSummary {
  product_id: number;
  like_count: number;
  unlike_count: number;
  user_reaction: ProductReaction | null;
  /** Only the verified viewer's own selection is returned. */
  viewer_id: number | null;
}

export interface ProductCategory {
  id: number;
  name: string;
  slug: string;
  parent_id?: number | null;
  children?: ProductCategory[];
}

export interface ProductVendor {
  id: number;
  first_name?: string;
  last_name?: string;
  vendor_profile?: { business_name: string; is_verified?: boolean; logo_url?: string | null };
}

export interface Product {
  digital_product?: { managed_licensing?: boolean } | null;
  id: number;
  vendor_id: number;
  category_id?: number | null;
  name: string;
  slug: string;
  description?: string | null;
  price: string;
  currency: string;
  status: string;
  stock: number;
  images?: { images?: string[] } | null;
  tags: string[];
  average_rating: string;
  rating_count: number;
  sales_count: number;
  reactions?: ProductReactionSummary;
  affiliate_enabled?: boolean;
  affiliate_approved?: boolean;
  affiliate_commission_rate?: string | number | null;
  affiliate_calculation_method?: string | null;
  food_attributes?: Record<string, unknown> | null;
  /** Colour / size / weight options the vendor offers (see lib/variantOptions). */
  variant_options?: { colors: string[]; sizes: string[]; weights: { label: string; kg: number; priceAdjustment: number }[] } | null;
  animal_extension?: Record<string, any> | null;
  service_extension?: {
    country_id?: number | null;
    country_name?: string | null;
    state_name?: string | null;
    city_name?: string | null;
    delivery_mode?: 'REMOTE' | 'ONSITE' | 'HYBRID' | null;
    pricing_unit?: 'HOUR' | 'DAY' | 'WEEK' | 'PROJECT' | 'SESSION' | null;
  } | null;
  product_type?: string;
  category?: ProductCategory | null;
  vendor?: ProductVendor;
  // Session 6 Deep Batch 2 — additive flash-sale display fields (server
  // enriched; display_price is exactly what checkout charges for the item).
  flash_sale?: { price: number; ends_at: string; stock_remaining: number | null } | null;
  display_price?: number | null;
  created_at: string;
  is_demo?: boolean;
  is_featured?: boolean;
  is_best_seller?: boolean;
  sale_price?: string | number | null;
  wholesale_price?: string | number | null;
  min_order_qty?: number;
  short_description?: string | null;
  demo?: { source_key: string; sample_rating: number | null; sample_rating_count: number; label: string; promoted_at?: string | null; shipping?: { mode: string; handlingDays: number; returns: string } | null };
  variations?: ProductVariation[];
  attributes?: { id: number; name: string; value: string }[];
  media?: { id: number; url: string; alt: string | null; variants?: { thumb?: string; medium?: string; large?: string; avif?: string } }[];
  /** Vendor videos (product media of type video plus dedicated video rows). */
  videos?: { id: number; url: string; thumbnail?: string | null; duration_sec?: number | null }[];
  /** 360° spin frames, in order (vendor-supplied). */
  images_360?: { id: number; url: string; position: number }[];
  /** Active shipping rates per zone (local | regional | national | international). */
  shipping_rules?: ProductShippingRule[];
  shipping_profile?: { ship_class: string | null; package_type: string | null } | null;
  /** Professional listing facts — shown only when the vendor supplied them. */
  subtitle?: string | null;
  brand?: { id: number; name: string; slug?: string } | null;
  brand_id?: number | null;
  manufacturer?: string | null;
  model_number?: string | null;
  condition?: string | null;
  country_of_origin?: string | null;
  warranty_info?: string | null;
  compare_at_price?: string | number | null;
  barcodes?: { code: string; format: string; is_primary?: boolean }[];
  sku?: string | null;
  pricing_rules?: { id: number; min_qty: number; price: string; rule_type: string }[];
}
export interface ProductVariation {
  id: number; sku: string | null; name: string; attributes: Record<string,string>;
  stock: number; price_adjustment: string | number; regular_price: string | number | null;
  sale_price: string | number | null; image_url: string | null; is_active: boolean;
}

export interface ProductShippingRule {
  zone: 'local' | 'regional' | 'national' | 'international' | string;
  base_rate: string | number;
  per_kg_rate: string | number;
  free_threshold: string | number | null;
  delivery_min: number | null;
  delivery_max: number | null;
}

/** One competing listing of the same product, from another vendor (GET /products/:id/offers). */
export interface ProductOffer {
  id: number;
  name: string;
  slug: string | null;
  match: 'GTIN' | 'BRAND_MODEL';
  vendor: { id: number; business_name: string; is_verified: boolean };
  condition: string;
  currency: string;
  /** What checkout charges for this listing (flash-sale aware). */
  price: number;
  list_price: number;
  stock: number;
  in_stock: boolean;
  has_variations: boolean;
  image: string | null;
  average_rating: number;
  rating_count: number;
  shipping_options: Array<{ zone: string; base_rate: number; per_kg_rate: number; free_threshold: number | null; delivery_min: number | null; delivery_max: number | null }>;
}
