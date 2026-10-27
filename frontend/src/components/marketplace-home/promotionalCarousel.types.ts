// Public card shape shared by the homepage rail and the admin preview.
// The authoritative validation lives in the backend promotional-carousel
// schema; these are the fields the public homepage endpoint returns.

export type PromotionalCardType = 'image' | 'video' | 'muted_autoplay';

export interface PromotionalCard {
  id: string;
  type: PromotionalCardType;
  intro: string;
  headline: string;
  offer: string;
  ctaLabel: string;
  destination: string;
  backgroundColor: string;
  imageUrl: string;
  posterUrl: string;
  imageAlt: string;
  videoUrl: string;
  captionsUrl: string;
  captionsLabel: string;
  autoplay: boolean;
  loop: boolean;
  muted: boolean;
  showControls: boolean;
}

export interface PromotionalCarouselConfig {
  sectionTitle: string;
  sectionSubtitle: string;
  cards: PromotionalCard[];
}

/** The only locally configured fallback: used when the public API is unavailable. */
export const LEGACY_PROMOTIONAL_CAROUSEL_SUBTITLE = 'Image offers, live stories and silent video previews.';

export const DEFAULT_PROMOTIONAL_CAROUSEL: PromotionalCarouselConfig = {
  sectionTitle: 'Promotions in motion',
  sectionSubtitle: 'Fresh finds, live moments, and quick video previews to inspire your next buy.',
  cards: [
    {
      id: 'fresh-finds', type: 'image', intro: 'NEW SEASON PICKS', headline: 'Fresh finds for every day', offer: 'From ₦3,500', ctaLabel: 'Shop new arrivals', destination: '/products?sort=newest', backgroundColor: '#f8e8c8', imageUrl: '/images/marketplace-hero-purple.jpg', posterUrl: '', imageAlt: 'A curated collection of marketplace products', videoUrl: '', captionsUrl: '', captionsLabel: '', autoplay: false, loop: false, muted: false, showControls: false,
    },
    {
      id: 'live-studio', type: 'video', intro: 'LIVE SHOPPING', headline: 'See it live before you buy', offer: 'Daily demos', ctaLabel: 'Watch live shopping', destination: '/live', backgroundColor: '#dcecf7', imageUrl: '', posterUrl: '/images/promotions/live-studio.jpg', imageAlt: 'Live shopping studio with presenter and product cameras', videoUrl: '/media/promotional-carousel/live-studio.mp4', captionsUrl: '/media/promotional-carousel/live-studio.en.vtt', captionsLabel: 'English', autoplay: false, loop: false, muted: false, showControls: true,
    },
    {
      id: 'style-motion', type: 'muted_autoplay', intro: 'FASHION EDIT', headline: 'Style that moves you', offer: 'Up to 40% off', ctaLabel: 'Explore fashion', destination: '/products?category=fashion', backgroundColor: '#f9dfe8', imageUrl: '', posterUrl: '/images/commerce-hero-fashion.jpg', imageAlt: 'Fashion products arranged in a bright retail studio', videoUrl: '/media/promotional-carousel/fashion-motion.mp4', captionsUrl: '', captionsLabel: '', autoplay: true, loop: true, muted: true, showControls: true,
    },
    {
      id: 'tech-upgrades', type: 'image', intro: 'TECH DEALS', headline: 'Upgrade your everyday', offer: 'Limited bundles', ctaLabel: 'Shop electronics', destination: '/products?category=electronics', backgroundColor: '#dff2e9', imageUrl: '/images/demo-products/sony-wh-1000xm5.jpg', posterUrl: '', imageAlt: 'Premium black over-ear headphones', videoUrl: '', captionsUrl: '', captionsLabel: '', autoplay: false, loop: false, muted: false, showControls: false,
    },
    {
      id: 'business-sourcing', type: 'video', intro: 'WMPC FOR BUSINESS', headline: 'Source smarter, sell faster', offer: 'Bulk-ready offers', ctaLabel: 'Explore B2B', destination: '/b2b', backgroundColor: '#e8e1f7', imageUrl: '', posterUrl: '/images/b2b-hero-deals.jpg', imageAlt: 'Business products and wholesale packages on display', videoUrl: '/media/promotional-carousel/sourcing-motion.mp4', captionsUrl: '/media/promotional-carousel/sourcing.en.vtt', captionsLabel: 'English', autoplay: false, loop: false, muted: false, showControls: true,
    },
    {
      id: 'home-refresh', type: 'muted_autoplay', intro: 'HOME REFRESH', headline: 'Make every room feel new', offer: 'This week only', ctaLabel: 'Shop home', destination: '/products?category=home-kitchen', backgroundColor: '#fff0c9', imageUrl: '', posterUrl: '/images/marketplace-hero-new.jpg', imageAlt: 'Bright home and lifestyle collection', videoUrl: '/media/promotional-carousel/home-motion.mp4', captionsUrl: '', captionsLabel: '', autoplay: true, loop: true, muted: true, showControls: true,
    },
    {
      id: 'digital-now', type: 'image', intro: 'INSTANT ACCESS', headline: 'Digital picks, delivered now', offer: 'No shipping wait', ctaLabel: 'Browse digital', destination: '/products?category=digital', backgroundColor: '#dfe9ff', imageUrl: '/images/promotions/digital-products.jpg', posterUrl: '', imageAlt: 'Digital products and creative tools', videoUrl: '', captionsUrl: '', captionsLabel: '', autoplay: false, loop: false, muted: false, showControls: false,
    },
  ],
};

