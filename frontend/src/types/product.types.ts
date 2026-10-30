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
  children?: ProductCategory[];
  /** 1 = department, 2 = subcategory, 3 = child category. */
  level?: number;
  parent_id?: number | null;
  description?: string | null;
  icon?: string | null;
  /** Card artwork (own, or the nearest ancestor's for child categories). */
  image?: string | null;
  image_alt?: string | null;
  banner?: string | null;
  banner_url?: string | null;
  is_featured?: boolean;
  sort_order?: number;
  seo_title?: string | null;
  seo_description?: string | null;
  landing_path?: string;
}

export interface ProductVendor {
  id: number;
  first_name?: string;
  last_name?: string;
  vendor_profile?: { business_name: string; is_verified?: boolean; logo_url?: string | null };
}

export interface Product {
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
  product_type?: string;
  category?: ProductCategory | null;
  vendor?: ProductVendor;
  // Session 6 Deep Batch 2 — additive flash-sale display fields (server
  // enriched; display_price is exactly what checkout charges for the item).
  flash_sale?: { price: number; ends_at: string; stock_remaining: number | null } | null;
  display_price?: number | null;
  created_at: string;
}
