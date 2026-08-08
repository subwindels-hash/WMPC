import { describe, it, expect } from 'vitest';
import { computeAvailable, isLowStock, shouldRestock, transactionBalance } from '../src/services/productInventory.service.js';
import { effectivePrice, priceHistoryNote } from '../src/services/productPricing.service.js';
import { autoSeoFromProduct, computeSeoScore } from '../src/services/productSeo.service.js';
import { canTransitionStatus, APPROVAL_TRANSITIONS } from '../src/services/productApproval.service.js';
import { generateInstallmentSchedule, outstandingBalance, isOverdue } from '../src/services/installment.service.js';
import { detectAppointmentConflict, slotWithinAvailability } from '../src/services/appointment.service.js';
import { bundleSavings, itemsTotal, computeCourseProgress, resolveRegionPricing, shippingRate } from '../src/services/unifiedProduct.service.js';
import { courseProgressPct, canAccessLesson } from '../src/services/courseLesson.service.js';
import { computeWatchPct } from '../src/services/streamSession.service.js';
import { canModerate, scoreCommunityHealth } from '../src/services/communityMember.service.js';
import { hasMinimumCaptures } from '../src/services/productMedia.service.js';

describe('inventory engine', () => {
  it('computeAvailable subtracts reserved + damaged', () => {
    expect(computeAvailable(100, 10, 5)).toBe(85);
    expect(computeAvailable(10, 5, 10)).toBe(0);
  });
  it('isLowStock', () => {
    expect(isLowStock(3, 5)).toBe(true);
    expect(isLowStock(10, 5)).toBe(false);
  });
  it('shouldRestock', () => {
    expect(shouldRestock(5, 10)).toBe(true);
    expect(shouldRestock(15, 10)).toBe(false);
  });
  it('transactionBalance', () => {
    expect(transactionBalance(10, 5, 'IN')).toBe(15);
    expect(transactionBalance(10, 5, 'OUT')).toBe(5);
    expect(transactionBalance(10, 20, 'OUT')).toBe(0);
    expect(transactionBalance(10, 50, 'ADJUSTMENT')).toBe(50);
  });
});

describe('pricing engine', () => {
  it('effectivePrice picks lowest valid quantity rule', () => {
    const price = effectivePrice({
      basePrice: 1000,
      quantity: 5,
      rules: [
        { rule_type: 'quantity', min_qty: 1, max_qty: null, price: 1000, is_active: true },
        { rule_type: 'quantity', min_qty: 5, max_qty: null, price: 800, is_active: true },
      ],
    });
    expect(price).toBe(800);
  });
  it('priceHistoryNote formats', () => {
    expect(priceHistoryNote(100, 120, 'Promo')).toContain('100 → 120');
  });
});

describe('seo generation', () => {
  it('autoSeoFromProduct creates title/desc/slug', () => {
    const seo = autoSeoFromProduct({ name: 'Test Product', description: 'Great product description for testing', categoryName: 'Electronics', brandName: 'WMPC', tags: ['tech'] });
    expect(seo.seo_title).toContain('Test Product');
    expect(seo.slug).toBe('test-product');
    expect(seo.meta_keywords.length).toBeGreaterThan(0);
  });
  it('computeSeoScore', () => {
    expect(computeSeoScore({ title: 'A very long SEO title that is at least thirty chars', description: 'A description that is more than one hundred characters long to test seo scoring and ensure it passes the threshold', keywords: ['a','b','c'], images: 2 })).toBeGreaterThan(50);
  });
});

describe('approval workflow', () => {
  it('canTransitionStatus validates transitions', () => {
    expect(canTransitionStatus('DRAFT', 'PENDING_REVIEW')).toBe(true);
    expect(canTransitionStatus('DRAFT', 'PUBLISHED')).toBe(false);
    expect(canTransitionStatus('PUBLISHED', 'FEATURED')).toBe(true);
    expect(APPROVAL_TRANSITIONS.DRAFT).toContain('PENDING_REVIEW');
  });
});

