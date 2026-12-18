import { afterAllDb, beforeAllDb, describeDb, itDb, tenantPrisma, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { expect } from 'vitest';
import { withTenantContext, type RequestContext } from '../src/config/database.js';
import { barcodeLookup, listProductBarcodes, setProductBarcodes } from '../src/services/barcodeSearch.service.js';
import { searchProducts, searchUnified } from '../src/services/search.service.js';
import { updateProduct } from '../src/services/product.service.js';
import { CACHE_NAMESPACE, cacheInvalidatePrefix } from '../src/services/cache.service.js';

/**
 * Unified search — REAL database acceptance evidence.
 *
 * Gated behind WMPC_RUN_DB_TESTS=1 (see tests/dbGate.ts): offline it SKIPS, it
 * never fakes a pass. With a real PostgreSQL it proves the acceptance criteria
 * that cannot be proven with mocks:
 *
 *  • text search returns real catalogue rows (with currency, vendor, rating);
 *  • a barcode scan finds an existing product by its stored identifier;
 *  • an unknown/mis-scanned code returns "not found" — never an invented product;
 *  • a WMPC QR link resolves to the listing, an external QR link does not navigate;
 *  • unpublishing a listing removes it from search and barcode lookup at once;
 *  • one tenant's identifiers cannot be read or written by another tenant's vendor;
 *  • identifier writes go through the vendor's own tenant context (FORCE RLS).
 *
 *   WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://... npx vitest run tests/barcodeSearchDb.test.ts
 */
const db = tenantPrisma();

const TENANT_A = 1;
const TENANT_B = 2;

const VENDOR_A_CONTEXT: RequestContext = {
  tenantId: TENANT_A, userId: 0, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'test.barcode.vendor-a',
};

let vendorA = 0;
let vendorB = 0;
let productA = 0;
let productB = 0;
let serviceA = 0;
const slug = `barcode-suite-${uniq()}`;
const EAN_13 = '5901234123457';
const UPC_A = '036000291452';
const SKU = `WMPC-VARIANT-${uniq()}`;
const PRODUCT_SKU = `WMPC-PRODUCT-${uniq()}`;

beforeAllDb(async () => {
  // tests/dbGate.ts already upserts the standard roles (VENDOR = fixture id 9002).
  const vendorRole = await db.role.findFirstOrThrow({ where: { name: 'VENDOR' } });

  vendorA = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const user = await tx.user.create({
      data: {
        tenant_id: TENANT_A, email: `barcode-a-${slug}@example.test`, password_hash: 'x',
        first_name: 'Barcode', last_name: 'Vendor A', role_id: vendorRole.id, account_status: 'ACTIVE',
      },
    });
    await tx.vendorProfile.create({
      data: {
        tenant_id: TENANT_A, user_id: user.id, vendor_type: 'GENERAL',
        business_name: `Abuja Sneaker Supply ${slug}`, what_are_you_selling: 'Sneakers and sportswear',
        is_verified: true,
      },
    });
    return user.id;
  });

  vendorB = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const user = await tx.user.create({
      data: {
        tenant_id: TENANT_B, email: `barcode-b-${slug}@example.test`, password_hash: 'x',
        first_name: 'Barcode', last_name: 'Vendor B', role_id: vendorRole.id, account_status: 'ACTIVE',
      },
    });
    await tx.vendorProfile.create({
      data: {
        tenant_id: TENANT_B, user_id: user.id, vendor_type: 'GENERAL',
        business_name: `Lagos Kicks ${slug}`, what_are_you_selling: 'Sneakers', is_verified: false,
      },
    });
    return user.id;
  });

  productA = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const product = await tx.product.create({
      data: {
        tenant_id: TENANT_A, vendor_id: vendorA, name: `Silver Wrist Watch ${slug}`, slug: `watch-${slug}`,
        description: 'Affordable silver wrist watch for everyday wear', price: 45000, currency: 'NGN',
        status: 'ACTIVE', stock: 7, product_type: 'PHYSICAL', tags: ['watch', 'silver'],
        sku: PRODUCT_SKU,
        images: { images: ['/uploads/watch.jpg'] }, average_rating: 4.4, rating_count: 18,
      },
    });
    await tx.productVariation.create({
      data: { tenant_id: TENANT_A, product_id: product.id, sku: SKU, name: 'Silver / 42mm', attributes: {}, stock: 3, is_active: true },
    });
    return product.id;
  });

  serviceA = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const product = await tx.product.create({
      data: {
        tenant_id: TENANT_A, vendor_id: vendorA, name: `Graphic Designer For Hire ${slug}`, slug: `designer-${slug}`,
        description: 'Brand identity and social media design', price: 25000, currency: 'NGN',
        status: 'ACTIVE', stock: 1, product_type: 'SERVICE', tags: ['design', 'branding'],
      },
    });
    return product.id;
  });

  productB = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const product = await tx.product.create({
      data: {
        tenant_id: TENANT_B, vendor_id: vendorB, name: `Tenant B Secret Sneaker ${slug}`, slug: `tenant-b-${slug}`,
        description: 'Belongs to another tenant', price: 99000, currency: 'NGN',
        status: 'ACTIVE', stock: 2, product_type: 'PHYSICAL',
      },
    });
    // A barcode published by tenant B for ITS OWN product.
    await tx.productBarcode.create({
      data: { tenant_id: TENANT_B, product_id: product.id, code: '9780306406157', format: 'EAN_13' },
    });
    return product.id;
  });

  // The suite's own identifier set (through the service, so RLS is exercised).
  await setProductBarcodes(productA, vendorA, [
    { code: EAN_13, isPrimary: true, label: 'Retail box EAN' },
    { code: UPC_A, label: 'US carton' },
  ]);
}, 120_000);

