import { describe, expect, it } from 'vitest';
import {
  availableStockFor,
  conditionLabel,
  deliveryWindowLabel,
  galleryIndexOf,
  galleryMediaInput,
  isNewArrival,
  primaryGtin,
  shippingRuleFacts,
  variationStockLabel,
  variationUnitPrice,
} from '@/lib/productDetail';
import type { ProductVariation } from '@/types/product.types';

const variation = (over: Partial<ProductVariation> = {}): ProductVariation => ({
  id: 1, sku: 'TEE-RED-M', name: 'Red / M', attributes: { color: 'Red', size: 'M' }, stock: 4,
  price_adjustment: '0', regular_price: null, sale_price: null, image_url: null, is_active: true, ...over,
});

describe('variationUnitPrice', () => {
  it('prefers the variation sale price, then its regular price, then base plus adjustment', () => {
    expect(variationUnitPrice(variation({ sale_price: '900', regular_price: '1000' }), 800)).toBe(900);
    expect(variationUnitPrice(variation({ regular_price: '1000' }), 800)).toBe(1000);
    expect(variationUnitPrice(variation({ price_adjustment: '150' }), 800)).toBe(950);
  });
});

describe('availableStockFor', () => {
  it('reports nothing available until a variation is chosen', () => {
    expect(availableStockFor({ stock: 40, variations: [variation()] }, null)).toEqual({ stock: 0, needsSelection: true });
  });
  it('uses only the chosen variation\'s own stock', () => {
    expect(availableStockFor({ stock: 40, variations: [variation()] }, variation({ stock: 2 }))).toEqual({ stock: 2, needsSelection: false });
  });
  it('uses the listing stock when there are no variations', () => {
    expect(availableStockFor({ stock: 7, variations: [] }, null)).toEqual({ stock: 7, needsSelection: false });
  });
});

describe('labels', () => {
  it('describes variant stock in customer terms', () => {
    expect(variationStockLabel(0)).toBe('Out of stock');
    expect(variationStockLabel(3)).toBe('Only 3 left');
    expect(variationStockLabel(12)).toBe('In stock');
  });
  it('maps stored condition codes to labels and returns null when unset', () => {
    expect(conditionLabel('NEW')).toBe('New');
    expect(conditionLabel('OPEN_BOX')).toBe('Open box');
    expect(conditionLabel('  ')).toBeNull();
    expect(conditionLabel(null)).toBeNull();
  });
});

describe('shipping facts', () => {
  it('states the vendor-recorded rate, per-kg charge, threshold and window', () => {
    expect(shippingRuleFacts({ zone: 'national', base_rate: '2500', per_kg_rate: '300', free_threshold: '50000', delivery_min: 2, delivery_max: 5 })).toEqual({
      zone: 'Nationwide', baseRate: 2500, perKgRate: 300, freeThreshold: 50000, delivery: '2–5 days',
    });
  });
  it('omits thresholds and windows the vendor did not set', () => {
    expect(shippingRuleFacts({ zone: 'local', base_rate: 0, per_kg_rate: 0, free_threshold: null, delivery_min: null, delivery_max: null })).toMatchObject({
      freeThreshold: null, delivery: null,
    });
    expect(deliveryWindowLabel(1, 1)).toBe('1 day');
  });
});

describe('isNewArrival', () => {
  const now = new Date('2026-11-13T00:00:00Z');
  it('is true only within the window after listing', () => {
    expect(isNewArrival('2026-11-01T00:00:00Z', now)).toBe(true);
    expect(isNewArrival('2026-09-01T00:00:00Z', now)).toBe(false);
    expect(isNewArrival('2026-11-20T00:00:00Z', now)).toBe(false);
    expect(isNewArrival(null, now)).toBe(false);
  });
});

describe('primaryGtin', () => {
  it('returns the primary GS1 code, ignoring other symbologies', () => {
    expect(primaryGtin([{ code: 'INTERNAL-1', format: 'CODE_128' }, { code: '4901234567894', format: 'EAN_13', is_primary: true }])).toBe('4901234567894');
    expect(primaryGtin([{ code: 'X', format: 'CODE_128' }])).toBeNull();
  });
});

describe('gallery input', () => {
  it('adds each variation photo once, after the product photos, and keeps videos apart', () => {
    const input = galleryMediaInput({
      media: [{ id: 1, url: '/a.jpg', alt: null }, { id: 2, url: '/b.jpg', alt: null }],
      images: { images: ['/old.jpg'] },
      variations: [variation({ image_url: '/red.jpg' }), variation({ id: 2, image_url: '/a.jpg' }), variation({ id: 3, image_url: null })],
      videos: [{ id: 9, url: '/demo.mp4' }],
    });
    expect(input).toEqual({ images: ['/a.jpg', '/b.jpg', '/red.jpg'], videos: ['/demo.mp4'] });
    expect(galleryIndexOf(input.images, '/red.jpg')).toBe(2);
    expect(galleryIndexOf(input.images, '/missing.jpg')).toBe(-1);
  });
  it('falls back to the legacy images envelope when there is no media list', () => {
    expect(galleryMediaInput({ media: [], images: { images: ['/x.jpg'] }, variations: [] }).images).toEqual(['/x.jpg']);
  });
});
