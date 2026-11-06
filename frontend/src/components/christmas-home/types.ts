import type { Product } from '@/types/product.types';
import type { Homepage } from '@/types/store.types';
import type { HomeAnnouncement, HomeCategory, HomeLiveStream, HomeVendor } from '@/components/marketplace-home/types';
import type { EnterpriseBanner, EnterpriseCreator, EnterpriseService, EnterpriseStore } from '@/components/enterprise-home/types';

/** A single Christmas announcement-bar message (admin managed). */
export interface ChristmasAnnouncement {
  icon?: string;
  text: string;
  ctaText?: string;
  ctaUrl?: string;
  background?: string;
  startAt?: string;
  endAt?: string;
  audience?: string;
  active?: boolean;
}

/** Christmas announcement-bar configuration (admin managed). */
export interface ChristmasAnnouncementConfig {
  enabled?: boolean;
  rotate?: boolean;
  rotationSeconds?: number;
  background?: string;
  audience?: 'ALL' | 'GUESTS' | 'CUSTOMERS' | 'VENDORS' | string;
  startAt?: string;
  endAt?: string;
  messages?: ChristmasAnnouncement[];
}

/** Christmas hero slide (admin managed, schedulable). */
export interface ChristmasHeroSlide {
  eyebrow?: string;
  heading?: string;
  subheading?: string;
  description?: string;
  ctaText?: string;
  ctaUrl?: string;
  ctaSecondaryText?: string;
  ctaSecondaryUrl?: string;
  image?: string;
  video?: string;
  active?: boolean;
  startAt?: string;
  endAt?: string;
}

/** Christmas Mega Sale promotional card (admin managed). */
export interface ChristmasMegaSaleConfig {
  enabled?: boolean;
  title?: string;
  kicker?: string;
  amount?: string;
  note?: string;
  ctaText?: string;
  ctaUrl?: string;
}

export interface ChristmasHeroConfig extends ChristmasHeroSlide {
  megaSale?: ChristmasMegaSaleConfig;
  slides?: ChristmasHeroSlide[];
}

/** Campaign scheduling + decoration controls (admin managed). */
export interface ChristmasCampaignConfig {
  active?: boolean;
  startAt?: string;
  endAt?: string;
  countdownTo?: string;
  countdownLabel?: string;
  /** Template the storefront switches back to once the campaign window closes. */
  fallbackTemplate?: string;
  footerMessage?: string;
  decorations?: {
    snow?: boolean;
    lights?: boolean;
    sparkles?: boolean;
    intensity?: 'subtle' | 'medium' | 'off' | string;
  };
}

export interface ChristmasHomepageConfig {
  sections?: Array<{ key: string; enabled?: boolean; order?: number }>;
  campaign?: ChristmasCampaignConfig;
  announcement?: ChristmasAnnouncementConfig;
  hero?: ChristmasHeroConfig;
}

export interface ChristmasGiftCategory {
  id: number;
  title: string;
  /** Budget ceiling in the platform price index — rendered in the visitor's currency. */
  budget?: number;
  emoji: string;
  blurb: string;
  href: string;
  tone: string;
}

export interface ChristmasBudgetTier {
  id: number;
  /** Optional static label; budget tiers derive theirs from `max` instead. */
  label?: string;
  max: number | null;
  blurb: string;
  href: string;
  tone: string;
}

export interface ChristmasCommunityPost {
  id: number;
  author: string;
  initials: string;
  handle: string;
  body: string;
  image?: string;
  likes: number;
  comments: number;
  tag: string;
}

export interface ChristmasCollectionItem {
  id: number;
  name: string;
  image: string;
  price: number;
  oldPrice?: number;
  seller: string;
  href: string;
}

export interface ChristmasHomeData {
  products: Product[];
  categories: HomeCategory[];
  streams: HomeLiveStream[];
  announcements: HomeAnnouncement[];
  vendors: HomeVendor[];
  stores: EnterpriseStore[];
  creators: EnterpriseCreator[];
  services: EnterpriseService[];
  banners: EnterpriseBanner[];
  community: ChristmasCommunityPost[];
  trendingSearches: string[];
  homepage: Homepage | null;
  walletBalance: number | null;
  locationLabel: string;
}