afterAllDb(async () => {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const ids = [productA, productB, serviceA].filter(Boolean);
    if (ids.length) await tx.product.deleteMany({ where: { id: { in: ids } } });
    const users = [vendorA, vendorB].filter(Boolean);
    if (users.length) await tx.user.deleteMany({ where: { id: { in: users } } });
  });
});

describeDb('unified search against a real database', () => {
  itDb('text search returns real catalogue rows with price, currency, vendor and rating', async () => {
    const result = await searchProducts({ q: `silver wrist watch ${slug}`, limit: 10 });
    const found = result.items.find((item) => Number((item as { id: number }).id) === productA);
    expect(found, 'the published product must be returned by text search').toBeTruthy();
    const row = found as unknown as { price: unknown; currency: string; vendor: { vendor_profile: { business_name: string; is_verified: boolean } }; average_rating: unknown; rating_count: number };
    expect(Number(row.price)).toBe(45000);
    expect(row.currency).toBe('NGN');
    expect(row.vendor.vendor_profile.business_name).toContain('Abuja Sneaker Supply');
    expect(row.vendor.vendor_profile.is_verified).toBe(true);
    expect(Number(row.average_rating)).toBeCloseTo(4.4, 1);
    expect(row.rating_count).toBe(18);
  }, 60_000);

  itDb('unified search splits products and professional services from the same catalogue', async () => {
    const unified = await searchUnified({ q: slug, entityType: 'all', limit: 20 });
    expect(unified.products.some((item) => Number((item as { id: number }).id) === productA)).toBe(true);
    expect(unified.services.some((item) => Number((item as { id: number }).id) === serviceA)).toBe(true);
    expect(unified.meta.total).toBeGreaterThan(0);
  }, 60_000);

  itDb('a partial, misspelled query still finds the listing (fuzzy + synonym path)', async () => {
    const typo = await searchProducts({ q: `slvr wrist wtch ${slug}`, limit: 20 });
    const ids = typo.items.map((item) => Number((item as { id: number }).id));
    expect(ids).toContain(productA);
  }, 60_000);
});

