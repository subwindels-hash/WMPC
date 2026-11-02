import { readPrismaSchema } from './helpers/prismaSchema.js';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PROMO_CAROUSEL_DEFAULT_BACKGROUND,
  PROMO_CAROUSEL_MAX_CARDS,
  PROMO_CAROUSEL_NO_END,
  contrastRatio,
  normalizeCarouselOrder,
  normalizePromoCardInput,
  normalizePromoColor,
  normalizePromoImageUrl,
  normalizePromoInk,
  normalizePromoTargetUrl,
  pickLivePromoCards,
  promoCardStatus,
  promoCardView,
  resolvePromoInk,
  resolvePromoWindow,
  type PromoCardRow,
} from '../src/services/promoShoppingCarousel.service.js';

// ============================================================
// Promotional shopping carousel — cards are `banner_ads` rows under the
// HOMEPAGE_CAROUSEL placement. These tests pin the pure rules the homepage and
// the admin console both depend on: destination validation, colour/contrast,
// schedule derivation and ordering. Nothing here touches a database.
// ============================================================

const now = new Date('2026-10-27T12:00:00.000Z');

const baseInput = {
  title: 'Seasonal Offers',
  eyebrow: 'Festive season',
  body: 'Gifting and decor from verified vendors.',
  offer: 'Up to 40% off',
  imageUrl: '/images/promotions/carousel-seasonal.jpg',
  imageAlt: 'Gift boxes on an amber backdrop',
  backgroundColor: '#fde8c8',
  targetUrl: '/products?deals=1',
};

const baseRow: PromoCardRow = {
  id: 1,
  title: 'Seasonal Offers',
  image_url: '/images/promotions/carousel-seasonal.jpg',
  target_url: '/products?deals=1',
  start_at: new Date('2026-01-01T00:00:00.000Z'),
  end_at: PROMO_CAROUSEL_NO_END,
  is_active: true,
  eyebrow: 'Festive season',
  body: 'Gifting and decor from verified vendors.',
  offer_text: 'Up to 40% off',
  image_alt: 'Gift boxes on an amber backdrop',
  background_color: '#fde8c8',
  ink: 'DARK',
  display_order: 0,
  archived_at: null,
  created_at: new Date('2026-01-01T00:00:00.000Z'),
  updated_at: new Date('2026-01-02T00:00:00.000Z'),
};

describe('promotional carousel — destination validation', () => {
  it('accepts internal routes and full http(s) URLs', () => {
    expect(normalizePromoTargetUrl('/products?deals=1')).toBe('/products?deals=1');
    expect(normalizePromoTargetUrl('/search?q=home%20%26%20kitchen')).toBe('/search?q=home%20%26%20kitchen');
    expect(normalizePromoTargetUrl('https://windels.example/campaign')).toBe('https://windels.example/campaign');
    expect(normalizePromoTargetUrl('http://localhost:3000/deals')).toBe('http://localhost:3000/deals');
  });

  it('rejects executable, protocol-relative, credential-bearing and malformed destinations', () => {
    for (const bad of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:text/html;base64,PHNjcmlwdD4=',
      'vbscript:msgbox',
      '//evil.example/steal',
      '/\\evil.example',
      'https://user:pass@evil.example',
      'products',
      '   ',
      '/path with spaces',
    ]) {
      expect(() => normalizePromoTargetUrl(bad), `expected ${bad} to be rejected`).toThrow();
    }
  });

  it('rejects an empty or non-string destination', () => {
    expect(() => normalizePromoTargetUrl(undefined)).toThrow();
    expect(() => normalizePromoTargetUrl(42)).toThrow();
  });
});

describe('promotional carousel — artwork validation', () => {
  it('accepts local uploads, curated artwork and https CDNs', () => {
    expect(normalizePromoImageUrl('/uploads/1730000000-abc.jpg')).toBe('/uploads/1730000000-abc.jpg');
    expect(normalizePromoImageUrl('/images/promotions/carousel-deals.jpg')).toBe('/images/promotions/carousel-deals.jpg');
    expect(normalizePromoImageUrl('https://cdn.example/card.webp')).toBe('https://cdn.example/card.webp');
  });

  it('rejects protocol-relative, javascript and empty artwork', () => {
    expect(() => normalizePromoImageUrl('//evil.example/x.jpg')).toThrow();
    expect(() => normalizePromoImageUrl('javascript:alert(1)')).toThrow();
    expect(() => normalizePromoImageUrl('')).toThrow();
    expect(() => normalizePromoImageUrl(null)).toThrow();
  });
});

