import { describe, it, expect } from 'vitest';
import {
  resolveFlashPrice,
  flashStockAvailable,
  liveFlashBadge,
  type FlashSaleRowLike,
} from '../src/services/flashSale.service.js';
import { couponClaimDecision } from '../src/services/coupon.service.js';
import { featuredPlacementPrice, featuredReferenceFor } from '../src/services/monetization.service.js';
import { resolveOrderPricing, type OrderPricingFlashSale } from '../src/services/order.service.js';

// ============================================================
// Session 6 Deep Batch 2 — pure-helper coverage for the seams repaired in
// this session. NO database (project testing gate).
// ============================================================

const NOW = new Date('2026-08-09T12:00:00Z');

function saleRow(partial: Partial<FlashSaleRowLike> = {}): FlashSaleRowLike {
  return {
    product_id: 1,
    sale_price: 800,
    starts_at: new Date('2026-08-09T00:00:00Z'),
    ends_at: new Date('2026-08-10T00:00:00Z'),
    is_active: true,
    stock_limit: null,
    claimed_count: 0,
    ...partial,
  } as FlashSaleRowLike;
}

function product(partial: Record<string, unknown> = {}) {
  return {
    id: 1,
    vendor_id: 200,
    name: 'Test Product',
    price: 1000, // ₦
    stock: 50,
    status: 'ACTIVE',
    product_type: 'PHYSICAL',
    ...partial,
  };
}

describe('resolveFlashPrice (checkout pricing decision)', () => {
  it('base price when no sale exists', () => {
    const d = resolveFlashPrice(1000, null, NOW);
    expect(d).toEqual({ unitPrice: 1000, applies: false, exhausted: false, requiresClaim: false });
  });

  it('base price when the sale is inactive or outside its window', () => {
    expect(resolveFlashPrice(1000, saleRow({ is_active: false }), NOW).applies).toBe(false);
    expect(resolveFlashPrice(1000, saleRow({ starts_at: new Date('2026-08-10T00:00:00Z') }), NOW).applies).toBe(false);
    expect(resolveFlashPrice(1000, saleRow({ ends_at: new Date('2026-08-09T11:00:00Z') }), NOW).applies).toBe(false);
  });

  it('applies the sale price when live and below base (uncapped → no claim)', () => {
    const d = resolveFlashPrice(1000, saleRow(), NOW);
    expect(d.applies).toBe(true);
    expect(d.unitPrice).toBe(800);
    expect(d.requiresClaim).toBe(false);
  });

  it('requires an atomic claim when the sale is capped', () => {
    const d = resolveFlashPrice(1000, saleRow({ stock_limit: 10, claimed_count: 3 }), NOW);
    expect(d.applies).toBe(true);
    expect(d.requiresClaim).toBe(true);
  });

  it('flags exhausted when an in-window capped sale is sold out (checkout hard-fails)', () => {
    const d = resolveFlashPrice(1000, saleRow({ stock_limit: 5, claimed_count: 5 }), NOW);
    expect(d.exhausted).toBe(true);
    expect(d.applies).toBe(false);
  });

  it('ignores a sale priced at or above base (self-defeating config fails closed)', () => {
    expect(resolveFlashPrice(1000, saleRow({ sale_price: 1000 }), NOW).applies).toBe(false);
    expect(resolveFlashPrice(1000, saleRow({ sale_price: 1200 }), NOW).applies).toBe(false);
  });

  it('kobo-rounds the applied price', () => {
    const d = resolveFlashPrice(1000, saleRow({ sale_price: 799.999 }), NOW);
    expect(d.unitPrice).toBe(800);
  });
});

describe('flashStockAvailable', () => {
  it('false outside the window; true when uncapped; enforces cap + quantity', () => {
    expect(flashStockAvailable(saleRow({ ends_at: new Date('2026-08-09T11:00:00Z') }), 1, NOW)).toBe(false);
    expect(flashStockAvailable(saleRow(), 999, NOW)).toBe(true);
    expect(flashStockAvailable(saleRow({ stock_limit: 10, claimed_count: 8 }), 2, NOW)).toBe(true);
    expect(flashStockAvailable(saleRow({ stock_limit: 10, claimed_count: 8 }), 3, NOW)).toBe(false);
  });
});

describe('liveFlashBadge (storefront display enrichment)', () => {
  it('null when not live; badge fields when live', () => {
    expect(liveFlashBadge(null, NOW)).toBeNull();
    expect(liveFlashBadge(saleRow({ is_active: false }), NOW)).toBeNull();
    const badge = liveFlashBadge(saleRow({ stock_limit: 10, claimed_count: 4 }), NOW);
    expect(badge?.price).toBe(800);
    expect(badge?.stock_remaining).toBe(6);
    expect(liveFlashBadge(saleRow(), NOW)?.stock_remaining).toBeNull();
  });
});