describeDb('barcode / QR search against a real database', () => {
  itDb('publishes identifiers through the vendor context and reads them back', async () => {
    const stored = await listProductBarcodes(productA, vendorA);
    expect(stored.map((row) => row.code).sort()).toEqual([EAN_13, UPC_A].sort());
    expect(stored.find((row) => row.code === EAN_13)?.is_primary).toBe(true);
    expect(stored.find((row) => row.code === EAN_13)?.format).toBe('EAN_13');
  }, 60_000);

  itDb('finds the existing product by its stored EAN-13', async () => {
    const result = await barcodeLookup(EAN_13, { format: 'EAN_13' });
    expect(result.found).toBe(true);
    expect(result.matchedBy).toBe('barcode');
    expect(result.product?.id).toBe(productA);
    expect(result.product?.url).toBe(`/products/${productA}`);
    expect(result.product?.currency).toBe('NGN');
    expect(result.product?.vendor?.name).toContain('Abuja Sneaker Supply');
  }, 60_000);

  itDb('finds the same product from a decoder-normalised form (0-prefixed EAN-13)', async () => {
    // zxing reports a UPC-A symbol as its zero-prefixed EAN-13.
    const result = await barcodeLookup(`0${UPC_A}`, { format: 'EAN_13' });
    expect(result.found).toBe(true);
    expect(result.product?.id).toBe(productA);
  }, 60_000);

  itDb('matches a stored variation SKU scanned as Code 128', async () => {
    const result = await barcodeLookup(SKU, { format: 'CODE_128' });
    expect(result.found).toBe(true);
    expect(result.matchedBy).toBe('sku');
    expect(result.product?.id).toBe(productA);
  }, 60_000);

  itDb('matches the product-level SKU when the listing has no matching variation', async () => {
    const result = await barcodeLookup(PRODUCT_SKU, { format: 'CODE_128' });
    expect(result.found).toBe(true);
    expect(result.matchedBy).toBe('sku');
    expect(result.product?.id).toBe(productA);
  }, 60_000);

  itDb('returns an honest "not found" for an unknown code — never an invented product', async () => {
    // 2000000000015 is a valid EAN-13 (check digit verified) that no WMPC
    // listing carries — the "shopper scans something we do not sell" case.
    const result = await barcodeLookup('2000000000015', { format: 'EAN_13' });
    expect(result.found).toBe(false);
    expect(result.product).toBeNull();
    expect(result.message).toMatch(/product not found/i);
    expect(result.analyticsLabel).toMatch(/not-found/);
  }, 60_000);

  itDb('rejects a mis-scanned code (bad GS1 check digit) before touching the catalogue', async () => {
    const result = await barcodeLookup('5901234123456');
    expect(result.found).toBe(false);
    expect(result.message).toMatch(/check digit/i);
    expect(result.analyticsLabel).toMatch(/invalid/);
  }, 60_000);

  itDb('offers real alternatives from text search when a scan misses', async () => {
    const result = await barcodeLookup('2000000000015', { format: 'EAN_13', alternativeQuery: `silver watch ${slug}` });
    expect(result.found).toBe(false);
    expect(result.alternatives.some((item) => item.id === productA)).toBe(true);
  }, 60_000);

  itDb('resolves a WMPC product QR link to the real listing', async () => {
    const result = await barcodeLookup(`https://www.windelslife.com/products/${productA}`, { format: 'QR_CODE' });
    expect(result.found).toBe(true);
    expect(result.matchedBy).toBe('qr-listing');
    expect(result.product?.id).toBe(productA);
  }, 60_000);

  itDb('never navigates an external QR link and never searches with it', async () => {
    const result = await barcodeLookup('https://evil.example.com/promo?ref=abc', { format: 'QR_CODE' });
    expect(result.found).toBe(false);
    expect(result.qr?.kind).toBe('EXTERNAL_URL');
    expect(result.qr?.action).toBe('COPY');
    expect(result.qr?.warning).toMatch(/not a WMPC address/i);
    expect(result.qr?.path).toBeUndefined();
    expect(result.analyticsLabel).toBe('qr:external_url'); // class only, no raw payload
  }, 60_000);

  itDb('turns a plain-text QR payload into a real catalogue search', async () => {
    const result = await barcodeLookup(`silver watch ${slug}`, { format: 'QR_CODE' });
    expect(result.qr?.action).toBe('SEARCH_CATALOG');
    expect(result.found).toBe(true);
    expect(result.matchedBy).toBe('qr-text');
    expect(result.product?.id).toBe(productA);
  }, 60_000);

  itDb('a listing that is unpublished stops resolving immediately (no stale index)', async () => {
    // Unpublish through the REAL vendor path, not a raw row update. Since the
    // catalog read cache landed (cache.service.ts — public, non-geo search
    // results are remembered for 30 s and cleared post-commit by
    // invalidateCatalogCaches), a direct `tx.product.update` bypasses the
    // invalidation that every production catalog write performs, leaving a
    // stale cached page no real unpublish can produce. Going through
    // updateProduct exercises the flow a vendor actually triggers.
    await updateProduct(productA, vendorA, { status: 'INACTIVE' });
    // That hook is fire-and-forget after commit, so await the same prefix
    // invalidation here: the assertion tests "unpublished does not resolve",
    // not "our test beats an async cache flush".
    await cacheInvalidatePrefix(`${CACHE_NAMESPACE}:search:`);
    try {
      const barcode = await barcodeLookup(EAN_13, { format: 'EAN_13' });
      expect(barcode.found).toBe(false);
      expect(barcode.message).toMatch(/not published/i);
      const text = await searchProducts({ q: `silver wrist watch ${slug}`, limit: 10 });
      expect(text.items.map((item) => Number((item as { id: number }).id))).not.toContain(productA);
      const qr = await barcodeLookup(`https://www.windelslife.com/products/${productA}`, { format: 'QR_CODE' });
      expect(qr.found).toBe(false);
      expect(qr.message).toMatch(/no longer published/i);
    } finally {
      await updateProduct(productA, vendorA, { status: 'ACTIVE' });
      await cacheInvalidatePrefix(`${CACHE_NAMESPACE}:search:`);
    }
  }, 60_000);
});

