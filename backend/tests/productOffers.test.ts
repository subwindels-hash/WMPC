/**
 * "Other sellers" — competing offers for the same product.
 *
 * Offers are only real when two listings share a verified identity signal
 * (a GS1 barcode, or brand + model number). These tests pin that a listing
 * with the same title, category or tags is never treated as an offer, that a
 * vendor's own listings are excluded, and that each offer keeps its own vendor,
 * stock and price.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  anchor: null as null | Record<string, unknown>,
  candidates: [] as Array<Record<string, unknown>>,
  candidateWhere: null as null | Record<string, unknown>,
}));

vi.mock('@prisma/client', () => ({ PrismaClient: class {}, Prisma: {} }));
vi.mock('../src/config/prismaAdapter.js', () => ({ prismaClientOptions: () => ({}) }));
vi.mock('../src/config/database.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/config/database.js')>();
  return {
    ...actual,
    withTenantContext: async (_context: unknown, run: (db: unknown) => unknown) => run({
      product: {
        findFirst: async () => state.anchor,
        findMany: async (args: { where: Record<string, unknown> }) => {
          state.candidateWhere = args.where;
          return state.candidates;
        },
      },
    }),
  };
});
vi.mock('../src/services/storefront.service.js', () => ({
  catalogPlatformContext: () => ({}),
  // Flash sales are not under test here: pass rows through with no live sale.
  enrichWithFlashSales: async (rows: Array<Record<string, unknown>>) => rows.map((row) => ({ ...row, display_price: null })),
}));

import {
  gtinsFromBarcodes,
  listProductOffers,
  normalizeModelNumber,
  offerMatchBasis,
  presentOffer,
  sortOffers,
  type OfferIdentity,
} from '../src/services/productOffers.service.js';

const base = (over: Partial<OfferIdentity> = {}): OfferIdentity => ({
  vendor_id: 1, brand_id: 5, model_number: 'WH-1000XM5', gtins: [], ...over,
});

describe('offer identity rules', () => {
  it('matches the same GS1 barcode across different vendors', () => {
    expect(offerMatchBasis(base({ gtins: ['4901234567894'] }), base({ vendor_id: 2, brand_id: null, model_number: null, gtins: ['4901234567894'] }))).toBe('GTIN');
  });

  it('matches the same brand and model number, ignoring case, spaces and hyphens', () => {
    expect(offerMatchBasis(base({ model_number: 'WH-1000XM5' }), base({ vendor_id: 2, model_number: 'wh 1000xm5' }))).toBe('BRAND_MODEL');
  });

  it('does not match a model number under a different brand', () => {
    expect(offerMatchBasis(base({ brand_id: 5 }), base({ vendor_id: 2, brand_id: 6 }))).toBeNull();
  });

  it('never treats the same vendor\'s own listing as a competing offer', () => {
    expect(offerMatchBasis(base({ gtins: ['4901234567894'] }), base({ vendor_id: 1, gtins: ['4901234567894'] }))).toBeNull();
  });

  it('ignores model numbers too short to identify a product', () => {
    expect(normalizeModelNumber('a-1')).toBeNull();
    expect(normalizeModelNumber(null)).toBeNull();
    expect(offerMatchBasis(base({ model_number: 'AB' }), base({ vendor_id: 2, model_number: 'AB' }))).toBeNull();
  });

  it('keeps only GS1 barcodes and strips non-digits', () => {
    expect(gtinsFromBarcodes([
      { code: '4901-2345-67894', format: 'EAN_13' },
      { code: 'SKU-ABC-123', format: 'CODE_128' },
      { code: '12345', format: 'EAN_8' },
    ])).toEqual(['4901234567894']);
  });
});

describe('offer presentation and ordering', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id: 10, name: 'Headphones', slug: 'h', vendor_id: 2, price: '120000', display_price: null, currency: 'ngn',
    condition: 'NEW', stock: 4, images: null, average_rating: '4.5', rating_count: 9, brand_id: 5, model_number: 'X',
    barcodes: [], variations: [], media: [{ url: '/uploads/a.jpg' }],
    shipping_rules: [{ zone: 'national', base_rate: '2500', per_kg_rate: '300', free_threshold: null, delivery_min: 2, delivery_max: 5 }],
    vendor: { vendor_profile: { business_name: 'Lagos Audio', is_verified: true } },
    ...over,
  });

  it('prices an offer at what checkout charges, not the list price, when a flash sale is live', () => {
    const offer = presentOffer(row({ display_price: 99000 }) as never, 'GTIN');
    expect(offer.price).toBe(99000);
    expect(offer.list_price).toBe(120000);
  });

  it('carries the offer\'s own vendor, stock and shipping', () => {
    const offer = presentOffer(row() as never, 'BRAND_MODEL');
    expect(offer).toMatchObject({
      vendor: { id: 2, business_name: 'Lagos Audio', is_verified: true },
      stock: 4, in_stock: true, currency: 'NGN', match: 'BRAND_MODEL', image: '/uploads/a.jpg',
    });
    expect(offer.shipping_options[0]).toMatchObject({ zone: 'national', base_rate: 2500, delivery_min: 2, delivery_max: 5 });
  });

  it('reports out-of-stock offers as not in stock', () => {
    expect(presentOffer(row({ stock: 0 }) as never, 'GTIN').in_stock).toBe(false);
  });

  it('orders verified GTIN matches first, then by price', () => {
    const sorted = sortOffers([
      { id: 1, match: 'BRAND_MODEL' as const, price: 10 },
      { id: 2, match: 'GTIN' as const, price: 90 },
      { id: 3, match: 'GTIN' as const, price: 50 },
    ]);
    expect(sorted.map((o) => o.id)).toEqual([3, 2, 1]);
  });
});

describe('listProductOffers', () => {
  beforeEach(() => {
    state.anchor = null;
    state.candidates = [];
    state.candidateWhere = null;
  });

  const candidate = (over: Record<string, unknown>) => ({
    id: 20, name: 'Same model', slug: 's', vendor_id: 3, price: '100', display_price: null, currency: 'NGN',
    condition: 'NEW', stock: 2, images: null, average_rating: '0', rating_count: 0, brand_id: 5, model_number: 'WH1000XM5',
    barcodes: [], variations: [], media: [], shipping_rules: [],
    vendor: { vendor_profile: { business_name: 'Other Vendor', is_verified: false } },
    ...over,
  });

  it('returns nothing for a product with no GTIN and no brand + model identity', async () => {
    state.anchor = { id: 1, vendor_id: 1, brand_id: null, model_number: null, barcodes: [] };
    state.candidates = [candidate({ name: 'Looks identical', brand_id: null, model_number: null })];
    await expect(listProductOffers(1)).resolves.toEqual([]);
    expect(state.candidateWhere).toBeNull();
  });

  it('returns only real identity matches and excludes listings that merely share a title', async () => {
    state.anchor = { id: 1, vendor_id: 1, brand_id: 5, model_number: 'WH-1000XM5', barcodes: [{ code: '4901234567894', format: 'EAN_13' }] };
    state.candidates = [
      candidate({ id: 20, barcodes: [{ code: '4901234567894', format: 'EAN_13' }] }),
      candidate({ id: 21, model_number: 'OTHER-MODEL' }),
      candidate({ id: 22, brand_id: 9 }),
    ];
    const offers = await listProductOffers(1);
    expect(offers.map((o) => [o.id, o.match])).toEqual([[20, 'GTIN']]);
    expect(state.candidateWhere).toMatchObject({ status: 'ACTIVE', is_demo: false, id: { not: 1 }, vendor_id: { not: 1 } });
  });

  it('refuses unknown or inactive anchor products', async () => {
    state.anchor = null;
    await expect(listProductOffers(999)).rejects.toMatchObject({ statusCode: 404 });
  });
});
