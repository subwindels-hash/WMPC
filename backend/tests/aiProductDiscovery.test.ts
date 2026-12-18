import { describe, it, expect } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import sharp from 'sharp';
import { advanceFixtureSequence, describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT, TEST_TENANT_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext, runWithTenantContext } from '../src/config/database.js';
import {
  indexProductImage,
  searchByImage,
  reindexAllProductImages,
  scheduleVisualIndex,
} from '../src/services/imageSearch.service.js';
import { transcribeAudio } from '../src/services/voiceSearch.service.js';
import { searchProducts } from '../src/services/search.service.js';
import {
  assistantSearch,
  getForYou,
  getSimilar,
  getFrequentlyBoughtTogether,
  generateAssistantRecommendations,
} from '../src/services/aiRecommendation.service.js';
import { createProduct } from '../src/services/product.service.js';
import { addMedia } from '../src/services/productMedia.service.js';
import { deleteMedia } from '../src/services/vendorProduct.service.js';
import { createTypedProduct } from '../src/services/productTypeEngine.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// Session 36 Module 3 — AI image & voice product discovery (spec §18).
// Run against real PostgreSQL 17.10 under full FORCE RLS.
//
// Proves the §18 surfaces return REAL products — never fabricated:
//   1. image upload → visual-similarity search returns the actual indexed
//      ACTIVE product row (cross-tenant mall semantics),
//   2. voice search (transcript → shared search pipeline) returns real
//      ACTIVE products only,
//   3. the AI assistant (assistantSearch) returns real ACTIVE products with
//      match reasons, empty queries rejected, unknown queries → zero matches,
//   4. getForYou / getSimilar / getFrequentlyBoughtTogether (the pre-existing
//      aiRecommendation surfaces) are FORCE-RLS-correct and return real rows,
//   5. product create / typed-create / addMedia auto-populate the visual
//      index post-commit (best-effort hook).
// ID range 863xxx (unclaimed — suites own 860/861/862).
// ---------------------------------------------------------------------------

const VENDOR_T1 = 863001;
const CUSTOMER_T1 = 863002;
const VENDOR_T2 = 863003;
const PROD_A = 863101; // tenant 1 — ACTIVE, image A ("Noise Cancelling Headphones")
const PROD_B = 863102; // tenant 1 — ACTIVE, image B ("Wireless Earbuds")
const PROD_C = 863103; // tenant 1 — INACTIVE, image A (must never surface)
const PROD_D = 863201; // tenant 2 — ACTIVE, image A (cross-tenant mall match)

// --- tiny image server so product covers are real fetchable URLs ----------
let server: http.Server;
let baseUrl = 'http://127.0.0.1:1';
const images: Record<string, Buffer> = {};

async function gradientImage(direction: 'left-right' | 'top-bottom', color: 'red' | 'blue', size = 64): Promise<Buffer> {
  const pixels = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 3;
      const t = direction === 'left-right' ? x / size : y / size;
      const v = Math.round(t * 255);
      if (color === 'red') {
        pixels[i] = v;
        pixels[i + 1] = 255 - v;
        pixels[i + 2] = 128;
      } else {
        pixels[i] = 128;
        pixels[i + 1] = 255 - v;
        pixels[i + 2] = v;
      }
    }
  }
  return sharp(pixels, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer();
}

function startImageServer(): Promise<void> {
  server = http.createServer((req, res) => {
    const key = (req.url ?? '').replace(/^\//, '');
    const body = images[key];
    if (!body) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'image/png' });
    res.end(body);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      resolve();
    });
  });
}

function closeImageServer(): Promise<void> {
  return new Promise((resolve) => {
    if (!server) return resolve();
    server.close(() => resolve());
  });
}

/** Poll `predicate` until truthy or ~10s (post-commit hooks are async). */
async function waitFor(predicate: () => Promise<boolean>, timeoutMs = 10000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await predicate()) return true;
    if (Date.now() > deadline) return false;
    await new Promise((r) => setTimeout(r, 150));
  }
}