describe('installment schedule', () => {
  it('generateInstallmentSchedule splits correctly', () => {
    const schedules = generateInstallmentSchedule({ totalAmount: 10000, depositAmount: 1000, installments: 3 });
    expect(schedules).toHaveLength(3);
    const sum = schedules.reduce((s, it) => s + it.amount, 0);
    expect(sum).toBe(9000);
  });
  it('outstandingBalance', () => {
    expect(outstandingBalance([{ amount: 100, is_paid: false }, { amount: 200, is_paid: true }])).toBe(100);
  });
  it('isOverdue', () => {
    expect(isOverdue(new Date(Date.now() - 100000), false)).toBe(true);
    expect(isOverdue(new Date(Date.now() + 100000), false)).toBe(false);
  });
});

describe('appointment conflict', () => {
  it('detectAppointmentConflict finds overlap', () => {
    const existing = [{ slot_start: new Date('2026-08-10T09:00:00Z'), slot_end: new Date('2026-08-10T10:00:00Z') }];
    const conflict = { slot_start: new Date('2026-08-10T09:30:00Z'), slot_end: new Date('2026-08-10T10:30:00Z') };
    expect(detectAppointmentConflict(existing, conflict)).toBe(true);
    const noConflict = { slot_start: new Date('2026-08-10T10:00:00Z'), slot_end: new Date('2026-08-10T11:00:00Z') };
    expect(detectAppointmentConflict(existing, noConflict)).toBe(false);
  });
  it('slotWithinAvailability checks day/slot', () => {
    const avail = { days: [1,2,3,4,5], slots: ['09:00','11:00'], buffer_min: 15 };
    const monday9 = new Date('2026-08-10T09:00:00Z'); // 2026-08-10 is Monday
    expect(slotWithinAvailability(monday9, avail)).toBe(true);
  });
});

describe('unified product helpers', () => {
  it('bundleSavings', () => {
    expect(bundleSavings(3000, 2500)).toBe(500);
  });
  it('itemsTotal', () => {
    expect(itemsTotal([{ unit_price: 100, quantity: 2 }, { unit_price: 50, quantity: 1 }])).toBe(250);
  });
  it('computeCourseProgress', () => {
    expect(computeCourseProgress(3, 10)).toBe(30);
  });
  it('resolveRegionPricing picks city > state > country', () => {
    const prices = [
      { country_id: 1, state_id: null, city_id: null, price: 1000, is_active: true },
      { country_id: 1, state_id: 2, city_id: null, price: 900, is_active: true },
      { country_id: 1, state_id: 2, city_id: 3, price: 800, is_active: true },
    ];
    expect(resolveRegionPricing(1000, prices, { country_id: 1, state_id: 2, city_id: 3 })).toBe(800);
    expect(resolveRegionPricing(1000, prices, { country_id: 1, state_id: 2 })).toBe(900);
  });
  it('shippingRate respects free threshold', () => {
    expect(shippingRate(500, 100, 2, 10000, 15000)).toBe(0);
    expect(shippingRate(500, 100, 2)).toBe(700);
  });
});

describe('course lesson', () => {
  it('courseProgressPct', () => {
    expect(courseProgressPct(2, 4)).toBe(50);
  });
  it('canAccessLesson', () => {
    expect(canAccessLesson(true, false, false)).toBe(true);
    expect(canAccessLesson(true, true, false)).toBe(false);
    expect(canAccessLesson(true, true, true)).toBe(true);
  });
});

describe('stream', () => {
  it('computeWatchPct', () => {
    expect(computeWatchPct(1800, 3600)).toBe(50);
    expect(computeWatchPct(0, null)).toBe(0);
  });
});

describe('community', () => {
  it('canModerate hierarchy', () => {
    expect(canModerate('ADMIN', 'MEMBER')).toBe(true);
    expect(canModerate('MEMBER', 'ADMIN')).toBe(false);
    expect(canModerate('OWNER', 'ADMIN')).toBe(true);
  });
  it('scoreCommunityHealth', () => {
    expect(scoreCommunityHealth(100, 50, 80)).toBeGreaterThan(0);
  });
});

describe('media capture assistant', () => {
  it('hasMinimumCaptures checks 6 positions', () => {
    expect(hasMinimumCaptures([{ position: 'front' }, { position: 'back' }, { position: 'left' }, { position: 'right' }, { position: 'top' }, { position: 'bottom' }])).toBe(true);
    expect(hasMinimumCaptures([{ position: 'front' }])).toBe(false);
  });
});
