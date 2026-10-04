import { describe, it, expect } from 'vitest';
import { maxOrderableQty } from '@/lib/stock';

// Regression guard: the product page used to clamp the quantity stepper to
// `product.stock || 99`, which let a customer pick 99 units of a product
// whose stock was simply unknown. Availability is never invented.

describe('maxOrderableQty', () => {
  it('clamps to the real stock level', () => {
    expect(maxOrderableQty(7)).toBe(7);
  });

  it('allows nothing when the product is genuinely out of stock', () => {
    expect(maxOrderableQty(0)).toBe(0);
  });

  it('allows exactly one unit when stock is unknown, never a made-up ceiling', () => {
    expect(maxOrderableQty(undefined)).toBe(1);
    expect(maxOrderableQty(null)).toBe(1);
    expect(maxOrderableQty(Number.NaN)).toBe(1);
  });

  it('never returns a negative ceiling for corrupt data', () => {
    expect(maxOrderableQty(-5)).toBe(0);
  });

  it('floors fractional stock rather than rounding it up', () => {
    expect(maxOrderableQty(3.9)).toBe(3);
  });
});
