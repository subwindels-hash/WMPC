import type { Product } from '@/types/product.types';
import type { Homepage } from '@/types/store.types';
import type { HomeAnnouncement, HomeCategory, HomeLiveStream, HomeVendor } from '@/components/marketplace-home/types';

export interface EnterpriseStore {
  id: number;
  name: string;
  logo?: string | null;
  initials: string;
  rating: number;
  reviews: number;
  products: number;
  location?: string;
  distanceKm?: number | null;
  verified: boolean;
}

export interface EnterpriseCreator {
  id: number;
  name: string;
  handle: string;
  avatar?: string | null;
  initials: string;
  followers: number;
  verified: boolean;
  featuredProduct?: { id?: number; name: string; price: string };
  bio?: string;
}

export interface EnterpriseService {
  id: number;
  name: string;
  icon: string;
  provider: string;
  rating: number;
  reviews: number;
  location?: string;
  category: string;
}

export interface EnterpriseReview {
  id: number;
  author: string;
  initials: string;
  rating: number;
  body: string;
  productName: string;
  productId?: number;
  verified: boolean;
}

export interface EnterpriseDiscoverItem {
  id: number;
  kind: 'guide' | 'article' | 'video' | 'news';
  title: string;
  description?: string;
  href: string;
  image?: string;
  icon: string;
}

export interface EnterpriseBanner {
  id: number;
  title: string;
  subtitle?: string;
  href: string;
  image?: string;
  placement?: string;
}

export interface EnterpriseHomeData {
  products: Product[];
  categories: HomeCategory[];
  streams: HomeLiveStream[];
  announcements: HomeAnnouncement[];
  vendors: HomeVendor[];
  stores: EnterpriseStore[];
  creators: EnterpriseCreator[];
  services: EnterpriseService[];
  reviews: EnterpriseReview[];
  discover: EnterpriseDiscoverItem[];
  banners: EnterpriseBanner[];
  trendingSearches: string[];
  homepage: Homepage | null;
  walletBalance: number | null;
  locationLabel: string;
}

export interface EnterpriseHeroConfig {
  eyebrow?: string;
  heading?: string;
  description?: string;
  ctaText?: string;
  ctaUrl?: string;
  ctaSecondaryText?: string;
  ctaSecondaryUrl?: string;
  image?: string;
  badge?: string;
  slides?: Array<{
    eyebrow?: string; heading?: string; description?: string;
    ctaText?: string; ctaUrl?: string; ctaSecondaryText?: string; ctaSecondaryUrl?: string;
    image?: string; badge?: string; active?: boolean; startAt?: string; endAt?: string;
  }>;
}

export interface EnterpriseHomepageConfig {
  sections?: Array<{ key: string; enabled?: boolean; order?: number }>;
  hero?: EnterpriseHeroConfig;
}