async function seedFixtures() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    const run = async (sql: string) =>
      ((tx as unknown as { $queryRawUnsafe: (s: string) => Promise<Array<Record<string, unknown>>> }).$queryRawUnsafe.bind(tx)(sql) as unknown);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9002, 'VENDOR', NOW()) ON CONFLICT DO NOTHING`);
    const vendorRole = ((await run(`SELECT id FROM roles WHERE name = 'VENDOR' LIMIT 1`)) as Array<{ id: number }>)[0]?.id ?? 9002;
    const customerRole = ((await run(`SELECT id FROM roles WHERE name = 'CUSTOMER' LIMIT 1`)) as Array<{ id: number }>)[0]?.id ?? 9001;
    // Vendors + customer across two tenants (cross-tenant mall assertions).
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${VENDOR_T1}, 1, 'aid-t1-vendor@example.com', 'x', 'Ai', 'VendorOne', ${vendorRole}, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${CUSTOMER_T1}, 1, 'aid-t1-customer@example.com', 'x', 'Ai', 'Customer', ${customerRole}, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${VENDOR_T2}, 2, 'aid-t2-vendor@example.com', 'x', 'Ai', 'VendorTwo', ${vendorRole}, NOW()) ON CONFLICT (id) DO NOTHING`);
    // Products: A/B tenant 1 ACTIVE, C tenant 1 INACTIVE, D tenant 2 ACTIVE.
    // ON CONFLICT DO UPDATE refreshes the images URL — the in-process image
    // server gets a NEW port every test run, so stale URLs from a previous
    // (failed-cleanup) run must not survive.
    const pngA = baseUrl + '/a.png';
    const pngB = baseUrl + '/b.png';
    const insertProduct = (id: number, tenant: number, vendor: number, name: string, img: string, status: string) =>
      q(`INSERT INTO products (id, tenant_id, vendor_id, name, slug, description, price, currency, status, stock, images, tags, created_at, updated_at)
         VALUES (${id}, ${tenant}, ${vendor}, '${name}', 'aid-${id}', 'WMPC AI discovery fixture product for ${name}', 100, 'NGN', '${status}', 5,
         '{"images": ["${img}"]}'::jsonb, ARRAY['audio','headphones','earbuds']::text[], NOW(), NOW())
         ON CONFLICT (id) DO UPDATE SET images = EXCLUDED.images, status = EXCLUDED.status, name = EXCLUDED.name, updated_at = NOW()`);
    await insertProduct(PROD_A, 1, VENDOR_T1, 'WMPC Noise Cancelling Headphones Pro', pngA, 'ACTIVE');
    await insertProduct(PROD_B, 1, VENDOR_T1, 'WMPC Wireless Earbuds Mini', pngB, 'ACTIVE');
    await insertProduct(PROD_C, 1, VENDOR_T1, 'WMPC Retired Headphones', pngA, 'INACTIVE');
    await insertProduct(PROD_D, 2, VENDOR_T2, 'WMPC Studio Monitor Headphones', pngA, 'ACTIVE');
    for (const [t, max] of [['users', VENDOR_T2], ['roles', 9002], ['products', PROD_D]] as Array<[string, number]>) {
      await advanceFixtureSequence(t, max);
    }
  });
}

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    // Scope by vendor so products auto-created by the create/typed-create
    // tests (autoincrement ids) are removed too.
    const productSet = `(SELECT id FROM products WHERE vendor_id IN (${VENDOR_T1}, ${VENDOR_T2}))`;
    await q(`DELETE FROM product_views WHERE product_id IN ${productSet} OR user_id IN (${VENDOR_T1}, ${CUSTOMER_T1}, ${VENDOR_T2})`);
    await q(`DELETE FROM order_items WHERE product_id IN ${productSet}`);
    await q(`DELETE FROM orders WHERE customer_id IN (${VENDOR_T1}, ${CUSTOMER_T1}, ${VENDOR_T2}) OR vendor_id IN (${VENDOR_T1}, ${VENDOR_T2})`);
    await q(`DELETE FROM product_media WHERE product_id IN ${productSet}`);
    await q(`DELETE FROM product_visual_index WHERE product_id IN ${productSet}`);
    await q(`DELETE FROM products WHERE vendor_id IN (${VENDOR_T1}, ${VENDOR_T2})`);
    await q(`DELETE FROM users WHERE id IN (${VENDOR_T1}, ${CUSTOMER_T1}, ${VENDOR_T2})`);
  });
}