describe('promotional carousel — colour and contrast', () => {
  it('normalizes hex colours and rejects anything else', () => {
    expect(normalizePromoColor('#ABC')).toBe('#aabbcc');
    expect(normalizePromoColor('#FDE8C8')).toBe('#fde8c8');
    expect(normalizePromoColor(undefined)).toBe(PROMO_CAROUSEL_DEFAULT_BACKGROUND);
    expect(() => normalizePromoColor('red')).toThrow();
    expect(() => normalizePromoColor('#12345')).toThrow();
    expect(() => normalizePromoColor('rgb(0,0,0)')).toThrow();
  });

  it('resolves the readable ink for a background', () => {
    expect(resolvePromoInk('#ffffff')).toBe('DARK');
    expect(resolvePromoInk('#fde8c8')).toBe('DARK');
    expect(resolvePromoInk('#0f172a')).toBe('LIGHT');
    expect(contrastRatio('#111827', '#ffffff')).toBeCloseTo(17.74, 1);
  });

  it('honours an explicit ink only while it remains legible', () => {
    expect(normalizePromoInk('AUTO', '#fde8c8')).toBe('DARK');
    expect(normalizePromoInk(undefined, '#0f172a')).toBe('LIGHT');
    expect(normalizePromoInk('LIGHT', '#0f172a')).toBe('LIGHT');
    expect(() => normalizePromoInk('DARK', '#0f172a')).toThrow(/contrast/i);
    expect(() => normalizePromoInk('PURPLE', '#ffffff')).toThrow();
  });
});

describe('promotional carousel — copy and schedule', () => {
  it('normalizes copy and strips control characters', () => {
    const normalized = normalizePromoCardInput({ ...baseInput, title: '  Spring\u0000 SALE  ', eyebrow: '   ' }, now);
    expect(normalized.title).toBe('Spring SALE');
    // An empty optional line is stored as null, never as an empty string.
    expect(normalized.eyebrow).toBeNull();
    expect(() => normalizePromoCardInput({ ...baseInput, title: '   ' }, now)).toThrow();
    expect(() => normalizePromoCardInput({ ...baseInput, title: 'x'.repeat(121) }, now)).toThrow();
  });

  it('treats an absent end date as open-ended and rejects an inverted window', () => {
    const open = resolvePromoWindow({}, now);
    expect(open.startAt.toISOString()).toBe(now.toISOString());
    expect(open.endAt.getTime()).toBe(PROMO_CAROUSEL_NO_END.getTime());

    const scheduled = resolvePromoWindow({ startAt: '2026-11-01T00:00:00Z', endAt: '2026-11-30T00:00:00Z' }, now);
    expect(scheduled.startAt.toISOString()).toBe('2026-11-01T00:00:00.000Z');

    expect(() => resolvePromoWindow({ startAt: '2026-12-01T00:00:00Z', endAt: '2026-11-01T00:00:00Z' }, now)).toThrow(/after/i);
    expect(() => resolvePromoWindow({ startAt: 'not-a-date' }, now)).toThrow();
  });

  it('derives card status from the switch, the archive flag and the window', () => {
    expect(promoCardStatus(baseRow, now)).toBe('LIVE');
    expect(promoCardStatus({ ...baseRow, is_active: false }, now)).toBe('INACTIVE');
    expect(promoCardStatus({ ...baseRow, start_at: new Date('2026-12-01T00:00:00Z') }, now)).toBe('SCHEDULED');
    expect(promoCardStatus({ ...baseRow, end_at: new Date('2026-10-01T00:00:00Z') }, now)).toBe('EXPIRED');
    expect(promoCardStatus({ ...baseRow, archived_at: new Date() }, now)).toBe('ARCHIVED');
  });
});

