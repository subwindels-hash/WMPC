import { z } from 'zod';

// ============================================================
// Mixed image/video promotional carousel — shared, pure schema.
//
// Cards live in the EXISTING `homepages.config.promotionalCarousel`
// JSON blob. That keeps homepage administration, scheduling,
// publication, caching, tenancy and audit logging in the current
// storefront systems instead of creating a duplicate campaign DB.
//
// The helpers here are deliberately pure: the public homepage read,
// admin write validator and offline tests all use one definition.
// ============================================================

export const PROMOTIONAL_CARD_TYPES = ['image', 'video', 'muted_autoplay'] as const;
export type PromotionalCardType = (typeof PROMOTIONAL_CARD_TYPES)[number];

const MAX_CARDS = 20;
const LEGACY_DEFAULT_SECTION_SUBTITLE = 'Image offers, live stories and silent video previews.';
const DEFAULT_SECTION_SUBTITLE = 'Fresh finds, live moments, and quick video previews to inspire your next buy.';
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;

/** Internal route, or an HTTPS URL without embedded credentials. */
function safeHttpOrRelativeUrl(value: string): boolean {
  const raw = value.trim();
  // Control characters enable header/URL smuggling. Check code points
  // explicitly so the validator itself remains lint-clean.
  if (!raw || [...raw].some((char) => char.charCodeAt(0) <= 31 || char.charCodeAt(0) === 127)) return false;
  if (raw.startsWith('/')) return !raw.startsWith('//') && !raw.includes('\\');
  if (!/^https:\/\//i.test(raw)) return false;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password && !!url.hostname;
  } catch {
    return false;
  }
}

function normalizeUrl(value: string): string {
  const raw = value.trim();
  if (raw.startsWith('/')) return raw;
  return new URL(raw).toString();
}

function normalizeHex(value: string): string {
  const hex = value.trim().slice(1);
  return `#${(hex.length === 3 ? hex.split('').map((c) => `${c}${c}`).join('') : hex).toLowerCase()}`;
}

function normalizeDate(value: string): string | null {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) throw new Error('Invalid campaign date');
  return new Date(timestamp).toISOString();
}

const optionalText = (max: number) => z.string().trim().max(max).optional().default('');
const nullableDate = z.string().trim().min(1).nullable().optional();

const rawCardSchema = z.object({
  id: z.string().trim().max(80).optional(),
  type: z.enum(PROMOTIONAL_CARD_TYPES),
  intro: optionalText(90),
  headline: z.string().trim().min(2).max(90),
  offer: optionalText(60),
  ctaLabel: optionalText(35),
  destination: z.string().trim().min(1).max(600),
  backgroundColor: z.string().trim().regex(HEX_COLOR),
  imageUrl: z.string().trim().max(600).optional().default(''),
  posterUrl: z.string().trim().max(600).optional().default(''),
  imageAlt: z.string().trim().max(180).optional().default(''),
  videoUrl: z.string().trim().max(600).optional().default(''),
  captionsUrl: z.string().trim().max(600).optional().default(''),
  captionsLabel: optionalText(50),
  autoplay: z.boolean().optional(),
  loop: z.boolean().optional(),
  muted: z.boolean().optional(),
  showControls: z.boolean().optional(),
  isActive: z.boolean().optional().default(true),
  startAt: nullableDate,
  endAt: nullableDate,
  sortOrder: z.number().int().min(0).optional(),
}).passthrough();

const rawCarouselSchema = z.object({
  sectionTitle: z.string().trim().max(80).optional().default('Promotions in motion'),
  sectionSubtitle: z.string().trim().max(160).optional().default(DEFAULT_SECTION_SUBTITLE),
  cards: z.array(rawCardSchema).min(0).max(MAX_CARDS).default([]),
  updatedAt: z.string().trim().max(40).nullable().optional(),
  updatedBy: z.number().int().positive().nullable().optional(),
}).passthrough();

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
  isActive: boolean;
  startAt: string | null;
  endAt: string | null;
  sortOrder: number;
}

export interface PromotionalCarouselConfig {
  sectionTitle: string;
  sectionSubtitle: string;
  cards: PromotionalCard[];
  updatedAt?: string | null;
  updatedBy?: number | null;
}

