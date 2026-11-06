import type { Product } from '@/types/product.types';
import type { Homepage } from '@/types/store.types';
import type { HomeAnnouncement, HomeCategory, HomeLiveStream, HomeVendor } from '@/components/marketplace-home/types';
import type { EnterpriseBanner, EnterpriseCreator, EnterpriseService } from '@/components/enterprise-home/types';

export interface Manufacturer {
  id: number;
  name: string;
  initials: string;
  logo?: string | null;
  verified: boolean;
  location: string;
  yearsActive: number;
  categories: string[];
  capacity: string;
  rating: number;
  responseRate: number;
}

export interface WholesaleOffer {
  id: number;
  name: string;
  image: string;
  unitPrice: number;
  currency?: string;
  minOrder: number;
  supplier: string;
  supplierVerified: boolean;
  location: string;
  leadTime: string;
  availableQuantity: number;
  rating: number;
  moqDiscount: number;
}

export interface GlobalMarket {
  code: string;
  flag: string;
  name: string;
  sellers: number;
  shipping: string;
  delivery: string;
  currency: string;
}

export interface SourcingHomeData {
  products: Product[];
  categories: HomeCategory[];
  streams: HomeLiveStream[];
  announcements: HomeAnnouncement[];
  vendors: HomeVendor[];
  manufacturers: Manufacturer[];
  wholesale: WholesaleOffer[];
  markets: GlobalMarket[];
  creators: EnterpriseCreator[];
  services: EnterpriseService[];
  banners: EnterpriseBanner[];
  trendingSearches: string[];
  homepage: Homepage | null;
  walletBalance: number | null;
  locationLabel: string;
}

export interface SourcingHeroConfig {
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

export interface SourcingHomepageConfig {
  sections?: Array<{ key: string; enabled?: boolean; order?: number }>;
  hero?: SourcingHeroConfig;
}