describe('resolveOrderPricing × flash sales (server-authoritative repricing)', () => {
  const item = [{ productId: 1, quantity: 2 }];

  it('reprices a line from the live flash sale and marks the claim', () => {
    const map = new Map<number, OrderPricingFlashSale>([
      [1, saleRow({ stock_limit: 10 }) as unknown as OrderPricingFlashSale],
    ]);
    const priced = resolveOrderPricing(item, [product()], 200, map, NOW);
    expect(priced.lines[0].unitPrice).toBe(800);
    expect(priced.lines[0].lineTotal).toBe(1600);
    expect(priced.subtotal).toBe(1600);
    expect(priced.lines[0].flashApplied).toBe(true);
    expect(priced.flashClaims).toEqual([{ productId: 1, quantity: 2 }]);
  });

  it('uncapped live sale reprices without a claim row', () => {
    const map = new Map<number, OrderPricingFlashSale>([[1, saleRow() as unknown as OrderPricingFlashSale]]);
    const priced = resolveOrderPricing(item, [product()], 200, map, NOW);
    expect(priced.lines[0].unitPrice).toBe(800);
    expect(priced.flashClaims).toHaveLength(0);
  });

  it('an exhausted in-window sale hard-fails checkout (never silently charges base)', () => {
    const map = new Map<number, OrderPricingFlashSale>([
      [1, saleRow({ stock_limit: 1, claimed_count: 1 }) as unknown as OrderPricingFlashSale],
    ]);
    expect(() => resolveOrderPricing(item, [product()], 200, map, NOW)).toThrowError(/sold out/);
  });

  it('a null map preserves Session-4 behaviour exactly (base price, no claims)', () => {
    const legacy = resolveOrderPricing(item, [product()], 200);
    expect(legacy.lines[0].unitPrice).toBe(1000);
    expect(legacy.lines[0].flashApplied).toBeUndefined();
    expect(legacy.flashClaims).toHaveLength(0);
  });

  it('an expired sale leaves the line at base price', () => {
    const map = new Map<number, OrderPricingFlashSale>([
      [1, saleRow({ ends_at: new Date('2026-08-09T11:00:00Z') }) as unknown as OrderPricingFlashSale],
    ]);
    const priced = resolveOrderPricing(item, [product()], 200, map, NOW);
    expect(priced.lines[0].unitPrice).toBe(1000);
    expect(priced.flashClaims).toHaveLength(0);
  });
});

describe('couponClaimDecision (single claim row per user+coupon)', () => {
  it('CLAIM when no usage row exists', () => {
    expect(couponClaimDecision(null, 42)).toBe('CLAIM');
  });

  it('REPLAY when the existing row belongs to the SAME order (idempotent retry)', () => {
    expect(couponClaimDecision({ order_id: 42 }, 42)).toBe('REPLAY');
  });

  it('CONFLICT when the user already claimed on a DIFFERENT order', () => {
    expect(couponClaimDecision({ order_id: 41 }, 42)).toBe('CONFLICT');
  });

  it('CONFLICT when claiming without order context against an existing row', () => {
    expect(couponClaimDecision({ order_id: 41 }, null)).toBe('CONFLICT');
  });

  it('CLAIM is the only path that increments used_count (no inflation)', () => {
    const outcomes = [
      couponClaimDecision(null, 1),
      couponClaimDecision({ order_id: 1 }, 1),
      couponClaimDecision({ order_id: 2 }, 1),
    ];
    expect(outcomes.filter((o) => o === 'CLAIM')).toHaveLength(1);
  });
});

describe('featuredPlacementPrice (server rate-card pricing)', () => {
  const start = new Date('2026-08-09T00:00:00Z');

  it('bills whole days started (ceil), minimum 1 day', () => {
    const oneHour = featuredPlacementPrice(start, new Date(start.getTime() + 3_600_000), 1000);
    expect(oneHour).toEqual({ days: 1, price: 1000 });
    const sevenDays = featuredPlacementPrice(start, new Date(start.getTime() + 7 * 86_400_000), 1000);
    expect(sevenDays).toEqual({ days: 7, price: 7000 });
    const sevenPlus = featuredPlacementPrice(start, new Date(start.getTime() + 7 * 86_400_000 + 1), 1000);
    expect(sevenPlus.days).toBe(8);
  });

  it('kobo-rounds fractional rates', () => {
    const { price } = featuredPlacementPrice(start, new Date(start.getTime() + 3 * 86_400_000), 333.3333);
    expect(price).toBe(1000);
  });

  it('zero/negative windows price to zero (rejected by caller)', () => {
    expect(featuredPlacementPrice(start, start, 1000).price).toBe(0);
    expect(featuredPlacementPrice(start, new Date(start.getTime() - 1), 1000).days).toBe(0);
  });
});

describe('featuredReferenceFor (deterministic idempotency)', () => {
  it('same product + window → same reference (retry-safe)', () => {
    const a = featuredReferenceFor(7, new Date('2026-08-10T00:00:00Z'), new Date('2026-08-17T00:00:00Z'));
    const b = featuredReferenceFor(7, new Date('2026-08-10T00:00:00Z'), new Date('2026-08-17T00:00:00Z'));
    expect(a).toBe(b);
    expect(a).toContain('FEATURED-7-');
    const c = featuredReferenceFor(7, new Date('2026-08-11T00:00:00Z'), new Date('2026-08-17T00:00:00Z'));
    expect(c).not.toBe(a);
  });
});
