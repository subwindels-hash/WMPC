import type { Product } from '@/types/product.types';
import type { Homepage } from '@/types/store.types';
import type { HomeAnnouncement, HomeCategory, HomeLiveStream, HomeVendor } from '@/components/marketplace-home/types';
import type { CategoryShowcaseConfig } from '@/components/marketplace-home/ProductCategoriesShowcase';
import type { EnterpriseBanner, EnterpriseCreator, EnterpriseService } from '@/components/enterprise-home/types';
import type { GlobalMarket, Manufacturer, WholesaleOffer } from '@/components/sourcing-home/types';

export interface InspirationCard {
  id: number;
  icon: string;
  title: string;
  text: string;
  href: string;
  className: string;
}

export interface RfqDraft {
  id: string;
  productName: string;
  description: string;
  quantity: string;
  targetPrice: string;
  location: string;
  specs: string;
  deadline: string;
  createdAt: string;
}

export interface B2BHomeData {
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

export interface B2BHeroConfig {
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

export interface B2BHomepageConfig {
  sections?: Array<{ key: string; enabled?: boolean; order?: number }>;
  categoryShowcase?: CategoryShowcaseConfig;
  hero?: B2BHeroConfig;
}
