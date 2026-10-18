import { describe, it, expect } from 'vitest';

// ============================================================
// Product colour / size / weight options (pure helpers, no DB).
// Guards: vendor option validation, buyer selection checks,
// weight premium on the server-priced unit price, and the
// selected options being kept on the order line.
// ============================================================

import { variantOptionsSchema, resolveSelectedOptions } from '../src/utils/variantOptions.js';
import { resolveOrderPricing, type OrderPricingProduct } from '../src/services/order.service.js';

const OFFER = {
  colors: ['Red', 'Blue'],
  sizes: ['M', 'L'],
  weights: [
    { label: '1 kg', kg: 1, priceAdjustment: 0 },
    { label: '5 kg', kg: 5, priceAdjustment: 2500 },
  ],
};

function product(overrides: Partial<OrderPricingProduct> = {}): OrderPricingProduct {
  return {
    id: 1,
    vendor_id: 200,
    name: 'Ankara Dress',
    price: 10000,
    stock: 10,
    status: 'ACTIVE',
    product_type: 'PHYSICAL',
    variant_options: OFFER,
    ...overrides,
  };
}

function codeOf(fn: () => unknown): { status?: number; code?: string } {
  try {
    fn();
    return {};
  } catch (e) {
    const err = e as { statusCode?: number; status?: number; code?: string };
    return { status: err.statusCode ?? err.status, code: err.code };
  }
}

describe('variantOptionsSchema', () => {
  it('accepts colours, sizes and weights', () => {
    expect(variantOptionsSchema.safeParse(OFFER).success).toBe(true);
  });

  it('rejects an empty offer', () => {
    expect(variantOptionsSchema.safeParse({ colors: [], sizes: [], weights: [] }).success).toBe(false);
  });

  it('rejects a non-positive weight', () => {
    const bad = { colors: ['Red'], weights: [{ label: '0 kg', kg: 0 }] };
    expect(variantOptionsSchema.safeParse(bad).success).toBe(false);
  });
});

describe('resolveSelectedOptions', () => {
  it('accepts a full selection and returns the weight premium', () => {
    const r = resolveSelectedOptions(OFFER, { color: 'Blue', size: 'L', weight: '5 kg' });
    expect(r.selected).toEqual({ color: 'Blue', size: 'L', weight: '5 kg' });
    expect(r.priceAdjustment).toBe(2500);
  });

  it('requires every option the product offers', () => {
    expect(codeOf(() => resolveSelectedOptions(OFFER, { color: 'Red', size: 'M' }))).toEqual({
      status: 400,
      code: 'OPTION_REQUIRED',
    });
  });

  it('rejects a colour the vendor did not offer', () => {
    expect(codeOf(() => resolveSelectedOptions(OFFER, { color: 'Green', size: 'M', weight: '1 kg' })).code).toBe(
      'OPTION_REQUIRED',
    );
  });

  it('rejects options sent for a product that has none', () => {
    expect(codeOf(() => resolveSelectedOptions(null, { color: 'Red' })).code).toBe('INVALID_OPTIONS');
  });

  it('accepts no selection for a product without options', () => {
    expect(resolveSelectedOptions(null, undefined)).toEqual({ selected: {}, priceAdjustment: 0 });
  });

  it('rejects a selected option type the product does not offer', () => {
    const colourOnly = { colors: ['Red'], sizes: [], weights: [] };
    expect(codeOf(() => resolveSelectedOptions(colourOnly, { color: 'Red', size: 'M' })).code).toBe('INVALID_OPTIONS');
  });
});

describe('order pricing with options', () => {
  it('adds the weight premium to the server unit price and keeps the choice on the line', () => {
    const priced = resolveOrderPricing(
      [{ productId: 1, quantity: 2, options: { color: 'Red', size: 'M', weight: '5 kg' } }],
      [product()],
      200,
    );
    expect(priced.lines[0].unitPrice).toBe(12500);
    expect(priced.lines[0].lineTotal).toBe(25000);
    expect(priced.lines[0].selectedOptions).toEqual({ color: 'Red', size: 'M', weight: '5 kg' });
  });

  it('prices a product with no options exactly as before', () => {
    const priced = resolveOrderPricing([{ productId: 1, quantity: 1 }], [product({ variant_options: null })], 200);
    expect(priced.lines[0].unitPrice).toBe(10000);
    expect(priced.lines[0].selectedOptions).toBeUndefined();
  });

  it('keeps the stock guard on the buyer quantity', () => {
    expect(() =>
      resolveOrderPricing(
        [{ productId: 1, quantity: 11, options: { color: 'Red', size: 'M', weight: '1 kg' } }],
        [product({ stock: 10 })],
        200,
      ),
    ).toThrow();
  });
});
