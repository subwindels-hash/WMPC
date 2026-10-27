// ============================================================
// WMPC — Promotional shopping carousel: card contract + pure helpers
//
// The homepage rail renders `BannerAd` rows from the HOMEPAGE_CAROUSEL
// placement (served by GET /monetization/promotions and shaped by
// backend/src/services/promoShoppingCarousel.service.ts).
//
// Everything in this module is pure so the ordering, ink and
// "which cards may be shown" rules can be tested without a browser, a
// database or a network. The component (PromoShoppingCarousel.tsx) owns the
// DOM behaviour: scrolling, arrows, keyboard and lazy images.
//
// WEB ONLY: this rail is part of the web marketplace homepage. The native
// mobile app does not import it.
// ============================================================

/** One promotional card exactly as the API serializes it. */
export interface PromoCard {
  id: number;
  title: string;
  eyebrow?: string | null;
  body?: string | null;
  offer?: string | null;
  imageUrl: string;
  imageAlt?: string | null;
  /** `#rrggbb` card background chosen by the administrator. */
  backgroundColor?: string | null;
  /** Foreground treatment resolved server-side from the background. */
  ink?: 'DARK' | 'LIGHT' | null;
  targetUrl: string;
  startAt?: string | null;
  endAt?: string | null;
  displayOrder?: number;
  status?: 'LIVE' | 'SCHEDULED' | 'EXPIRED' | 'INACTIVE' | 'ARCHIVED';
  isActive?: boolean;
}

export const PROMO_CAROUSEL_LIMIT = 12;
export const PROMO_CAROUSEL_DEFAULT_BACKGROUND = '#fff4e5';
export const PROMO_SHOPPING_DEFAULT_COPY = {
  title: "Today's promotions",
  subtitle: 'Discover seasonal favourites, standout deals, and fresh finds from trusted WMPC sellers.',
} as const;

export type PromoImageFit = 'cover' | 'contain';

