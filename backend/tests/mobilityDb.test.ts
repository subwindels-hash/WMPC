/**
 * Automotive & Mobility parts and bicycles through the real engine: listing →
 * review → compatibility search → checkout → wallet payment → stock, escrow,
 * settlement and delivery. Requests go through the mounted HTTP API. Needs a disposable migrated database:
 *   WMPC_RUN_DB_TESTS=1 npx vitest run tests/mobilityDb
 */
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Server } from 'node:http';
import express from 'express';
import { beforeAllDb, describeDb, tenantPrisma, TEST_SUPER_CONTEXT } from './dbGate.js';
import { runWithTenantContext } from '../src/config/database.js';
import { signAccessToken } from '../src/utils/token.js';
import { seedMarketplaceCategories } from '../prisma/marketplace-categories.js';

// Builds its own tenant, roles, users and wallets: CI's database is migrated but not seeded.
describeDb('mobility parts on a real database', () => {
  const prisma = tenantPrisma();
  const tag = Date.now().toString(36);
  let vendor: number, buyer: number, admin: number;
  let server: Server;
  let url = '';
  const tokens: Record<string, string> = {};
  let mobility: typeof import('../src/services/mobility.service.js');
  let category: (slug: string) => Promise<number>;
  /** For direct service calls, which in production run inside a request context. */
  const asStaff = <T>(fn: () => Promise<T>) => runWithTenantContext(TEST_SUPER_CONTEXT, fn) as Promise<T>;

  // Standard roles come from the shared fixtures, which insert them with fixed ids.
  beforeAllDb(() => {});
  beforeAll(async () => {
    const tenant = await prisma.tenant.upsert({ where: { slug: 'wmpc' }, update: {}, create: { slug: 'wmpc', name: 'WMPC' } });
    await seedMarketplaceCategories(prisma, tenant.id);
    const user = async (who: string, roleName: string) => {
      const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
      const u = await prisma.user.create({ data: { email: `${who}-${tag}@example.test`, first_name: 'Mobility', last_name: who, password_hash: 'x', role_id: role.id, tenant_id: tenant.id, email_verified: true } });
      tokens[who] = signAccessToken({ userId: u.id, email: u.email, roleId: role.id, roleName, tokenVersion: 0 });
      return u.id;
    };
    vendor = await user('vendor', 'VENDOR');
    buyer = await user('buyer', 'CUSTOMER');
    admin = await user('admin', 'SUPER_ADMIN');
    mobility = await import('../src/services/mobility.service.js');
    const app = express();
    app.use(express.json());
    app.use((await import('../src/middleware/tenant.middleware.js')).tenantMiddleware);
    app.use((await import('../src/middleware/databaseContext.middleware.js')).databaseContextMiddleware);
    app.use('/api/v1', (await import('../src/routes/index.js')).router);
    app.use((await import('../src/middleware/errorHandler.js')).globalErrorHandler);
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/v1`;
    category = async (slug) => (await prisma.productCategory.findUniqueOrThrow({ where: { slug } })).id;
    await prisma.wallet.create({ data: { user_id: buyer, balance: 5_000_000, tenant_id: tenant.id } });
    // Escrow release needs a vendor wallet.
    await prisma.wallet.create({ data: { user_id: vendor, tenant_id: tenant.id } });
  }, 120_000);
  afterAll(() => { server?.close(); });

  const api = async (who: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(url + path, {
      method, headers: { 'content-type': 'application/json', 'x-tenant-id': 'wmpc', authorization: `Bearer ${tokens[who]}`, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json() as { data?: any; error?: { code?: string; message?: string }; code?: string };
    return { status: res.status, data: json.data, code: json.error?.code ?? json.code, json };
  };
  const address = { fullName: 'Test Buyer', address: '1 Test Street', city: 'Lagos', state: 'Lagos', country: 'NG', phone: '+2348000000000' };

  const base = () => ({
    condition: 'NEW' as const, price: 25_000, currency: 'NGN', stock: 5, images: ['/demo-cars/interior.jpg'],
    description: 'Listing created by the automated mobility test.', shippingAvailable: true, deliveryLocation: 'Lagos', universalFit: false,
  });
  const pads = async () => ({
    ...base(), listingType: 'AUTOMOTIVE_PART' as const, categoryId: await category('automotive-parts--brake-systems'),
    name: `Brake pads ${tag}`, brand: 'Bosch', sku: `PAD-${tag}`, warrantyInfo: '6 months',
    fitments: [{ make: 'Toyota', model: 'Camry', yearFrom: 2018, yearTo: 2022, oemNumber: `04465-${tag}` }],
  });

  it('lists, reviews, finds by compatibility and sells through the existing order engine', async () => {
    const input = await pads();
    const { productId, status } = await asStaff(() => mobility.saveListing(vendor, input));
    expect(status).toBe('PENDING_REVIEW');
    expect((await asStaff(() => mobility.search({ make: 'Toyota', q: tag }))).total).toBe(0);
    // A vendor cannot publish around the review.
    await api('vendor', 'POST', `/vendor-products/${productId}/publish`, { action: 'publish_now' });
    await api('vendor', 'PUT', `/products/${productId}`, { status: 'ACTIVE' });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: productId } })).status).toBe('PENDING_REVIEW');
    expect((await api('buyer', 'POST', `/admin/mobility/listings/${productId}/review`, { approve: true })).status).toBe(403);
    expect((await api('admin', 'POST', `/admin/mobility/listings/${productId}/review`, { approve: true })).status).toBe(200);

    const find = async (extra: Record<string, unknown>) => (await asStaff(() => mobility.search({ q: tag, ...extra }))).items.map((i) => i.id);
    expect(await find({ kind: 'AUTOMOTIVE', make: 'toyota', model: 'camry', year: 2020 })).toEqual([productId]);
    expect(await find({ make: 'Toyota', year: 2015 })).toEqual([]);
    expect(await find({ make: 'Honda' })).toEqual([]);
    expect(await find({ kind: 'BICYCLE' })).toEqual([]);
    expect(await find({ partNumber: `04465 ${tag.toUpperCase()}` })).toEqual([productId]);
    expect(await find({ condition: 'NEW', minPrice: 20_000, maxPrice: 30_000 })).toEqual([productId]);
    expect((await asStaff(() => mobility.compatibility(productId)))?.fitments).toHaveLength(1);

    const placed = await api('buyer', 'POST', '/orders', {
      vendorId: vendor, items: [{ productId, quantity: 2, productName: 'Brake pads', unitPrice: 1 }], paymentMethod: 'WALLET', shippingAddress: address,
    }, { 'idempotency-key': `mobility-${tag}` });
    expect(placed.status, JSON.stringify(placed.json)).toBeLessThan(300);
    const id = (placed.data.order ?? placed.data).id as number;

    expect((await prisma.order.findUniqueOrThrow({ where: { id } })).status).toBe('PAID');
    expect((await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock).toBe(3);
    expect((await prisma.escrowLedger.findUniqueOrThrow({ where: { order_id: id } })).status).toBe('HELD');
    expect(await prisma.walletLedger.count({ where: { related_entity: 'order', related_entity_id: id, type: 'DEBIT' } })).toBe(1);
    const { ensureSettlementForPaidOrder } = await import('../src/services/vendorPayout.service.js');
    await expect.poll(async () => (await asStaff(() => ensureSettlementForPaidOrder(id))).settlementId, { timeout: 20_000 }).not.toBeNull();

    for (const status of ['PROCESSING', 'SHIPPED']) {
      const moved = await api('vendor', 'PUT', `/orders/${id}/status`, { status });
      expect(moved.status, JSON.stringify(moved.json)).toBeLessThan(300);
    }
    expect((await api('buyer', 'POST', `/orders/${id}/confirm-delivery`, {})).status).toBeLessThan(300);
    expect((await prisma.order.findUniqueOrThrow({ where: { id } })).status).toBe('COMPLETED');
    expect((await prisma.escrowLedger.findUniqueOrThrow({ where: { order_id: id } })).status).toBe('RELEASED');
  }, 120_000);

  it('charges a quoted home delivery and rejects a quote for a different request', async () => {
    const rule = await api('admin', 'POST', '/admin/delivery/pricing-rules', {
      name: `Flat ${tag}`, destinationState: `Mob-${tag}`, method: 'HOME_DELIVERY', serviceLevel: 'STANDARD', basis: 'FLAT', baseAmount: 2_500,
    });
    expect(rule.status, JSON.stringify(rule.json)).toBeLessThan(300);
    const { productId } = await asStaff(async () => mobility.saveListing(vendor, { ...(await pads()), name: `Shipped pads ${tag}`, sku: `SHIP-${tag}` }));
    await asStaff(() => mobility.reviewListing(admin, productId, true));
    const quote = await api('buyer', 'POST', '/delivery/quotes', {
      vendorId: vendor, address: { line1: address.address, city: address.city, state: `Mob-${tag}`, country: 'NG' },
      items: [{ productId, quantity: 1 }], method: 'HOME_DELIVERY', serviceLevel: 'STANDARD',
    });
    expect(quote.status, JSON.stringify(quote.json)).toBe(201);
    const buy = (serviceLevel?: string) => api('buyer', 'POST', '/orders', {
      vendorId: vendor, items: [{ productId, quantity: 1, productName: 'Brake pads', unitPrice: 1 }], paymentMethod: 'WALLET',
      deliveryQuoteRef: quote.data.quoteRef, deliveryShippingFee: quote.data.amount, deliveryMethod: 'HOME_DELIVERY',
      shippingAddress: { ...address, state: `Mob-${tag}`, line1: address.address, ...(serviceLevel ? { serviceLevel } : {}) },
    });
    const stale = await buy();
    expect([stale.status, stale.code]).toEqual([409, 'DELIVERY_QUOTE_REQUEST_CHANGED']);
    const placed = await buy('STANDARD');
    expect(placed.status, JSON.stringify(placed.json)).toBeLessThan(300);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: (placed.data.order ?? placed.data).id as number } });
    expect([order.status, Number(order.shipping_fee), Number(order.total_amount)]).toEqual(['PAID', 2_500, 27_500]);
  }, 120_000);

  it('files complete cars and motorcycles under categories the admin can switch off', async () => {
    const seller = await api('vendor', 'PUT', '/automotive/seller', {
      seller_type: 'INDIVIDUAL', display_name: 'Category Motors', phone: '+2348000000001', address: '1 Test Road', city: 'Lagos', country: 'NG',
    });
    expect(seller.status, JSON.stringify(seller.json)).toBeLessThan(300);
    expect((await api('admin', 'POST', `/admin/automotive/sellers/${seller.data.id}/review`, { status: 'VERIFIED' })).status).toBe(200);
    const scooters = await category('motorcycles-bikes--scooters');
    const scooter = {
      make: 'Honda', model: `Lead ${tag}`, year: 2022, price: 900_000, currency: 'NGN', condition: 'NIGERIAN_USED', body_type: 'MOTORCYCLE',
      transmission: 'AUTOMATIC', fuel_type: 'PETROL', mileage_km: 4_000, color: 'Red', country: 'NG', city: 'Lagos', category_id: scooters,
      description: 'A scooter listed by the automated category test.', images: [{ url: '/demo-cars/interior.jpg', kind: 'EXTERIOR' }],
    };
    expect((await api('vendor', 'POST', '/automotive/seller/vehicles', { ...scooter, category_id: await category('automotive-vehicles--luxury-cars') })).code).toBe('CATEGORY_BODY_MISMATCH');
    const made = await api('vendor', 'POST', '/automotive/seller/vehicles', scooter);
    expect(made.status, JSON.stringify(made.json)).toBeLessThan(300);
    expect(made.data.category_id).toBe(scooters);
    expect((await api('vendor', 'POST', `/automotive/seller/vehicles/${made.data.id}/submit`, {})).status).toBeLessThan(300);
    const approved = await api('admin', 'POST', `/admin/automotive/vehicles/${made.data.id}/moderate`, { action: 'approve' });
    expect(approved.status, JSON.stringify(approved.json)).toBeLessThan(300);

    const found = async () => (await api('buyer', 'GET', `/automotive/vehicles?category=motorcycles-bikes--scooters&q=${tag}`)).data.length;
    expect(await found()).toBe(1);
    await prisma.productCategory.update({ where: { id: scooters }, data: { is_active: false } });
    try {
      expect(await found()).toBe(0);
      expect((await api('buyer', 'POST', `/automotive/vehicles/${made.data.id}/orders`, { mode: 'buy', expectedPrice: scooter.price }, { 'idempotency-key': crypto.randomUUID() })).code).toBe('CATEGORY_DISABLED');
      expect((await api('vendor', 'POST', '/automotive/seller/vehicles', scooter)).code).toBe('CATEGORY_DISABLED');
    } finally {
      await prisma.productCategory.update({ where: { id: scooters }, data: { is_active: true } });
    }
  }, 120_000);

  it('lists a bicycle and a motorcycle part and finds them', async () => {
    const bike = await asStaff(async () => mobility.saveListing(vendor, {
      ...base(), listingType: 'BICYCLE', categoryId: await category('bicycles--mountain-bikes'), name: `Trail bike ${tag}`,
      brand: 'Trek', model: 'Marlin 5', sku: `BIKE-${tag}`, fitments: [{ bicycleType: 'Mountain', frameSize: 'M', wheelSize: '29' }],
    }));
    const chain = await asStaff(async () => mobility.saveListing(vendor, {
      ...base(), listingType: 'MOTORCYCLE_PART', categoryId: await category('motorcycle-parts--chains-sprockets'), name: `Chain kit ${tag}`,
      brand: 'DID', sku: `CHAIN-${tag}`, fitments: [{ make: 'Bajaj', model: 'Boxer', engineCc: 100, partNumber: 'DID-428' }],
    }));
    for (const id of [bike.productId, chain.productId]) await asStaff(() => mobility.reviewListing(admin, id, true));
    expect((await asStaff(() => mobility.search({ q: tag, kind: 'BICYCLE', make: 'trek' }))).items.map((i) => i.id)).toEqual([bike.productId]);
    expect((await asStaff(() => mobility.search({ q: tag, wheelSize: '29' }))).items.map((i) => i.id)).toEqual([bike.productId]);
    expect((await asStaff(() => mobility.search({ q: tag, make: 'Bajaj', cc: 100 }))).items.map((i) => i.id)).toEqual([chain.productId]);
    expect((await asStaff(() => mobility.search({ q: tag, make: 'Bajaj', cc: 150 }))).total).toBe(0);
  }, 120_000);

  it('enforces category, brand and collection-only rules', async () => {
    const input = { ...(await pads()), name: `Pickup pads ${tag}`, sku: `PICK-${tag}`, shippingAvailable: false };
    await expect(asStaff(() => mobility.saveListing(vendor, { ...input, listingType: 'BICYCLE_PART' }))).rejects.toMatchObject({ code: 'TYPE_CATEGORY_MISMATCH' });
    await expect(asStaff(() => mobility.saveListing(vendor, { ...input, fitments: [] }))).rejects.toMatchObject({ code: 'FITMENT_REQUIRED' });
    await expect(asStaff(async () => mobility.saveListing(vendor, { ...input, categoryId: await category('automotive-vehicles--luxury-cars') }))).rejects.toMatchObject({ code: 'VEHICLE_CATEGORY' });

    const brand = await asStaff(() => mobility.addCatalog({ kind: 'AUTOMOTIVE', make: `Make${tag}` }));
    await asStaff(() => mobility.setCatalogActive(brand.id, false));
    await expect(asStaff(() => mobility.saveListing(vendor, { ...input, fitments: [{ make: `Make${tag}` }] }))).rejects.toMatchObject({ code: 'BRAND_DISABLED' });

    const { productId } = await asStaff(() => mobility.saveListing(vendor, input));
    await asStaff(() => mobility.reviewListing(admin, productId, true));
    const buy = () => api('buyer', 'POST', '/orders', {
      vendorId: vendor, items: [{ productId, quantity: 1, productName: 'Brake pads', unitPrice: 1 }], paymentMethod: 'WALLET', shippingAddress: address, deliveryMethod: 'HOME_DELIVERY',
    });
    expect((await buy()).code).toBe('COLLECTION_ONLY');

    const id = await category('automotive-parts--brake-systems');
    await prisma.productCategory.update({ where: { id }, data: { is_active: false } });
    try {
      expect((await asStaff(() => mobility.search({ q: tag, make: 'Toyota' }))).total).toBe(0);
      expect((await buy()).code).toBe('CATEGORY_DISABLED');
      await expect(asStaff(() => mobility.saveListing(vendor, input))).rejects.toMatchObject({ code: 'CATEGORY_DISABLED' });
    } finally {
      await prisma.productCategory.update({ where: { id }, data: { is_active: true } });
    }

    expect(await asStaff(() => mobility.setCommission(id, 7.5))).toEqual({ categories: 1, rate: 7.5 });
    const { resolveCommissionRate } = await import('../src/services/commission.service.js');
    // A vendor-specific rate would win, so use an account without one.
    expect((await asStaff(() => resolveCommissionRate({ vendorId: admin, categoryId: id, orderAmount: 1000 }))).amount).toBe(75);
  }, 120_000);
});
