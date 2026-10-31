import type { Product } from '@/types/product.types';
import type { Homepage } from '@/types/store.types';
import type { HomeAnnouncement, HomeCategory, HomeLiveStream, HomeVendor } from '@/components/marketplace-home/types';
import type { EnterpriseCreator, EnterpriseService, EnterpriseBanner } from '@/components/enterprise-home/types';

export interface CommerceStore {
  id: number;
  name: string;
  logo?: string | null;
  initials: string;
  rating: number;
  reviews: number;
  products: number;
  location?: string;
  distanceKm?: number | null;
  eta?: string;
  openNow?: boolean;
  verified: boolean;
}

export interface CommerceStory {
  id: number;
  vendorName: string;
  initials: string;
  avatar?: string | null;
  image: string;
  caption: string;
  product?: { id?: number; name: string; price: string };
  live?: boolean;
}

export interface SimpleProduct {
  id: number;
  name: string;
  price: string;
  image?: string;
  live: boolean;
}

export interface CommerceHomeData {
  products: Product[];
  categories: HomeCategory[];
  streams: HomeLiveStream[];
  announcements: HomeAnnouncement[];
  vendors: HomeVendor[];
  stores: CommerceStore[];
  creators: EnterpriseCreator[];
  services: EnterpriseService[];
  stories: CommerceStory[];
  trendingSearches: string[];
  recentlyViewed: SimpleProduct[];
  buyAgain: SimpleProduct[];
  banners: EnterpriseBanner[];
  homepage: Homepage | null;
  walletBalance: number | null;
  locationLabel: string;
}

export interface CommerceHeroConfig {
  eyebrow?: string;
  heading?: string;
  description?: string;
  ctaText?: string;
  ctaUrl?: string;
  image?: string;
  slides?: Array<{
    eyebrow?: string; heading?: string; description?: string;
    ctaText?: string; ctaUrl?: string; image?: string;
    active?: boolean; startAt?: string; endAt?: string;
  }>;
}

export interface CommerceHomepageConfig {
  sections?: Array<{ key: string; enabled?: boolean; order?: number }>;
  hero?: CommerceHeroConfig;
}