// ---------------------------------------------------------------------------
// Pure unit coverage
// ---------------------------------------------------------------------------

describe('AI discovery: pure scoring + scheduling contract', () => {
  it('assistant scorer prefers name matches and never invents scores for absent products', () => {
    const products = [
      { id: 1, name: 'Noise Cancelling Headphones Pro', tags: ['audio', 'headphones'] },
      { id: 2, name: 'Plain USB Cable', tags: ['cable'] },
    ];
    const scored = generateAssistantRecommendations('headphones', products);
    // Zero-score products are filtered out — only the real name match survives.
    expect(scored.length).toBe(1);
    expect(scored[0].product_id).toBe(1);
    expect(scored[0].score).toBeGreaterThan(0);
    expect(scored[0].reason).toContain('Name matches');
  });

  it('assistant scorer returns zero matches for a query matching nothing', () => {
    const scored = generateAssistantRecommendations('zzz-nothing', [{ id: 7, name: 'Tea', tags: ['drink'] }]);
    expect(scored).toEqual([]);
  });

  it('scheduleVisualIndex outside a transaction is a silent no-op', () => {
    // No ambient tx → onPostCommit hook storage is empty → nothing throws.
    expect(() => scheduleVisualIndex(12345, ['https://example.com/a.png'])).not.toThrow();
    expect(() => scheduleVisualIndex(12345, [])).not.toThrow();
    expect(() => scheduleVisualIndex(12345, undefined)).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// DB-gated: real products under FORCE RLS
// ---------------------------------------------------------------------------

describeDb('AI product discovery: image + voice + assistant over real products (DB)', () => {
beforeAllDb(async () => {
  await startImageServer();
  images['a.png'] = await gradientImage('left-right', 'red');
  images['b.png'] = await gradientImage('top-bottom', 'blue');
  images['a-small.png'] = await sharp(images['a.png']).resize(16, 16).png().toBuffer();
  await seedFixtures();
});

afterAllDb(async () => {
  await cleanup();
  await closeImageServer();
});

itDb('indexProductImage stamps the product tenant and searchByImage returns the REAL product', async () => {
  await indexProductImage(PROD_A, `${baseUrl}/a.png`);
  const row = await prisma.productVisualIndex.findUnique({ where: { product_id: PROD_A } });
  expect(row).not.toBeNull();
  expect(row?.tenant_id).toBe(1); // inherited from the product row, not the caller

  // Upload the SAME image (resized — perceptual hash is scale-tolerant) → the
  // real product must come back.
  const result = await searchByImage(images['a-small.png'], { limit: 5 });
  const ids = result.matches.map((m) => m.product.id);
  expect(ids).toContain(PROD_A);
  const matchA = result.matches.find((m) => m.product.id === PROD_A);
  expect(matchA!.similarity).toBeGreaterThanOrEqual(85);
});

itDb('image search surfaces ACTIVE products only (never drafts/inactive)', async () => {
  await indexProductImage(PROD_C, `${baseUrl}/a.png`); // INACTIVE product
  const result = await searchByImage(images['a.png'], { limit: 20 });
  const ids = result.matches.map((m) => m.product.id);
  expect(ids).toContain(PROD_A);
  expect(ids).not.toContain(PROD_C);
});

itDb('visual search is a cross-tenant mall: tenant 2 products match, owner reads stay isolated', async () => {
  // PROD_D belongs to tenant 2 — index it under a tenant-2 ambient context
  // (this mirrors the tenant-scoped vendor/admin indexing flow).
  await runWithTenantContext(
    { tenantId: 2, userId: VENDOR_T2, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.aid', requestId: 'aid-t2' },
    () => indexProductImage(PROD_D, `${baseUrl}/a.png`),
  );
  const result = await searchByImage(images['a.png'], { limit: 20 });
  const ids = result.matches.map((m) => m.product.id);
  expect(ids).toContain(PROD_A);
  expect(ids).toContain(PROD_D); // mall semantics — any tenant's product

  // Owner-context read: tenant 1 sees only its OWN visual-index rows.
  const tenantScoped = tenantPrisma(TEST_TENANT_CONTEXT);
  const own = await tenantScoped.productVisualIndex.findMany({ where: { product_id: { in: [PROD_A, PROD_D] } } });
  expect(own.map((r) => r.product_id)).toEqual([PROD_A]); // PROD_D belongs to tenant 2
});

itDb('voice search: transcript → shared pipeline → REAL products only', async () => {
  const transcript = await transcribeAudio({ webSpeechText: 'Noise Cancelling Headphones' });
  expect(transcript.provider).toBe('web-speech');
  expect(transcript.text).toContain('Noise Cancelling');

  const result = await searchProducts({ q: transcript.text, limit: 20 });
  expect(result.items.length).toBeGreaterThan(0);
  // Every returned item must be a real, ACTIVE product row.
  const ids = result.items.map((p: { id: number }) => p.id);
  const dbRows = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, status: true } });
  expect(dbRows.length).toBe(ids.length); // no fabricated ids
  expect(dbRows.every((r) => r.status === 'ACTIVE')).toBe(true);
});

itDb('assistantSearch returns REAL products only, with reasons, never fabricated', async () => {
  const result = await assistantSearch('noise cancelling headphones', { limit: 5 });
  expect(result.query).toBe('noise cancelling headphones');
  expect(result.matches.length).toBeGreaterThan(0);
  expect(result.total).toBe(result.matches.length);
  for (const m of result.matches) {
    expect(m.product_id).toBeGreaterThan(0);
    expect(m.name.length).toBeGreaterThan(0);
    expect(m.reason.length).toBeGreaterThan(0);
    expect(m.score).toBeGreaterThan(0);
  }
  // Ground truth: every matched id EXISTS in the products table and is ACTIVE.
  const ids = result.matches.map((m) => m.product_id);
  const dbRows = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, status: true } });
  expect(dbRows.length).toBe(ids.length);
  expect(dbRows.every((r) => r.status === 'ACTIVE')).toBe(true);
});

itDb('assistantSearch: limit honored, empty query rejected, unknown query → zero matches', async () => {
  const limited = await assistantSearch('headphones', { limit: 2 });
  expect(limited.matches.length).toBeLessThanOrEqual(2);

  await expect(assistantSearch('   ')).rejects.toMatchObject({ code: 'EMPTY_QUERY', statusCode: 400 });

  const nothing = await assistantSearch('zzqqx nonexistent product', { limit: 5 });
  expect(nothing.matches).toEqual([]);
  expect(nothing.total).toBe(0);
});

itDb('pre-existing aiRecommendation surfaces are FORCE-RLS-correct and return real products', async () => {
  // give the customer a view on PROD_A (category-null fallback path still returns ACTIVE products)
  await prisma.productView.create({ data: { product_id: PROD_A, user_id: CUSTOMER_T1, tenant_id: 1 } });

  const forYou = await getForYou(CUSTOMER_T1, 10);
  expect(forYou.length).toBeGreaterThan(0);
  for (const p of forYou) expect(p.status).toBe('ACTIVE');

  const similar = await getSimilar(PROD_A, 10);
  expect(similar.length).toBeGreaterThan(0);
  for (const p of similar) {
    expect(p.status).toBe('ACTIVE');
    expect(p.id).not.toBe(PROD_A);
  }

  const fbt = await getFrequentlyBoughtTogether(PROD_A, 10);
  expect(fbt.length).toBeGreaterThan(0);
  for (const p of fbt) expect(p.status).toBe('ACTIVE');
});

itDb('createProduct auto-indexes the cover image post-commit (best-effort hook)', async () => {
  const created = await runWithTenantContext(
    { tenantId: 1, userId: VENDOR_T1, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.aid', requestId: 'aid-create' },
    () => createProduct({
      vendorId: VENDOR_T1,
      name: `AID Auto Index ${uniq()}`,
      description: 'Auto-indexed cover image product',
      price: 100,
      stock: 5,
      images: [`${baseUrl}/a.png`],
      tags: ['audio'],
    }),
  );

  const indexed = await waitFor(async () => {
    const row = await prisma.productVisualIndex.findUnique({ where: { product_id: created.id } });
    return Boolean(row);
  });
  expect(indexed).toBe(true);
  const row = await prisma.productVisualIndex.findUnique({ where: { product_id: created.id } });
  expect(row?.tenant_id).toBe(1);
});

itDb('primary media indexing follows the cover and clears stale hashes after removal or unsafe references', async () => {
  const media = await addMedia(VENDOR_T1, PROD_B, { url: `${baseUrl}/b.png`, type: 'image', isPrimary: true });
  const indexed = await waitFor(async () => {
    const row = await prisma.productVisualIndex.findUnique({ where: { product_id: PROD_B } });
    return Boolean(row);
  });
  expect(indexed).toBe(true);
  const row = await prisma.productVisualIndex.findUnique({ where: { product_id: PROD_B } });
  expect(row?.tenant_id).toBe(1);

  await deleteMedia(VENDOR_T1, media.id);
  const removed = await waitFor(async () =>
    (await prisma.productVisualIndex.findUnique({ where: { product_id: PROD_B } })) === null,
  );
  expect(removed).toBe(true);

  const replacement = await addMedia(VENDOR_T1, PROD_B, { url: `${baseUrl}/b.png`, type: 'image', isPrimary: true });
  const replacementIndexed = await waitFor(async () =>
    Boolean(await prisma.productVisualIndex.findUnique({ where: { product_id: PROD_B } })),
  );
  expect(replacementIndexed).toBe(true);
  await withTenantContext(TEST_TENANT_CONTEXT, async (tx) => {
    await tx.productMedia.delete({ where: { id: replacement.id } });
    await tx.product.update({
      where: { id: PROD_B },
      data: { images: { images: ['javascript:alert(1)'], videos: [] } },
    });
    scheduleVisualIndex(PROD_B, ['javascript:alert(1)']);
  });
  const invalidReferenceCleared = await waitFor(async () =>
    (await prisma.productVisualIndex.findUnique({ where: { product_id: PROD_B } })) === null,
  );
  expect(invalidReferenceCleared).toBe(true);
});

itDb('createTypedProduct with a cover image auto-indexes (typed-create path)', async () => {
  const created = await runWithTenantContext(
    { tenantId: 1, userId: VENDOR_T1, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.aid', requestId: 'aid-typed' },
    () => createTypedProduct(VENDOR_T1, 'PHYSICAL', {
      name: `AID Typed Auto Index ${uniq()}`,
      description: 'Typed physical product with cover image',
      price: 200,
      stock: 3,
      images: [`${baseUrl}/a.png`],
      publish: true,
    }),
  );
  const indexed = await waitFor(async () => {
    const row = await prisma.productVisualIndex.findUnique({ where: { product_id: created.product.id } });
    return Boolean(row);
  });
  expect(indexed).toBe(true);
});

itDb('reindexAllProductImages runs as a platform op and re-indexes real products', async () => {
  // Delete PROD_A's index row, then the platform reindex must restore it
  // (proves the reindex is NOT a zero-row no-op under FORCE RLS).
  await prisma.productVisualIndex.delete({ where: { product_id: PROD_A } }).catch(() => null);
  const result = await reindexAllProductImages();
  expect(result.indexed).toBeGreaterThan(0);
  const row = await prisma.productVisualIndex.findUnique({ where: { product_id: PROD_A } });
  expect(row).not.toBeNull();
  expect(row?.tenant_id).toBe(1);
});
});
