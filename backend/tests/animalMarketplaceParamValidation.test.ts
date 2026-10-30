import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getAnimalListing: vi.fn(),
  createAnimalListing: vi.fn(),
  reviewAnimalListing: vi.fn(),
  reviewAnimalSeller: vi.fn(),
  updateAnimalFulfillment: vi.fn(),
}));

vi.mock('../src/services/animalMarketplace.service.js', () => ({
  listAnimalListings: vi.fn(),
  getAnimalListing: mocks.getAnimalListing,
  createAnimalListing: mocks.createAnimalListing,
  reviewAnimalListing: mocks.reviewAnimalListing,
  reviewAnimalSeller: mocks.reviewAnimalSeller,
  updateAnimalFulfillment: mocks.updateAnimalFulfillment,
  animalAnalytics: vi.fn(),
}));

import {
  getAnimalListing,
  createAnimalListing,
  reviewListing,
  reviewSeller,
  updateFulfillment,
} from '../src/controllers/animalMarketplace.controller.js';

function makeResponse() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
}

const user = { userId: 2, role: 'VENDOR' };

async function run(handler: (req: never, res: never, next: never) => Promise<void>, req: unknown) {
  const res = makeResponse();
  let forwarded: unknown;
  await handler(req as never, res as never, (error?: unknown) => { forwarded = error; });
  return { res, forwarded };
}

/**
 * Regression: the animal-marketplace handlers cast path segments with plain
 * `Number(...)`. A non-numeric segment became NaN, which reached Prisma and
 * surfaced as HTTP 500 INTERNAL_ERROR on the public listing detail page and on
 * the vendor/admin review actions. A malformed id must be a 400 and must never
 * reach the service layer (so it can never query the database).
 */
describe('animal marketplace path id validation', () => {
  const BAD_IDS = ['abc', '0', '-5', '1.5'];

  it.each(BAD_IDS)('GET /listings/%s answers 400 without calling the service', async (id) => {
    mocks.getAnimalListing.mockReset();
    const { forwarded } = await run(getAnimalListing, { params: { productId: id } });
    expect(forwarded).toMatchObject({ statusCode: 400, code: 'INVALID_PRODUCT_ID' });
    expect(mocks.getAnimalListing).not.toHaveBeenCalled();
  });

  it('GET /listings/:productId passes a real id through', async () => {
    mocks.getAnimalListing.mockReset();
    mocks.getAnimalListing.mockResolvedValue({ productId: 7 });
    const { forwarded } = await run(getAnimalListing, { params: { productId: '7' } });
    expect(forwarded).toBeUndefined();
    expect(mocks.getAnimalListing).toHaveBeenCalledWith(7);
  });

  it('POST /products/:productId/listing rejects a malformed id before the service runs', async () => {
    mocks.createAnimalListing.mockReset();
    const { forwarded } = await run(createAnimalListing, {
      params: { productId: 'abc' },
      body: { animalCategory: 'POULTRY' },
      user,
    });
    expect(forwarded).toMatchObject({ statusCode: 400, code: 'INVALID_PRODUCT_ID' });
    expect(mocks.createAnimalListing).not.toHaveBeenCalled();
  });

  it('POST /listings/:productId/review rejects a malformed id', async () => {
    mocks.reviewAnimalListing.mockReset();
    const { forwarded } = await run(reviewListing, {
      params: { productId: 'nope' },
      body: { status: 'APPROVED' },
      user: { userId: 1, role: 'SUPER_ADMIN' },
    });
    expect(forwarded).toMatchObject({ statusCode: 400, code: 'INVALID_PRODUCT_ID' });
    expect(mocks.reviewAnimalListing).not.toHaveBeenCalled();
  });

  it('POST /sellers/:vendorId/review rejects a malformed id', async () => {
    mocks.reviewAnimalSeller.mockReset();
    const { forwarded } = await run(reviewSeller, {
      params: { vendorId: 'nope' },
      body: { status: 'APPROVED' },
      user: { userId: 1, role: 'SUPER_ADMIN' },
    });
    expect(forwarded).toMatchObject({ statusCode: 400, code: 'INVALID_VENDOR_ID' });
    expect(mocks.reviewAnimalSeller).not.toHaveBeenCalled();
  });

  it('POST /orders/:orderId/fulfillment rejects a malformed id', async () => {
    mocks.updateAnimalFulfillment.mockReset();
    const { forwarded } = await run(updateFulfillment, {
      params: { orderId: 'xyz' },
      body: { status: 'COMPLETED' },
      user,
    });
    expect(forwarded).toMatchObject({ statusCode: 400, code: 'INVALID_ORDER_ID' });
    expect(mocks.updateAnimalFulfillment).not.toHaveBeenCalled();
  });

  it('reports a missing listing as 404 from the service, not a validation error', async () => {
    mocks.getAnimalListing.mockReset();
    mocks.getAnimalListing.mockRejectedValue(Object.assign(new Error('Animal listing not found'), {
      statusCode: 404,
      code: 'ANIMAL_LISTING_NOT_FOUND',
    }));
    const { forwarded } = await run(getAnimalListing, { params: { productId: '999999' } });
    expect(forwarded).toMatchObject({ statusCode: 404, code: 'ANIMAL_LISTING_NOT_FOUND' });
  });
});