export interface PublicPromotionalCard {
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

export interface PublicPromotionalCarouselConfig {
  sectionTitle: string;
  sectionSubtitle: string;
  cards: PublicPromotionalCard[];
}

/**
 * Starter campaigns. These are WMPC-owned images and locally generated
 * silent MP4/H.264 clips, not Amazon assets. They also give the offline
 * web preview a functional mixed-media rail before an admin publishes
 * their own cards.
 */
export const DEFAULT_PROMOTIONAL_CAROUSEL: PromotionalCarouselConfig = {
  sectionTitle: 'Promotions in motion',
  sectionSubtitle: DEFAULT_SECTION_SUBTITLE,
  cards: [
    {
      id: 'fresh-finds', type: 'image', intro: 'NEW SEASON PICKS', headline: 'Fresh finds for every day', offer: 'From ₦3,500', ctaLabel: 'Shop new arrivals', destination: '/products?sort=newest', backgroundColor: '#f8e8c8', imageUrl: '/images/marketplace-hero-purple.jpg', posterUrl: '', imageAlt: 'A curated collection of marketplace products', videoUrl: '', captionsUrl: '', captionsLabel: '', autoplay: false, loop: false, muted: false, showControls: false, isActive: true, startAt: null, endAt: null, sortOrder: 0,
    },
    {
      id: 'live-studio', type: 'video', intro: 'LIVE SHOPPING', headline: 'See it live before you buy', offer: 'Daily demos', ctaLabel: 'Watch live shopping', destination: '/live', backgroundColor: '#dcecf7', imageUrl: '', posterUrl: '/images/promotions/live-studio.jpg', imageAlt: 'Live shopping studio with presenter and product cameras', videoUrl: '/media/promotional-carousel/live-studio.mp4', captionsUrl: '/media/promotional-carousel/live-studio.en.vtt', captionsLabel: 'English', autoplay: false, loop: false, muted: false, showControls: true, isActive: true, startAt: null, endAt: null, sortOrder: 1,
    },
    {
      id: 'style-motion', type: 'muted_autoplay', intro: 'FASHION EDIT', headline: 'Style that moves you', offer: 'Up to 40% off', ctaLabel: 'Explore fashion', destination: '/products?category=fashion', backgroundColor: '#f9dfe8', imageUrl: '', posterUrl: '/images/commerce-hero-fashion.jpg', imageAlt: 'Fashion products arranged in a bright retail studio', videoUrl: '/media/promotional-carousel/fashion-motion.mp4', captionsUrl: '', captionsLabel: '', autoplay: true, loop: true, muted: true, showControls: true, isActive: true, startAt: null, endAt: null, sortOrder: 2,
    },
    {
      id: 'tech-upgrades', type: 'image', intro: 'TECH DEALS', headline: 'Upgrade your everyday', offer: 'Limited bundles', ctaLabel: 'Shop electronics', destination: '/products?category=electronics', backgroundColor: '#dff2e9', imageUrl: '/images/demo-products/sony-wh-1000xm5.jpg', posterUrl: '', imageAlt: 'Premium black over-ear headphones', videoUrl: '', captionsUrl: '', captionsLabel: '', autoplay: false, loop: false, muted: false, showControls: false, isActive: true, startAt: null, endAt: null, sortOrder: 3,
    },
    {
      id: 'business-sourcing', type: 'video', intro: 'WMPC FOR BUSINESS', headline: 'Source smarter, sell faster', offer: 'Bulk-ready offers', ctaLabel: 'Explore B2B', destination: '/b2b', backgroundColor: '#e8e1f7', imageUrl: '', posterUrl: '/images/b2b-hero-deals.jpg', imageAlt: 'Business products and wholesale packages on display', videoUrl: '/media/promotional-carousel/sourcing-motion.mp4', captionsUrl: '/media/promotional-carousel/sourcing.en.vtt', captionsLabel: 'English', autoplay: false, loop: false, muted: false, showControls: true, isActive: true, startAt: null, endAt: null, sortOrder: 4,
    },
    {
      id: 'home-refresh', type: 'muted_autoplay', intro: 'HOME REFRESH', headline: 'Make every room feel new', offer: 'This week only', ctaLabel: 'Shop home', destination: '/products?category=home-kitchen', backgroundColor: '#fff0c9', imageUrl: '', posterUrl: '/images/marketplace-hero-new.jpg', imageAlt: 'Bright home and lifestyle collection', videoUrl: '/media/promotional-carousel/home-motion.mp4', captionsUrl: '', captionsLabel: '', autoplay: true, loop: true, muted: true, showControls: true, isActive: true, startAt: null, endAt: null, sortOrder: 5,
    },
    {
      id: 'digital-now', type: 'image', intro: 'INSTANT ACCESS', headline: 'Digital picks, delivered now', offer: 'No shipping wait', ctaLabel: 'Browse digital', destination: '/products?category=digital', backgroundColor: '#dfe9ff', imageUrl: '/images/promotions/digital-products.jpg', posterUrl: '', imageAlt: 'Digital products and creative tools', videoUrl: '', captionsUrl: '', captionsLabel: '', autoplay: false, loop: false, muted: false, showControls: false, isActive: true, startAt: null, endAt: null, sortOrder: 6,
    },
  ],
};

function zodFailure(error: unknown): never {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    const path = issue?.path?.join('.') || 'card';
    throw new Error(`Invalid promotional carousel ${path}: ${issue?.message ?? 'invalid value'}`);
  }
  throw error instanceof Error ? error : new Error('Invalid promotional carousel');
}