describeDb('barcode search — tenant isolation and authorization', () => {
  itDb('never leaks another tenant\'s unpublished listing through its identifier', async () => {
    // Tenant B's product carries 9780306406157. The marketplace read posture is
    // cross-tenant by design (a mall), so an ACTIVE row resolves — but a row
    // that is not publicly visible must not leak any detail at all.
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) =>
      tx.product.update({ where: { id: productB }, data: { status: 'DRAFT' } }));
    try {
      const result = await barcodeLookup('9780306406157', { format: 'EAN_13' });
      expect(result.found).toBe(false);
      expect(result.product).toBeNull();
      expect(JSON.stringify(result)).not.toMatch(/Tenant B Secret Sneaker/);
    } finally {
      await withTenantContext(TEST_SUPER_CONTEXT, async (tx) =>
        tx.product.update({ where: { id: productB }, data: { status: 'ACTIVE' } }));
    }
  }, 60_000);

  itDb('refuses a vendor writing identifiers onto another tenant\'s product (404, no existence leak)', async () => {
    // resolveProductVendor scopes the ownership lookup to the caller's tenant,
    // so a foreign product is NOT FOUND rather than FORBIDDEN: the caller never
    // learns that tenant B's listing exists.
    await expect(setProductBarcodes(productB, vendorA, [{ code: '4006381333931' }]))
      .rejects.toMatchObject({ statusCode: 404 });
    const stillThere = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.productBarcode.count({ where: { product_id: productB, code: '4006381333931' } }));
    expect(stillThere).toBe(0);
  }, 60_000);

  itDb('refuses to read another tenant\'s identifier list', async () => {
    await expect(listProductBarcodes(productB, vendorA)).rejects.toMatchObject({ statusCode: 404 });
  }, 60_000);

  itDb('refuses to publish a code another product already owns', async () => {
    await expect(setProductBarcodes(serviceA, vendorA, [{ code: EAN_13 }]))
      .rejects.toMatchObject({ statusCode: 409, code: 'BARCODE_IN_USE' });
  }, 60_000);

  itDb('refuses to publish an invalid identifier', async () => {
    await expect(setProductBarcodes(productA, vendorA, [{ code: '5901234123456' }]))
      .rejects.toMatchObject({ statusCode: 400, code: 'INVALID_BARCODE' });
  }, 60_000);

  itDb('row-level security hides a tenant\'s identifiers from a vendor context', async () => {
    // Under FORCE RLS a tenant-A context cannot even count tenant-B rows.
    const visibleToA = await withTenantContext(VENDOR_A_CONTEXT, async (tx) =>
      tx.productBarcode.count({ where: { code: '9780306406157' } }));
    expect(visibleToA).toBe(0);
    const visibleToB = await withTenantContext({ ...VENDOR_A_CONTEXT, tenantId: TENANT_B }, async (tx) =>
      tx.productBarcode.count({ where: { code: '9780306406157' } }));
    expect(visibleToB).toBe(1);
  }, 60_000);
});
