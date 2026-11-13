/**
 * Regression for API pin #7 (owner decision, 2026-11-06).
 *
 * `executeGetProduct` once dropped `animal_extension` from its Prisma include.
 * The storefront product page (frontend ProductDetailPage.client.tsx) reads
 * `product.animal_extension` from `GET /products/:id`, so animal product details
 * silently lost their extension data. This test pins that behaviour.
 *
 * The real product router, controller and product service run over real HTTP.
 * Only the Prisma transaction, the cache, unrelated enrichment helpers and
 * heavyweight middleware are replaced. The fake Prisma returns a relation only
 * when the query asks for it, as Prisma does, so removing the include from the
 * service makes this test fail.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  findFirstCalls: [] as Array<{ where: unknown; include: Record<string, unknown> | undefined }>,
}));

const ANIMAL_EXTENSION = { product_id: 9, pricing_unit: 'PER_HEAD', weight_value: '42.5' };
const ANIMAL_PRODUCT = {
  id: 9,
  name: 'Boer goat (female)',
  status: 'ACTIVE',
  product_type: 'ANIMAL',
  sale_mode: 'FIXED',
  price: '250000',
  currency: 'NGN',
  stock: 3,
  description: 'Healthy breeding doe',
  vendor_id: 7,
  vendor: {
    id: 7,
    first_name: 'Ada',
    last_name: 'Farms',
    vendor_profile: { business_name: 'Ada Farms', is_verified: true, logo_url: null },
  },
  variations: [],
  attributes: [],
  media: [],
  inventory: null,
  shipping_profile: null,
  pricing_rules: [],
  service_extension: null,
  course_extension: null,
  membership_extension: null,
  digital_product: null,
  demo_metadata: null,
  dishes: [],
};

function passThrough(_req: unknown, _res: unknown, next: () => void) {
  next();
}

// Keep the real `Prisma` namespace: the currency layer does its money maths with
// `Prisma.Decimal`, and an empty stub made every price fail to parse (400).
vi.mock('@prisma/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@prisma/client')>();
  return { ...actual, PrismaClient: class {}, ProductStatus: { ACTIVE: 'ACTIVE' } };
});
vi.mock('../src/config/prismaAdapter.js', () => ({ prismaClientOptions: () => ({}) }));
vi.mock('../src/services/auth.service.js', () => ({ authIdentityContext: () => ({}) }));

// Keep the real AsyncLocalStorage helpers; replace only the transaction, so the
// service's Prisma calls go to the fake below.
vi.mock('../src/config/database.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/config/database.js')>();
  return {
    ...actual,
    withTenantContext: async (_context: unknown, run: (db: unknown) => unknown) => run({
      product: {
        findFirst: async (args: { where: unknown; include?: Record<string, unknown> }) => {
          state.findFirstCalls.push({ where: args.where, include: args.include });
          const row: Record<string, unknown> = { ...ANIMAL_PRODUCT };
          // Prisma only returns a relation that the query includes.
          if (args.include?.animal_extension) row.animal_extension = ANIMAL_EXTENSION;
          return row;
        },
      },
    }),
  };
});

vi.mock('../src/services/cache.service.js', () => ({
  CACHE_NAMESPACE: 'test',
  cacheDelete: async () => undefined,
  cacheInvalidatePrefix: async () => undefined,
  cacheKeys: { productDetail: (id: number) => `product:${id}` },
  remember: async (_key: string, _ttl: number, load: () => Promise<unknown>) => load(),
}));

vi.mock('../src/services/storefront.service.js', () => ({
  catalogPlatformContext: () => ({}),
  enrichWithFlashSales: async (rows: unknown[]) => rows,
  enrichDemoPresentation: async (rows: unknown[]) => rows,
}));

vi.mock('../src/services/productReaction.service.js', () => ({
  enrichProductReactions: async (rows: unknown[]) => rows,
}));

vi.mock('../src/controllers/productReaction.controller.js', () => ({
  listReactions: passThrough,
  getReactions: passThrough,
  setReaction: passThrough,
}));

vi.mock('../src/services/imageSearch.service.js', () => ({ scheduleVisualIndex: () => undefined }));
vi.mock('../src/services/realtimeEvent.service.js', () => ({ appendRealtimeEvent: async () => undefined }));
vi.mock('../src/services/websiteContentIndex.service.js', () => ({ notifyWebsiteContentChanged: () => undefined }));
vi.mock('../src/services/adminAudit.service.js', () => ({ recordAdminAudit: async () => undefined }));
vi.mock('../src/middleware/upload.middleware.js', () => ({
  upload: { single: () => passThrough, array: () => passThrough, fields: () => passThrough, any: () => passThrough, none: () => passThrough },
}));

describe('GET /products/:id keeps animal product details (pin #7 regression)', () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    const { productRoutes } = await import('../src/routes/product.routes.js');
    const app = express();
    app.use('/products', productRoutes);
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    state.findFirstCalls.length = 0;
  });

  it('asks the database for animal_extension and returns it in the product payload', async () => {
    const response = await fetch(`${base}/products/9`);
    expect(response.status).toBe(200);

    expect(state.findFirstCalls).toHaveLength(1);
    expect(state.findFirstCalls[0].include).toHaveProperty('animal_extension', true);

    const body = (await response.json()) as { success: boolean; data: { id: number; product_type: string; animal_extension?: unknown } };
    expect(body.success).toBe(true);
    expect(body.data.id).toBe(9);
    expect(body.data.product_type).toBe('ANIMAL');
    expect(body.data.animal_extension).toEqual(ANIMAL_EXTENSION);
  });
});
