import { describe, it, expect } from 'vitest';
import { isValidProductType, variationPrice, extensionTableFor, PRODUCT_TYPES } from '../src/services/unifiedProduct.service.js';

describe('unified product: type validation', () => {
  it('accepts all 13 product types', () => {
    const types = ['PHYSICAL', 'DIGITAL', 'EVENT_TICKET', 'SUBSCRIPTION', 'SERVICE', 'COURSE', 'BOOKING', 'BUNDLE', 'MEMBERSHIP', 'STREAM', 'INSTALLMENT', 'COMMUNITY', 'ANIMAL'];
    for (const t of types) expect(isValidProductType(t)).toBe(true);
    expect(PRODUCT_TYPES).toHaveLength(13);
  });

  it('rejects invalid types', () => {
    expect(isValidProductType('UNKNOWN')).toBe(false);
    expect(isValidProductType('')).toBe(false);
  });
});

describe('unified product: variation price', () => {
  it('adds positive adjustment to base', () => {
    expect(variationPrice(1000, 500)).toBe(1500);
  });
  it('subtracts negative adjustment', () => {
    expect(variationPrice(1000, -200)).toBe(800);
  });
  it('floors at 0 (never negative)', () => {
    expect(variationPrice(500, -1000)).toBe(0);
  });
  it('handles zero base + zero adjustment', () => {
    expect(variationPrice(0, 0)).toBe(0);
  });
  it('rounds to 2 decimals', () => {
    expect(variationPrice(99.99, 0.01)).toBe(100);
  });
});

describe('unified product: extension table resolution', () => {
  it('maps the 6 genuinely-new types to extension tables', () => {
    expect(extensionTableFor('SERVICE')).toBe('service_extension');
    expect(extensionTableFor('COURSE')).toBe('course_extension');
    expect(extensionTableFor('BOOKING')).toBe('booking_extension');
    expect(extensionTableFor('MEMBERSHIP')).toBe('membership_extension');
    expect(extensionTableFor('STREAM')).toBe('stream_extension');
    expect(extensionTableFor('COMMUNITY')).toBe('community_extension');
  });

  it('returns null for the 5 existing re-tagged types (no extension needed)', () => {
    expect(extensionTableFor('PHYSICAL')).toBeNull();
    expect(extensionTableFor('DIGITAL')).toBeNull();
    expect(extensionTableFor('EVENT_TICKET')).toBeNull();
    expect(extensionTableFor('SUBSCRIPTION')).toBeNull();
    expect(extensionTableFor('BUNDLE')).toBeNull();
  });

  it('returns null for INSTALLMENT (reuses Wallet/Ledger, no new table)', () => {
    expect(extensionTableFor('INSTALLMENT')).toBeNull();
  });
});