/** Validate and normalize one admin card. Type-specific media invariants are enforced here. */
export function normalizePromotionalCard(input: unknown, index = 0): PromotionalCard {
  let raw: z.infer<typeof rawCardSchema>;
  try {
    raw = rawCardSchema.parse(input);
  } catch (error) {
    zodFailure(error);
  }

  const destination = raw.destination.trim();
  if (!safeHttpOrRelativeUrl(destination)) throw new Error(`Invalid promotional carousel destination at index ${index}`);
  const mediaFields = ['imageUrl', 'posterUrl', 'videoUrl', 'captionsUrl'] as const;
  for (const field of mediaFields) {
    const value = raw[field];
    if (value && !safeHttpOrRelativeUrl(value)) throw new Error(`Invalid promotional carousel ${field} at index ${index}`);
  }

  const isVideo = raw.type !== 'image';
  if (raw.type === 'image' && !raw.imageUrl) throw new Error(`Image card at index ${index} requires imageUrl`);
  if (isVideo && (!raw.posterUrl || !raw.videoUrl)) throw new Error(`Video card at index ${index} requires posterUrl and videoUrl`);

  const idSource = raw.id?.trim() || `${raw.headline.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'campaign'}-${index + 1}`;
  const id = (SAFE_ID.test(idSource) ? idSource : `campaign-${index + 1}`).slice(0, 80);
  let startAt: string | null = null;
  let endAt: string | null = null;
  try {
    startAt = raw.startAt ? normalizeDate(raw.startAt) : null;
    endAt = raw.endAt ? normalizeDate(raw.endAt) : null;
  } catch {
    throw new Error(`Invalid promotional campaign date at index ${index}`);
  }
  if (startAt && endAt && Date.parse(endAt) < Date.parse(startAt)) {
    throw new Error(`Promotional campaign at index ${index} ends before it starts`);
  }

  const mutedAutoplay = raw.type === 'muted_autoplay';
  return {
    id,
    type: raw.type,
    intro: raw.intro,
    headline: raw.headline,
    offer: raw.offer,
    ctaLabel: raw.ctaLabel || 'Shop now',
    destination: normalizeUrl(destination),
    backgroundColor: normalizeHex(raw.backgroundColor),
    imageUrl: raw.type === 'image' ? normalizeUrl(raw.imageUrl) : '',
    posterUrl: isVideo ? normalizeUrl(raw.posterUrl) : '',
    imageAlt: raw.imageAlt || `${raw.headline} promotional image`,
    videoUrl: isVideo ? normalizeUrl(raw.videoUrl) : '',
    captionsUrl: isVideo && raw.captionsUrl ? normalizeUrl(raw.captionsUrl) : '',
    captionsLabel: isVideo ? (raw.captionsLabel || 'Captions') : '',
    // Only the dedicated muted-autoplay format can autoplay. It is always
    // muted and always retains controls, even if an admin sends a bad flag.
    autoplay: mutedAutoplay,
    loop: Boolean(raw.loop),
    muted: mutedAutoplay || (raw.type === 'video' ? Boolean(raw.muted) : false),
    showControls: isVideo || Boolean(raw.showControls),
    isActive: raw.isActive !== false,
    startAt,
    endAt,
    sortOrder: index * 10,
  };
}

