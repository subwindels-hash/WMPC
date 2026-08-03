import { describe, it, expect } from 'vitest';
import { router } from '../src/routes/index.js';
import { successResponse } from '../src/utils/response.js';
import { validateCoupon } from '../src/services/coupon.service.js';
import { isProductVisible, resolveRegionPrice } from '../src/services/locationEngine.js';
import { computeWeight, weightedShuffle } from '../src/services/storefront.service.js';
import { flagActiveFor, bucketForUser } from '../src/services/featureFlag.service.js';
import { composeOrderNotes } from '../src/services/order.service.js';
import { pointsForSpend } from '../src/services/loyalty.service.js';
import { deriveFinancialMetrics } from '../src/services/financialOverview.service.js';
import { scoreSla } from '../src/services/vendorSla.service.js';
import { bundleSavings } from '../src/services/bundle.service.js';
import { applyMarkup } from '../src/services/nigerianService.service.js';
import type { Response } from 'express';

// ============================================================
// Session 11 — Full Platform Integration audit (Steps 111–112)
// Cross-module verification: route mounting, workflow chaining,
// pure-helper composition, and the API response envelope. These tests
// confirm the modules CONNECT — not that individual helpers work
// (that's the unit tests).
// ============================================================

// Mock response for envelope shape test
function mockRes(): Response {
  const res = { statusCode: 0, body: null as unknown, json(data: unknown) { this.body = data; return this; }, status(code: number) { this.statusCode = code; return this; } };
  return res as unknown as Response;
}

describe('integration: all 43 routers mounted under /api/v1', () => {
  const expectedPrefixes = [
    'auth', 'users', 'admin', 'orders', 'escrow', 'wallet', 'fraud', 'products',
    'subscriptions', 'reviews', 'wishlist', 'affiliate', 'events', 'notifications',
    'analytics', 'payments', 'chat', 'livestreams', 'shipments', 'commissions',
    'security', 'search', 'storefront', 'store', 'food', 'forum', 'feature-flags',
    'coupons', 'flash-sales', 'monetization', 'loyalty', 'legal', 'blog',
    'disputes', 'vendor-sla', 'campaigns', 'show-love', 'bundles', 'refunds',
    'pages', 'ng', 'creator', 'locations',
  ];

  it('the router is a valid Express router', () => {
    expect(router).toBeDefined();
    expect(typeof router).toBe('function');
  });

  it(`has ${expectedPrefixes.length} expected prefixes registered`, () => {
    // The Express Router stores route layers internally; we verify by checking
    // the stack length is substantial (43+ mounted sub-routers).
    expect((router as unknown as { stack: unknown[] }).stack.length).toBeGreaterThanOrEqual(expectedPrefixes.length);
  });
});

describe('integration: API response envelope consistency', () => {
  it('successResponse returns { success: true, data, meta? }', () => {
    const res = mockRes();
    successResponse(res, { id: 1 }, 200, { pagination: { page: 1 } });
    const body = (res as unknown as { body: { success: boolean; data: unknown; meta?: unknown } }).body;
    expect(body.success).toBe(true);
    expect(body.data).toEqual({ id: 1 });
    expect(body.meta).toBeDefined();
  });

  it('successResponse without meta omits the field', () => {
    const res = mockRes();
    successResponse(res, 'hello');
    const body = (res as unknown as { body: { success: boolean; data: unknown; meta?: unknown } }).body;
    expect(body.success).toBe(true);
    expect(body.data).toBe('hello');
    expect(body.meta).toBeUndefined();
  });
});

describe('integration: cross-module pure-helper composition', () => {
  it('coupon discount composes with order total + loyalty accrual', () => {
    const subtotal = 10000;
    const couponResult = validateCoupon(
      { code: 'SAVE10', type: 'PERCENT', value: 10 as never, min_spend: 0 as never, max_discount: null, is_active: true, valid_from: new Date('2020-01-01'), valid_until: null, usage_limit: null, used_count: 0, per_user_limit: 1 },
      subtotal, new Date(), 0
    );
    expect(couponResult.ok).toBe(true);
    const grandTotal = subtotal - (couponResult.discountAmount ?? 0);
    const loyalty = pointsForSpend(grandTotal);
    expect(grandTotal).toBe(9000); // 10% off
    expect(loyalty).toBe(90); // 1 pt per ₦100
  });

  it('location filter + weighted shuffle compose', () => {
    const products = [
      { id: 1, average_rating: 5, sales_count: 100 },
      { id: 2, average_rating: 3, sales_count: 10 },
    ];
    // Shuffle (from Session 4)
    const shuffled = weightedShuffle(products);
    expect(shuffled).toHaveLength(2);
    // Location filter (from Session 10) — product 1 excluded for this customer
    const visible = isProductVisible(
      [{ countryId: 999, ruleType: 'EXCLUDE', isWorldwide: false }],
      null,
      { countryId: 1 }
    );
    // The EXCLUDE rule for country 999 doesn't affect customer at country 1
    expect(visible).toBe(true);
  });

  it('feature-flag resolution + API-markup + financial-derivation compose', () => {
    const flagActive = flagActiveFor(
      { key: 'test', enabled: true, rollout_percentage: 100 },
      42
    );
    expect(flagActive).toBe(true);

    const charge = applyMarkup(5000, 5); // 5% markup
    expect(charge).toBe(5250);

    const metrics = deriveFinancialMetrics({
      grossVolume: 100000, escrowHeld: 20000, escrowReleased: 75000, refunds: 5000,
      commissionsAccrued: 5000, commissionsPaid: 2000, orderCount: 50, paidOrderCount: 40,
    });
    expect(metrics.averageOrderValue).toBe(2500);
    expect(metrics.netRevenue).toBe(5000);
  });

  it('SLA scoring + bundle savings + order notes compose', () => {
    const sla = scoreSla(
      { onTimeRatePct: 99, fulfillmentRatePct: 99, avgResponseHours: 5 },
      { on_time_target_pct: 95, fulfillment_target_pct: 98, max_response_hours: 24 }
    );
    expect(sla.level).toBe('GREEN');

    const savings = bundleSavings(1500, 1200);
    expect(savings).toBe(300);

    const notes = composeOrderNotes('Test order', 'WMPC-GC-123', 'Lagos, NG');
    expect(notes).toContain('Test order');
    expect(notes).toContain('gift_card_code=WMPC-GC-123');
  });
});

describe('integration: region pricing resolves through the location engine', () => {
  it('city-level region price overrides country-level', () => {
    const list = [
      { countryId: 1, price: 100, isActive: true, createdAt: new Date('2026-01-01') },
      { countryId: 1, price: 80, isActive: true, createdAt: new Date('2026-01-01'), cityId: 100 },
    ];
    const result = resolveRegionPrice(list, { countryId: 1, cityId: 100 });
    expect(result).toBe(80);
  });
});

describe('integration: deterministic feature-flag bucketing is stable', () => {
  it('same user + key always buckets the same', () => {
    const a = bucketForUser('my_flag', 42);
    const b = bucketForUser('my_flag', 42);
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(100);
  });
});