function isSafePublicUrl(value: unknown, max = 600): value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) return false;
  const raw = value.trim();
  if ([...raw].some((char) => char.charCodeAt(0) <= 31 || char.charCodeAt(0) === 127) || raw.includes('\\')) return false;
  if (raw.startsWith('/')) return !raw.startsWith('//');
  if (!/^https:\/\//i.test(raw)) return false;
  try {
    const url = new URL(raw);
    return !url.username && !url.password;
  } catch {
    return false;
  }
}

const text = (value: unknown, fallback = '', max = 180): string => (
  typeof value === 'string' ? value.trim().slice(0, max) : fallback
);

const bool = (value: unknown, fallback = false): boolean => (
  typeof value === 'boolean' ? value : fallback
);

/** Accept only the safe public card shape from the existing homepage API. */
export function normalizePromotionalCard(input: unknown, index = 0): PromotionalCard | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const type = raw.type === 'video' || raw.type === 'muted_autoplay' ? raw.type : 'image';
  const headline = text(raw.headline, '', 90);
  const destination = text(raw.destination, '', 600);
  const backgroundColor = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(String(raw.backgroundColor ?? ''))
    ? String(raw.backgroundColor).toLowerCase()
    : '#f3f4f6';
  const imageUrl = isSafePublicUrl(raw.imageUrl) ? raw.imageUrl : '';
  const posterUrl = isSafePublicUrl(raw.posterUrl) ? raw.posterUrl : '';
  const videoUrl = isSafePublicUrl(raw.videoUrl) ? raw.videoUrl : '';
  const captionsUrl = isSafePublicUrl(raw.captionsUrl) ? raw.captionsUrl : '';
  if (!headline || !isSafePublicUrl(destination)) return null;
  if (type === 'image' ? !imageUrl : (!posterUrl || !videoUrl)) return null;

  const mutedAutoplay = type === 'muted_autoplay';
  return {
    id: text(raw.id, `campaign-${index + 1}`, 80) || `campaign-${index + 1}`,
    type,
    intro: text(raw.intro, '', 90),
    headline,
    offer: text(raw.offer, '', 60),
    ctaLabel: text(raw.ctaLabel, 'Shop now', 35) || 'Shop now',
    destination,
    backgroundColor,
    imageUrl,
    posterUrl,
    imageAlt: text(raw.imageAlt, `${headline} promotional image`, 180),
    videoUrl,
    captionsUrl,
    captionsLabel: text(raw.captionsLabel, 'Captions', 50) || 'Captions',
    autoplay: mutedAutoplay,
    loop: bool(raw.loop),
    muted: mutedAutoplay || bool(raw.muted),
    showControls: type !== 'image' || bool(raw.showControls),
  };
}

export function normalizePromotionalCarousel(input: unknown): PromotionalCarouselConfig {
  const raw = input && typeof input === 'object' && !Array.isArray(input)
    ? input as Record<string, unknown>
    : {};
  const cards = Array.isArray(raw.cards)
    ? raw.cards.map(normalizePromotionalCard).filter((card): card is PromotionalCard => Boolean(card)).slice(0, 20)
    : [];
  const savedSubtitle = text(raw.sectionSubtitle, DEFAULT_PROMOTIONAL_CAROUSEL.sectionSubtitle, 160);
  return {
    sectionTitle: text(raw.sectionTitle, DEFAULT_PROMOTIONAL_CAROUSEL.sectionTitle, 80),
    sectionSubtitle: savedSubtitle === LEGACY_PROMOTIONAL_CAROUSEL_SUBTITLE
      ? DEFAULT_PROMOTIONAL_CAROUSEL.sectionSubtitle
      : savedSubtitle,
    cards,
  };
}

export function isExternalDestination(destination: string): boolean {
  return /^https:\/\//i.test(destination);
}

export function readableTextColor(hex: string): string {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => `${c}${c}`).join('') : value;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '#111827';
  const channels = [0, 2, 4].map((offset) => parseInt(full.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  return luminance > 0.42 ? '#111827' : '#ffffff';
}
