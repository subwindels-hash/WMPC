import type { Product } from '@/types/product.types';
import type { Homepage } from '@/types/store.types';
import type { CategoryShowcaseConfig } from './ProductCategoriesShowcase';

/**
 * A category row as served by GET /products/categories. `image` is always the
 * artwork to display: the category's own card image, or the nearest ancestor's
 * when the node is a child category (children store no photograph of their
 * own, so a tile can never render empty or unrelated imagery).
 */
export interface HomeCategory {
  id: number;
  name: string;
  slug: string;
  icon?: string;
  image?: string;
  /** 1 = department, 2 = subcategory, 3 = child category. */
  level?: number;
  parent_id?: number | null;
  description?: string | null;
  image_alt?: string | null;
  banner?: string | null;
  banner_url?: string | null;
  is_featured?: boolean;
  sort_order?: number;
  seo_title?: string | null;
  seo_description?: string | null;
  landing_path?: string;
  children?: HomeCategory[];
}

export interface HomeLiveStream {
  id: number;
  title: string;
  status: string;
  viewer_count: number;
  thumbnail_url?: string | null;
  vendor?: { id?: number; vendor_profile?: { business_name?: string; logo_url?: string | null; cover_image_url?: string | null; is_verified?: boolean } };
}

export interface HomeAnnouncement {
  id: number;
  title: string;
  message: string;
  icon?: string;
  created_at?: string;
  start_at?: string;
  cta_destination?: string;
  internal_url?: string;
}

export interface HomeVendor {
  id: number;
  name: string;
  rating: number;
  reviews: number;
  logo?: string | null;
  initials: string;
}

export interface MarketplaceHomeData {
  products: Product[];
  categories: HomeCategory[];
  streams: HomeLiveStream[];
  /** True when the live catalogue request failed (the section says so instead of showing sample vendors). */
  streamsUnavailable?: boolean;
  announcements: HomeAnnouncement[];
  vendors: HomeVendor[];
  homepage: Homepage | null;
  walletBalance: number | null;
}

export interface HomepageSectionConfig {
  key: string;
  enabled?: boolean;
  order?: number;
}

export interface MarketplaceHomepageConfig {
  sections?: HomepageSectionConfig[];
  categoryShowcase?: CategoryShowcaseConfig;
  /** Sanitized public cards from `homepages.config.promotionalCarousel`. */
  promotionalCarousel?: unknown;
  /** Editable copy and artwork fit for the shopping promotion rail. */
  promoShoppingCarousel?: {
    title?: string;
    subtitle?: string;
    imageFit?: 'cover' | 'contain';
  };
  hero?: {
    eyebrow?: string;
    heading?: string;
    description?: string;
    ctaText?: string;
    ctaUrl?: string;
    image?: string;
    slides?: Array<Record<string, unknown>>;
  };
}
