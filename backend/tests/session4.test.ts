import { describe, it, expect } from 'vitest';

// ============================================================
// Session 4 Deep Batch 2 — pure-helper tests (no DB).
// Guards the checkout money boundary:
// server-authoritative pricing (client quotes are never trusted),
// physical stock guard, cross-vendor rejection, and fail-closed
// server-side discount resolution.
// ============================================================

import { resolveOrderPricing, resolveServerDiscount } from '../src/services/order.service.js';

const product = (over: Partial<{
  id: number; vendor_id: number; name: string; price: number | string;
  stock: number; status: string; product_type: string;
}> = {}) => ({
  id: 1,
  vendor_id: 200,
  name: 'Jollof Rice',
  price: 1500,
  stock: 10,
  status: 'ACTIVE',
  product_type: 'PHYSICAL',
  ...over,
});

// ---- Server-authoritative pricing (price-tamper proof) ----

describe('resolveOrderPricing', () => {
  it('prices from the database — client-quoted values are irrelevant', () => {
    const items = [{ productId: 1, quantity: 2 }];
    const priced = resolveOrderPricing(items, [product()], 200);
    expect(priced.lines[0].unitPrice).toBe(1500); // DB price, not whatever the client sent
    expect(priced.lines[0].productName).toBe('Jollof Rice'); // DB name
    expect(priced.lines[0].lineTotal).toBe(3000);
    expect(priced.subtotal).toBe(3000);
  });

  it('computes kobo-safe line totals and subtotals', () => {
    const priced = resolveOrderPricing(
      [{ productId: 1, quantity: 3 }],
      [product({ price: 999.99 })],
      200
    );
    expect(priced.lines[0].lineTotal).toBe(2999.97);
    expect(priced.subtotal).toBe(2999.97);

    const floatTrap = resolveOrderPricing(
      [{ productId: 1, quantity: 3 }, { productId: 2, quantity: 1 }],
      [product({ id: 1, price: 0.1, stock: 99 }), product({ id: 2, price: 0.2, stock: 99, name: 'B' })],
      200
    );
    expect(floatTrap.subtotal).toBe(0.5); // 0.1*3 + 0.2 — no FP drift
  });

  it('rejects unknown products (fail-closed 404)', () => {
    expect(() => resolveOrderPricing([{ productId: 999, quantity: 1 }], [product()], 200))
      .toThrowError(/not found/);
  });

  it('rejects non-ACTIVE products', () => {
    expect(() => resolveOrderPricing([{ productId: 1, quantity: 1 }], [product({ status: 'DRAFT' })], 200))
      .toThrowError(/not available/);
  });

  it('rejects items belonging to another vendor (per-vendor orders)', () => {
    expect(() => resolveOrderPricing([{ productId: 1, quantity: 1 }], [product({ vendor_id: 777 })], 200))
      .toThrowError(/does not belong to this vendor/);
  });

  it('enforces the physical stock guard (no oversell)', () => {
    expect(() => resolveOrderPricing([{ productId: 1, quantity: 11 }], [product({ stock: 10 })], 200))
      .toThrowError(/Only 10/);
    expect(resolveOrderPricing([{ productId: 1, quantity: 10 }], [product({ stock: 10 })], 200).lines).toHaveLength(1);
  });

  it('skips the stock guard for non-physical products (digital goods)', () => {
    const digital = product({ product_type: 'DIGITAL', stock: 0 });
    expect(resolveOrderPricing([{ productId: 1, quantity: 5 }], [digital], 200).lines).toHaveLength(1);
  });

  it('rejects invalid quantities and unpriced products', () => {
    expect(() => resolveOrderPricing([{ productId: 1, quantity: 0 }], [product()], 200))
      .toThrowError(/positive integer/);
    expect(() => resolveOrderPricing([{ productId: 1, quantity: 1 }], [product({ price: 0 })], 200))
      .toThrowError(/no purchasable price/);
  });
});

// ---- Server-authoritative discounts (discount-tamper proof) ----

describe('resolveServerDiscount', () => {
  it('is always ZERO when no coupon is supplied (client discount ignored)', () => {
    expect(resolveServerDiscount(null, 5000)).toBe(0);
    expect(resolveServerDiscount(null, 0)).toBe(0);
  });

  it('applies the engine-validated amount, capped at the server subtotal', () => {
    expect(resolveServerDiscount({ ok: true, discountAmount: 500 }, 5000)).toBe(500);
    expect(resolveServerDiscount({ ok: true, discountAmount: 99999 }, 5000)).toBe(5000); // clamped
  });

  it('fails closed (400) on any ineligible coupon', () => {
    expect(() => resolveServerDiscount({ ok: false, reason: 'Coupon has expired' }, 5000))
      .toThrowError(/expired/);
    expect(() => resolveServerDiscount({ ok: true, discountAmount: 0 }, 5000))
      .toThrowError(/no discount/);
  });

  it('rounds engine amounts to kobo precision', () => {
    expect(resolveServerDiscount({ ok: true, discountAmount: 123.456789 }, 5000)).toBe(123.46);
  });
});