/** Validate an ordered card list; order is the array order, not client sortOrder. */
export function normalizePromotionalCards(input: unknown): PromotionalCard[] {
  if (!Array.isArray(input)) throw new Error('Promotional carousel cards must be an array');
  if (input.length > MAX_CARDS) throw new Error(`A carousel may contain at most ${MAX_CARDS} cards`);
  const cards = input.map((card, index) => normalizePromotionalCard(card, index));
  const seen = new Set<string>();
  for (const card of cards) {
    if (seen.has(card.id)) throw new Error(`Duplicate promotional carousel card id: ${card.id}`);
    seen.add(card.id);
  }
  return cards;
}

/** Validate the carousel portion of a homepage config write. */
export function normalizePromotionalCarouselConfig(input: unknown): PromotionalCarouselConfig {
  let raw: z.infer<typeof rawCarouselSchema>;
  try {
    raw = rawCarouselSchema.parse(input ?? {});
  } catch (error) {
    zodFailure(error);
  }
  return {
    sectionTitle: raw.sectionTitle,
    sectionSubtitle: raw.sectionSubtitle === LEGACY_DEFAULT_SECTION_SUBTITLE
      ? DEFAULT_SECTION_SUBTITLE
      : raw.sectionSubtitle,
    cards: normalizePromotionalCards(raw.cards),
    updatedAt: raw.updatedAt ?? null,
    updatedBy: raw.updatedBy ?? null,
  };
}

/** Inclusive start/end boundaries; an inactive card never becomes public. */
export function isPromotionalCardLive(card: Pick<PromotionalCard, 'isActive' | 'startAt' | 'endAt'>, now: Date = new Date()): boolean {
  if (!card.isActive) return false;
  const at = now.getTime();
  if (card.startAt && at < Date.parse(card.startAt)) return false;
  if (card.endAt && at > Date.parse(card.endAt)) return false;
  return true;
}

/** Strip admin-only fields and expired/unpublished cards from the public response. */
export function publicPromotionalCarouselConfig(
  config: PromotionalCarouselConfig,
  now: Date = new Date(),
): PublicPromotionalCarouselConfig {
  return {
    sectionTitle: config.sectionTitle,
    sectionSubtitle: config.sectionSubtitle,
    cards: config.cards.filter((card) => isPromotionalCardLive(card, now)).map(({
      id, type, intro, headline, offer, ctaLabel, destination, backgroundColor,
      imageUrl, posterUrl, imageAlt, videoUrl, captionsUrl, captionsLabel,
      autoplay, loop, muted, showControls,
    }) => ({
      id, type, intro, headline, offer, ctaLabel, destination, backgroundColor,
      imageUrl, posterUrl, imageAlt, videoUrl, captionsUrl, captionsLabel,
      autoplay, loop, muted, showControls,
    })),
  };
}

/** Validate a homepage config write without disturbing unrelated template config. */
export function validateHomepagePromotionalCarousel(config: Record<string, unknown>): Record<string, unknown> {
  if (!Object.prototype.hasOwnProperty.call(config, 'promotionalCarousel')) return config;
  return {
    ...config,
    promotionalCarousel: normalizePromotionalCarouselConfig(config.promotionalCarousel),
  };
}

/** Sanitize the existing public homepage payload; invalid config falls back to starter cards. */
export function withPublicPromotionalCarousel<T extends { config: unknown }>(
  homepage: T,
  now: Date = new Date(),
): T {
  const source = homepage.config && typeof homepage.config === 'object' && !Array.isArray(homepage.config)
    ? homepage.config as Record<string, unknown>
    : {};
  let adminConfig: PromotionalCarouselConfig;
  try {
    adminConfig = source.promotionalCarousel
      ? normalizePromotionalCarouselConfig(source.promotionalCarousel)
      : DEFAULT_PROMOTIONAL_CAROUSEL;
  } catch {
    adminConfig = DEFAULT_PROMOTIONAL_CAROUSEL;
  }
  return {
    ...homepage,
    config: {
      ...source,
      promotionalCarousel: publicPromotionalCarouselConfig(adminConfig, now),
    },
  };
}

/** Relative luminance contrast: keep headlines readable on any configured campaign color. */
export function readableTextColor(hex: string): string {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => `${c}${c}`).join('') : value;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '#111827';
  const channels = [0, 2, 4].map((offset) => parseInt(full.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  return luminance > 0.42 ? '#111827' : '#ffffff';
}