describe('promotional carousel — ordering and serialization', () => {
  it('serves only live cards in display order and caps the rail', () => {
    const rows: PromoCardRow[] = [
      { ...baseRow, id: 3, title: 'Third', display_order: 2 },
      { ...baseRow, id: 1, title: 'First', display_order: 0 },
      { ...baseRow, id: 2, title: 'Second', display_order: 1 },
      { ...baseRow, id: 4, title: 'Paused', display_order: 3, is_active: false },
      { ...baseRow, id: 5, title: 'Removed', display_order: 4, archived_at: new Date() },
    ];
    expect(pickLivePromoCards(rows, now).map((row) => row.title)).toEqual(['First', 'Second', 'Third']);
    expect(pickLivePromoCards(rows, now, 2).map((row) => row.title)).toEqual(['First', 'Second']);
    expect(pickLivePromoCards(rows, now).length).toBeLessThanOrEqual(PROMO_CAROUSEL_MAX_CARDS);
    // Ordering must not mutate the rows the caller passed in.
    expect(rows.map((row) => row.id)).toEqual([3, 1, 2, 4, 5]);
  });

  it('serializes the open-ended sentinel back to a null end date', () => {
    const view = promoCardView(baseRow, now);
    expect(view.endAt).toBeNull();
    expect(view.status).toBe('LIVE');
    expect(view.imageAlt).toBe('Gift boxes on an amber backdrop');
    expect(view.offer).toBe('Up to 40% off');
    expect(view.backgroundColor).toBe('#fde8c8');
    expect(view.ink).toBe('DARK');
  });

  it('falls back to the headline for alt text and degrades a bad colour instead of throwing', () => {
    const view = promoCardView({ ...baseRow, image_alt: null, background_color: 'not-a-colour', ink: null }, now);
    expect(view.imageAlt).toBe('Seasonal Offers');
    expect(view.backgroundColor).toBe(PROMO_CAROUSEL_DEFAULT_BACKGROUND);
    expect(view.ink).toBe('DARK');
  });

  it('rejects duplicate, unknown or non-positive ids in a reorder request', () => {
    expect(normalizeCarouselOrder([3, 1, 2])).toEqual([3, 1, 2]);
    expect(normalizeCarouselOrder(['4', '5'])).toEqual([4, 5]);
    expect(() => normalizeCarouselOrder([1, 1])).toThrow();
    expect(() => normalizeCarouselOrder([0])).toThrow();
    expect(() => normalizeCarouselOrder([])).toThrow();
    expect(() => normalizeCarouselOrder('1,2')).toThrow();
  });
});

describe('promotional carousel — schema, migration and routing contract', () => {
  const backendRoot = path.resolve(__dirname, '..');

  it('extends the existing banner authority instead of adding a parallel table', () => {
    const schema = readPrismaSchema();
    const bannerBlock = /^model BannerAd \{(.*?)^\}/ms.exec(schema)?.[1] ?? '';
    expect(bannerBlock).toContain('HOMEPAGE_CAROUSEL');
    for (const column of ['eyebrow', 'body', 'offer_text', 'image_alt', 'background_color', 'ink', 'display_order', 'archived_at']) {
      expect(bannerBlock, `BannerAd is missing ${column}`).toMatch(new RegExp(`\\b${column}\\b`));
    }
    // No duplicate promotional model was introduced for the carousel.
    expect(schema).not.toMatch(/^model Promo(Card|Carousel)/m);
  });

  it('ships an additive, idempotent migration for the new columns', () => {
    const sql = fs.readFileSync(
      path.join(backendRoot, 'prisma/migrations/20261027140000_promotional_shopping_carousel/migration.sql'),
      'utf8',
    );
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS "display_order"/);
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS "background_color"/);
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS "banner_ads_placement_is_active_display_order_idx"/);
    // The migration must never drop or rewrite existing banner data. Comments
    // are stripped first: the header documents a rollback (which necessarily
    // mentions DROP COLUMN) and that documentation is not an executed statement.
    const statements = sql.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n');
    expect(statements).not.toMatch(/DROP TABLE|DROP COLUMN|DELETE FROM|UPDATE "banner_ads" SET/i);
  });

  it('registers the carousel routes under the existing monetization mount', () => {
    const routes = fs.readFileSync(path.join(backendRoot, 'src/routes/monetization.routes.ts'), 'utf8');
    expect(routes).toContain("router.get('/promotions'");
    expect(routes).toContain("'/admin/promotions/preview'");
    expect(routes).toContain("'/admin/promotions/order'");
    expect(routes).toContain("'/admin/promotions/media'");
    // Admin writes are RBAC-guarded, and the literal paths are declared before
    // the '/:id' param route so they cannot be shadowed.
    expect(routes.indexOf("'/admin/promotions/order'")).toBeLessThan(routes.indexOf("'/admin/promotions/:id'"));
    const adminWrites = routes.split('\n').filter((line) => line.includes("'/admin/promotions"));
    for (const line of adminWrites) {
      expect(line).toContain("requireRoles('ADMIN', 'SUPER_ADMIN'");
    }
  });
});