function channelLuminance(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2.1 relative luminance of a `#rgb`/`#rrggbb` colour; 0 when invalid. */
export function luminance(hex: string): number {
  const value = hex.trim().toLowerCase();
  const expanded = /^#([0-9a-f]){3}$/.test(value)
    ? `#${value.slice(1).split('').map((c) => c + c).join('')}`
    : value;
  if (!/^#([0-9a-f]){6}$/.test(expanded)) return 0;
  const r = parseInt(expanded.slice(1, 3), 16);
  const g = parseInt(expanded.slice(3, 5), 16);
  const b = parseInt(expanded.slice(5, 7), 16);
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

/** WCAG 2.1 contrast ratio between two colours (1–21). */
export function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * The readable foreground for a background, mirroring the backend rule.
 *
 * The API already resolves and returns `ink`, but the rail recomputes it from
 * the colour it is actually about to paint: if the two ever disagree (a stale
 * cached payload, a hand-edited row), the text stays legible rather than
 * trusting a value that no longer matches the surface.
 */
export function inkFor(background: string): 'DARK' | 'LIGHT' {
  const backgroundColor = background || PROMO_CAROUSEL_DEFAULT_BACKGROUND;
  return contrast('#111827', backgroundColor) >= contrast('#ffffff', backgroundColor) ? 'DARK' : 'LIGHT';
}

/** Tailwind colour classes for a card's foreground treatment. */
export function inkClasses(ink: 'DARK' | 'LIGHT'): { heading: string; body: string; eyebrow: string; offer: string } {
  return ink === 'LIGHT'
    ? {
        heading: 'text-white',
        body: 'text-white/85',
        eyebrow: 'text-white/80',
        offer: 'bg-white text-slate-900',
      }
    : {
        heading: 'text-[#1f2937]',
        body: 'text-[#1f2937]/75',
        eyebrow: 'text-[#1f2937]/70',
        offer: 'bg-white/85 text-[#1f2937]',
      };
}

/** True when the card is active and inside its (optional) schedule. */
export function isCardLive(card: PromoCard, now: Date = new Date()): boolean {
  if (card.isActive === false) return false;
  if (card.status && card.status !== 'LIVE') return false;
  const start = card.startAt ? Date.parse(card.startAt) : Number.NaN;
  const end = card.endAt ? Date.parse(card.endAt) : Number.NaN;
  if (Number.isFinite(start) && now.getTime() < start) return false;
  if (Number.isFinite(end) && now.getTime() > end) return false;
  return true;
}

/**
 * The cards the rail may render, in display order.
 *
 * Sorting falls back to `displayOrder` → title → id so the order is total and
 * stable: two cards sharing a display order can never swap places between
 * renders (which would look like a jump to a shopper mid-session).
 */
export function visibleCards(cards: readonly PromoCard[], now: Date = new Date(), limit = PROMO_CAROUSEL_LIMIT): PromoCard[] {
  return cards
    .filter((card) => Boolean(card?.title) && Boolean(card?.imageUrl) && Boolean(card?.targetUrl))
    .filter((card) => isCardLive(card, now))
    .slice()
    .sort((a, b) => {
      const order = (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
      if (order !== 0) return order;
      const title = a.title.localeCompare(b.title);
      if (title !== 0) return title;
      return a.id - b.id;
    })
    .slice(0, Math.max(0, limit));
}

/** Coerces an unknown API payload into cards (never throws on bad shape). */
export function toCards(payload: unknown): PromoCard[] {
  if (!Array.isArray(payload)) return [];
  return payload
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      id: Number(item.id) || 0,
      title: String(item.title ?? ''),
      eyebrow: (item.eyebrow as string | null) ?? null,
      body: (item.body as string | null) ?? null,
      offer: (item.offer as string | null) ?? null,
      imageUrl: String(item.imageUrl ?? item.image_url ?? ''),
      imageAlt: (item.imageAlt as string | null) ?? (item.image_alt as string | null) ?? null,
      backgroundColor: (item.backgroundColor as string | null) ?? (item.background_color as string | null) ?? null,
      ink: ((item.ink as string | null)?.toUpperCase() as 'DARK' | 'LIGHT' | null) ?? null,
      targetUrl: String(item.targetUrl ?? item.target_url ?? ''),
      startAt: (item.startAt as string | null) ?? (item.start_at as string | null) ?? null,
      endAt: (item.endAt as string | null) ?? (item.end_at as string | null) ?? null,
      displayOrder: Number(item.displayOrder ?? item.display_order ?? 0) || 0,
      status: (item.status as PromoCard['status']) ?? undefined,
      isActive: item.isActive === undefined ? (item.is_active as boolean | undefined) : Boolean(item.isActive),
    }))
    .filter((card) => card.id > 0 && card.title !== '' && card.imageUrl !== '' && card.targetUrl !== '');
}

/**
 * Curated fallback rail.
 *
 * Used ONLY when the promotions endpoint returns nothing usable (a brand-new
 * database that has not been seeded, or a read failure). It mirrors the seeded
 * cards so the homepage layout never collapses to an empty white panel — the
 * same fallback posture as the marketplace feed, which falls back to demo
 * products. Administrator-managed cards always win.
 */
export const DEFAULT_PROMO_CARDS: PromoCard[] = [
  {
    id: -1, title: 'Seasonal Offers', eyebrow: 'Festive season',
    body: 'Gifting, decor and festive essentials from verified vendors.', offer: 'Up to 40% off',
    imageUrl: '/images/promotions/carousel-seasonal.jpg',
    imageAlt: 'Wrapped gift boxes, baubles and a paper shopping bag on a warm amber backdrop',
    backgroundColor: '#fde8c8', targetUrl: '/products?deals=1', displayOrder: 0, isActive: true,
  },
  {
    id: -2, title: 'New Season Fashion', eyebrow: 'Fashion & style',
    body: 'Denim, bags, sneakers and accessories for the new season.', offer: 'From ₦4,500',
    imageUrl: '/images/promotions/carousel-fashion.jpg',
    imageAlt: 'Folded denim jacket, leather handbag, white sneakers and sunglasses flat-lay',
    backgroundColor: '#fbdcd8', targetUrl: '/search?q=fashion', displayOrder: 1, isActive: true,
  },
  {
    id: -3, title: 'Tech That Keeps Up', eyebrow: 'Electronics',
    body: 'Headphones, wearables and devices with verified warranty.', offer: 'Save 25%',
    imageUrl: '/images/promotions/carousel-electronics.jpg',
    imageAlt: 'Wireless headphones, a smartwatch and a smartphone on a pale blue backdrop',
    backgroundColor: '#d8e6fb', targetUrl: '/search?q=electronics', displayOrder: 2, isActive: true,
  },
  {
    id: -4, title: 'Home Essentials', eyebrow: 'Home & kitchen',
    body: 'Everyday comforts, storage and kitchenware that lasts.', offer: 'Bundle & save',
    imageUrl: '/images/promotions/carousel-home.jpg',
    imageAlt: 'Folded linens, a ceramic mug, a small plant and a woven basket on sage green',
    backgroundColor: '#dcece0', targetUrl: '/search?q=home%20%26%20kitchen', displayOrder: 3, isActive: true,
  },
  {
    id: -5, title: 'Deals of the Week', eyebrow: 'Featured deals',
    body: 'Hand-picked markdowns refreshed every Monday morning.', offer: 'Limited stock',
    imageUrl: '/images/promotions/carousel-deals.jpg',
    imageAlt: 'Shopping bags, a price tag and packaged boxes on a soft lilac backdrop',
    backgroundColor: '#e3dcfb', targetUrl: '/deals', displayOrder: 4, isActive: true,
  },
  {
    id: -6, title: 'Beauty & Self-Care', eyebrow: 'Beauty',
    body: 'Skincare and personal care from trusted beauty sellers.', offer: 'Buy 2, get 1',
    imageUrl: '/images/promotions/carousel-beauty.jpg',
    imageAlt: 'Skincare bottles, a cream jar, a folded towel and eucalyptus on soft peach',
    backgroundColor: '#fbe0d3', targetUrl: '/search?q=beauty', displayOrder: 5, isActive: true,
  },
];
