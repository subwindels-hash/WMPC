/**
 * Supplier network through the mounted HTTP API: register → verify → list →
 * approve → buy (existing checkout) → suspend, with isolation and gates.
 * Needs a disposable migrated database:
 *   WMPC_RUN_DB_TESTS=1 npx vitest run tests/supplierNetworkDb
 */
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import express from 'express';
import { beforeAllDb, describeDb, tenantPrisma } from './dbGate.js';
import { signAccessToken } from '../src/utils/token.js';

// Object storage and the malware scanner are external to this test.
const files = new Map<string, Buffer>();
vi.mock('../src/middleware/upload.middleware.js', async (original) => ({
  ...(await original<typeof import('../src/middleware/upload.middleware.js')>()),
  storePrivateFile: async (bytes: Buffer, _tenant: number, id: string) => { files.set(id, bytes); },
  readPrivateFile: async (_tenant: number, id: string) => files.get(id)!,
}));

describeDb('supplier network on a real database', () => {
  const prisma = tenantPrisma();
  const tag = Date.now().toString(36);
  const ids: Record<string, number> = {};
  const tokens: Record<string, string> = {};
  let server: Server;
  let url = '';
  let categoryId = 0;

  beforeAllDb(() => {});
  beforeAll(async () => {
    const tenant = await prisma.tenant.upsert({ where: { slug: 'wmpc' }, update: {}, create: { slug: 'wmpc', name: 'WMPC' } });
    for (const [who, roleName] of [['maker', 'VENDOR'], ['other', 'VENDOR'], ['buyer', 'CUSTOMER'], ['admin', 'SUPER_ADMIN']]) {
      const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
      const user = await prisma.user.create({ data: {
        email: `${who}-${tag}@supplier.test`, first_name: 'Supplier', last_name: who, password_hash: 'x', role_id: role.id, tenant_id: tenant.id, email_verified: true,
        ...(roleName === 'VENDOR' ? { vendor_profile: { create: { business_name: `${who} ${tag}`, what_are_you_selling: 'goods', tenant_id: tenant.id } } } : {}),
      } });
      ids[who] = user.id;
      tokens[who] = signAccessToken({ userId: user.id, email: user.email, roleId: role.id, roleName, tokenVersion: 0 });
    }
    // CI's database is migrated but not seeded, so grant what vendors hold in a seeded one.
    const vendorRole = await prisma.role.findUniqueOrThrow({ where: { name: 'VENDOR' } });
    await prisma.permission.createMany({ data: ['create', 'read', 'update'].map((action) => ({ role_id: vendorRole.id, resource: 'products', action })), skipDuplicates: true });
    categoryId = (await prisma.productCategory.create({ data: { name: `Supplier goods ${tag}`, slug: `supplier-goods-${tag}`, tenant_id: tenant.id } })).id;
    await prisma.wallet.create({ data: { user_id: ids.buyer, balance: 5_000_000, tenant_id: tenant.id } });

    const app = express();
    app.use(express.json());
    app.use((await import('../src/middleware/tenant.middleware.js')).tenantMiddleware);
    app.use((await import('../src/middleware/databaseContext.middleware.js')).databaseContextMiddleware);
    app.use('/api/v1', (await import('../src/routes/index.js')).router);
    app.use((await import('../src/middleware/errorHandler.js')).globalErrorHandler);
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/v1`;
  }, 120_000);
  afterAll(() => { server?.close(); });

  const api = async (who: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const raw = Buffer.isBuffer(body);
    const res = await fetch(url + path, {
      method, headers: { 'content-type': 'application/json', 'x-tenant-id': 'wmpc', authorization: `Bearer ${tokens[who]}`, ...headers },
      body: body === undefined ? undefined : raw ? new Uint8Array(body) : JSON.stringify(body),
    });
    const text = await res.text();
    const json = (res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : {}) as { data?: any; error?: { code?: string }; code?: string };
    return { status: res.status, data: json.data, code: json.error?.code ?? json.code, text };
  };

  const details = {
    supplierType: 'MANUFACTURER', businessName: `Shenzhen Parts ${tag}`, country: 'cn', registrationNumber: `REG-${tag}`, taxId: 'TAX-1',
    address: '1 Factory Road, Shenzhen', businessEmail: 'sales@factory.example', businessPhone: '+86 755 0000', representativeName: 'Li Wei',
    manufacturingCategories: ['Electronics'], capabilities: 'Injection moulding and assembly', paymentMethods: ['Bank transfer'],
  };
  const terms = { leadTimeDays: 7, dispatchDays: 2, shipTo: ['NG'], returnTerms: 'Returns within 14 days', certifications: ['CE'] };
  const address = { fullName: 'Test Buyer', address: '1 Test Street', city: 'Lagos', state: 'Lagos', country: 'NG', phone: '+2348000000000' };
  const order = (productId: number, quantity: number, country = 'NG') => api('buyer', 'POST', '/orders', {
    items: [{ productId, quantity, productName: 'Charger', unitPrice: 1 }], vendorId: ids.maker, shippingAddress: { ...address, country }, paymentMethod: 'WALLET',
  }, { 'idempotency-key': `supplier-${tag}-${productId}-${quantity}-${country}-${Math.random()}` });
  const statusOf = async (id: number) => (await prisma.product.findUniqueOrThrow({ where: { id } })).status;

  it('registers, verifies, approves listings, sells and suspends', async () => {
    // A vendor who is already selling keeps doing so while applying.
    const earlier = await api('maker', 'POST', '/products', { name: `Adapter ${tag}`, description: 'Listed before the supplier application.', price: 3_000, stock: 9, categoryId });
    expect(await statusOf(earlier.data.id)).toBe('ACTIVE');

    // Registration: incomplete applications cannot be submitted.
    expect((await api('buyer', 'PUT', '/suppliers/me', details)).status).toBe(403);
    const saved = await api('maker', 'PUT', '/suppliers/me', details);
    expect(saved.status).toBe(200);
    expect(saved.data.country).toBe('CN');
    const supplierId = saved.data.id as number;
    expect((await api('maker', 'POST', '/suppliers/me/submit')).code).toBe('APPLICATION_INCOMPLETE');
    expect((await api('other', 'PUT', '/suppliers/me', { ...details, businessName: 'Copycat' })).code).toBe('BUSINESS_ALREADY_REGISTERED');

    // Documents are private to their owner and marketplace staff.
    const pdf = Buffer.from('%PDF-1.4 test');
    const upload = (docType: string) => api('maker', 'POST', `/suppliers/me/documents?docType=${docType}&fileName=a.pdf`, pdf, { 'content-type': 'application/pdf' });
    const certificate = await upload('REGISTRATION_CERTIFICATE');
    const photo = await upload('FACTORY_PHOTO');
    expect([certificate.status, photo.status]).toEqual([200, 200]);
    expect((await api('other', 'PUT', '/suppliers/me', { ...details, registrationNumber: `OTHER-${tag}`, supplierType: 'DROPSHIPPING', shippingCapabilities: 'Parcel' })).status).toBe(200);
    expect((await api('other', 'GET', `/suppliers/me/documents/${certificate.data.id}/download`)).status).toBe(404);
    expect((await api('maker', 'GET', `/suppliers/me/documents/${certificate.data.id}/download`)).text).toContain('%PDF');
    expect((await api('maker', 'GET', '/admin/suppliers')).status).toBe(403);
    expect((await api('maker', 'POST', '/suppliers/me/submit')).status).toBe(200);

    const stillSelling = await order(earlier.data.id, 1);
    expect(stillSelling.status, stillSelling.text).toBeLessThan(300);

    // A supplier's product cannot go on sale by itself.
    const created = await api('maker', 'POST', '/products', { name: `Charger ${tag}`, description: 'USB-C charger made for the supplier test.', price: 10_000, stock: 20, categoryId, images: ['https://cdn.example.test/charger.jpg'] });
    expect(created.status, created.text).toBe(201);
    const productId = created.data.id as number;
    expect(await statusOf(productId)).toBe('PENDING_REVIEW');
    expect((await api('other', 'PUT', `/suppliers/me/listings/${productId}`, terms)).status).toBe(403);
    expect((await api('maker', 'PUT', `/suppliers/me/listings/${productId}`, terms)).status).toBe(200);
    await prisma.product.update({ where: { id: productId }, data: { wholesale_price: 8_000 } });
    expect((await api('maker', 'PUT', `/suppliers/me/listings/${productId}`, terms)).code).toBe('WHOLESALE_NEEDS_MOQ');
    await prisma.product.update({ where: { id: productId }, data: { min_order_qty: 5 } });
    expect((await api('admin', 'POST', `/admin/suppliers/listings/${productId}/review`, { approve: true })).code).toBe('SUPPLIER_NOT_VERIFIED');

    // Verification needs a reviewed application.
    const decide = (status: string, reason?: string) => api('admin', 'POST', `/admin/suppliers/${supplierId}/status`, { status, ...(reason ? { reason } : {}) });
    expect((await decide('VERIFIED')).code).toBe('INVALID_TRANSITION');
    expect((await decide('UNDER_REVIEW')).status).toBe(200);
    expect((await api('maker', 'PUT', '/suppliers/me', { ...details, businessName: 'Someone else' })).code).toBe('IDENTITY_LOCKED');
    expect((await decide('VERIFIED')).code).toBe('DOCUMENTS_NOT_APPROVED');
    for (const doc of [certificate, photo]) expect((await api('admin', 'POST', `/admin/suppliers/documents/${doc.data.id}/review`, { status: 'APPROVED' })).status).toBe(200);
    expect((await decide('VERIFIED')).status).toBe(200);
    expect((await api('admin', 'GET', '/admin/suppliers/listings/pending')).data.map((p: { id: number }) => p.id)).toContain(productId);
    expect((await api('admin', 'POST', `/admin/suppliers/listings/${productId}/review`, { approve: true })).status).toBe(200);
    expect(await statusOf(productId)).toBe('ACTIVE');

    // A verified supplier's scheduled publication still happens.
    const schedule = (id: number) => prisma.product.update({ where: { id }, data: { status: 'SCHEDULED', scheduled_at: new Date(Date.now() - 1_000) } });
    await schedule(productId);
    await (await import('../src/services/vendorProduct.service.js')).publishDueScheduledProducts();
    expect(await statusOf(productId)).toBe('ACTIVE');

    // Existing checkout: minimum order, wholesale price, destination and stock.
    const tooFew = await order(productId, 1);
    expect(tooFew.code, tooFew.text).toBe('MIN_ORDER_QUANTITY');
    expect((await order(productId, 5, 'US')).code).toBe('DESTINATION_NOT_SUPPORTED');
    expect((await order(productId, 25)).status).toBeGreaterThanOrEqual(400);
    const bought = await order(productId, 5);
    expect(bought.status, bought.text).toBeLessThan(300);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock).toBe(15);
    const item = await prisma.orderItem.findFirstOrThrow({ where: { product_id: productId } });
    expect(Number(item.unit_price)).toBe(8_000);

    // Restriction keeps current listings but blocks new publication.
    expect((await decide('RESTRICTED')).code).toBe('REASON_REQUIRED');
    expect((await decide('RESTRICTED', 'Certificate expiring')).status).toBe(200);
    const second = await api('maker', 'POST', '/products', { name: `Cable ${tag}`, description: 'USB-C cable made for the supplier test.', price: 2_000, stock: 5, categoryId });
    expect(await statusOf(second.data.id)).toBe('PENDING_REVIEW');
    expect((await order(productId, 5)).status).toBeLessThan(300);
    await schedule(second.data.id);
    await (await import('../src/services/vendorProduct.service.js')).publishDueScheduledProducts();
    expect(await statusOf(second.data.id)).toBe('PENDING_REVIEW');
    const typed = await api('maker', 'POST', '/product-types/DIGITAL/products', { name: `Manual ${tag}`, description: 'Digital manual for the supplier test.', price: 1_000, publish: true, assets: [{ fileUrl: 'https://cdn.example.test/manual.pdf', name: 'manual.pdf' }] });
    expect(typed.status, typed.text).toBeLessThan(300);
    expect(await prisma.product.findFirstOrThrow({ where: { name: `Manual ${tag}` } })).toMatchObject({ status: 'PENDING_REVIEW' });

    // Suspension takes listings off sale and the vendor cannot put them back.
    expect((await decide('SUSPENDED', 'Counterfeit complaint')).data.listingsSuspended).toBe(2);
    expect(await statusOf(productId)).toBe('SUSPENDED');
    await api('maker', 'POST', '/vendor-products/bulk', { productIds: [productId], action: { kind: 'activate' } });
    await api('maker', 'PUT', `/products/${productId}`, { status: 'ACTIVE' });
    expect(await statusOf(productId)).toBe('SUSPENDED');
    await prisma.product.update({ where: { id: productId }, data: { status: 'ACTIVE' } });
    expect((await order(productId, 6)).code).toBe('SUPPLIER_UNAVAILABLE');

    const detail = await api('admin', 'GET', `/admin/suppliers/${supplierId}`);
    expect(detail.data.history.map((h: { action_type: string }) => h.action_type)).toEqual(expect.arrayContaining(['supplier_registered', 'supplier_verified', 'supplier_suspended', 'supplier_listing_approved']));
  }, 180_000);
});
