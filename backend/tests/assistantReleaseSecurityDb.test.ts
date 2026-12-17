import http from 'node:http';
import express from 'express';
import { expect } from 'vitest';
import { beforeAllDb, afterAllDb, describeDb, itDb, tenantPrisma, uniq, TEST_TENANT_CONTEXT } from './dbGate.js';
import { withFreshTenantContext } from '../src/config/database.js';
import { tenantMiddleware } from '../src/middleware/tenant.middleware.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { analyticsRoutes } from '../src/routes/analytics.routes.js';
import { communityRoutes } from '../src/routes/community.routes.js';
import { signAccessToken } from '../src/utils/token.js';
import { dispatchOrderEntitlements } from '../src/services/checkoutEntitlement.service.js';
import { joinCommunity } from '../src/services/communityMember.service.js';

const db = tenantPrisma();
const tag = `release-security-${uniq()}`;
let server: http.Server, base: string, tenant: number, foreignTenant: number;
let vendor: number, buyer: number, stranger: number;
const users: number[] = [], products: number[] = [], orders: number[] = [];
let free: number, paid: number, invite: number, draft: number, bought: number, bundle: number, bundled: number;

async function request(path: string, userId?: number, body?: unknown, headers: Record<string, string> = {}) {
  const token = userId ? signAccessToken({ tokenVersion: 0, userId, email: 'fixture@example.test', roleId: 9001, roleName: 'CUSTOMER' }) : undefined;
  const response = await fetch(`${base}${path}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, body: await response.json() };
}
async function paidOrder(productId: number, customerId = buyer, status: 'PAID' | 'PENDING' | 'REFUNDED' = 'PAID') {
  const row = await db.order.create({ data: { tenant_id: tenant, order_number: `${tag}-${uniq()}`, customer_id: customerId, vendor_id: vendor, status, payment_method: 'WALLET', subtotal: 100, shipping_fee: 0, total_amount: 100, items: { create: { tenant_id: tenant, product_id: productId, product_name: tag, quantity: 1, unit_price: 100, total_price: 100 } } } });
  orders.push(row.id);
  return row.id;
}

describeDb('release security: actual HTTP, FORCE RLS, analytics and community entitlements', () => {
  beforeAllDb(async () => {
    tenant = (await db.tenant.create({ data: { name: tag, slug: tag } })).id;
    foreignTenant = (await db.tenant.create({ data: { name: `${tag}-foreign`, slug: `${tag}-foreign` } })).id;
    for (const [i, roleName] of ['VENDOR', 'CUSTOMER', 'CUSTOMER'].entries()) {
      const role = await db.role.findUniqueOrThrow({ where: { name: roleName } });
      users.push((await db.user.create({ data: { tenant_id: tenant, email: `${tag}-${i}@example.test`, password_hash: 'not-a-login-hash', first_name: 'Release fixture', last_name: String(i), role_id: role.id, account_status: 'ACTIVE', email_verified: true } })).id);
    }
    [vendor, buyer, stranger] = users;
    for (const [i, access] of ['FREE', 'PAID', 'INVITE', 'FREE', 'PAID'].entries()) {
      const product = await db.product.create({ data: { tenant_id: tenant, vendor_id: vendor, name: `${tag}-${i}`, slug: `${tag}-${i}`, price: 100, stock: 10, status: i === 3 ? 'DRAFT' : 'ACTIVE', product_type: 'COMMUNITY' } });
      products.push(product.id);
      await db.communityProduct.create({ data: { tenant_id: tenant, product_id: product.id, access_type: access } });
      await db.communityPost.create({ data: { tenant_id: tenant, product_id: product.id, author_id: vendor, body: `${tag}-secret-${i}` } });
    }
    [free, paid, invite, draft, bundled] = products;
    bundle = (await db.product.create({ data: { tenant_id: tenant, vendor_id: vendor, name: `${tag}-bundle`, slug: `${tag}-bundle`, price: 100, stock: 10, status: 'ACTIVE', product_type: 'BUNDLE' } })).id;
    products.push(bundle);
    await db.productBundle.create({ data: { tenant_id: tenant, vendor_id: vendor, product_id: bundle, name: tag, slug: tag, bundle_price: 100, items: { create: { tenant_id: tenant, product_id: bundled } } } });
    const app = express();
    app.use(express.json()); app.use(tenantMiddleware); app.use(databaseContextMiddleware);
    app.use('/analytics', analyticsRoutes); app.use('/community', communityRoutes); app.use(globalErrorHandler);
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterAllDb(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await db.analyticsEvent.deleteMany({ where: { OR: [{ session_id: tag }, { tenant_id: tenant }] } });
    await db.order.deleteMany({ where: { id: { in: orders } } });
    await db.communityPost.deleteMany({ where: { product_id: { in: products } } });
    await db.communityMember.deleteMany({ where: { product_id: { in: products } } });
    await db.productBundle.deleteMany({ where: { product_id: bundle } });
    await db.product.deleteMany({ where: { id: { in: products } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.tenant.deleteMany({ where: { id: { in: [tenant, foreignTenant] } } });
  });

  itDb('anonymous platform telemetry inserts without weakening guest RLS', async () => {
    const result = await request('/analytics/track', undefined, { eventType: 'VIEW', sessionId: tag, tenantId: foreignTenant, userId: buyer, vendorId: vendor });
    expect(result.status).toBe(201);
    const row = await db.analyticsEvent.findUniqueOrThrow({ where: { id: result.body.data.id } });
    expect(row.tenant_id).toBeNull(); expect(row.user_id).toBeNull(); expect(row.vendor_id).toBeNull();
    await expect(withFreshTenantContext({ ...TEST_TENANT_CONTEXT, tenantId: null, userId: null }, tx => tx.analyticsEvent.create({ data: { event_type: 'VIEW', session_id: tag } }))).rejects.toThrow();
  });
  itDb('entity attribution ignores a forged cross-tenant header and body', async () => {
    const result = await request('/analytics/track', undefined, { eventType: 'VIEW', entityType: 'product', entityId: free, sessionId: tag, vendorId: stranger, tenantId: foreignTenant }, { 'x-tenant-id': String(foreignTenant), 'x-tenant-role': 'SUPER_ADMIN' });
    expect(result.status).toBe(201);
    const row = await db.analyticsEvent.findUniqueOrThrow({ where: { id: result.body.data.id } });
    expect(row.tenant_id).toBe(tenant); expect(row.vendor_id).toBe(vendor); expect(row.user_id).toBeNull();
    expect((await request('/analytics/admin/stats')).status).toBe(401);
    expect((await request('/analytics/admin/stats', buyer)).status).toBe(403);
  });
  itDb('authenticated analytics uses the verified account, not a supplied identity', async () => {
    const result = await request('/analytics/track', buyer, { eventType: 'VIEW', sessionId: tag, userId: stranger });
    expect(result.status).toBe(201); expect(result.body.data.user_id).toBe(buyer); expect(result.body.data.tenant_id).toBe(tenant);
  });
  itDb('draft and absent analytics entities do not become public read probes', async () => {
    for (const entityId of [draft, 2147483646]) expect((await request('/analytics/track', undefined, { eventType: 'VIEW', entityType: 'product', entityId })).status).toBe(404);
  });
  itDb('only ACTIVE FREE feeds are public; rosters require membership', async () => {
    expect((await request(`/community/${free}/posts`)).status).toBe(200);
    for (const id of [paid, invite]) expect((await request(`/community/${id}/posts`)).status).toBe(401);
    expect((await request(`/community/${draft}/posts`)).status).toBe(404);
    expect((await request(`/community/${draft}/join`, buyer, {})).status).toBe(404);
    expect((await request(`/community/${free}/members`)).status).toBe(401);
    expect((await request(`/community/${free}/members`, stranger)).status).toBe(403);
  });
  itDb('nonmembers cannot join PAID/INVITE spaces or spoof an author', async () => {
    for (const id of [paid, invite]) {
      const read = await request(`/community/${id}/posts`, stranger, undefined, { 'x-tenant-role': 'OWNER' });
      expect(read.status).toBe(403); expect(JSON.stringify(read.body)).not.toContain(`${tag}-secret`);
      expect((await request(`/community/${id}/join`, stranger, { userId: buyer })).status).toBe(403);
      expect((await request(`/community/${id}/posts`, stranger, { body: 'spoof', authorId: vendor })).status).toBe(403);
    }
  });
  itDb('pending or another customer’s paid order never grants access', async () => {
    await paidOrder(paid, buyer, 'PENDING');
    await paidOrder(paid, stranger);
    expect((await request(`/community/${paid}/join`, buyer, {})).status).toBe(403);
    expect(await db.communityMember.count({ where: { product_id: paid, user_id: buyer } })).toBe(0);
  });
  itDb('verified checkout grants membership once and permits authorized reads/writes', async () => {
    bought = await paidOrder(paid);
    const dispatched = await dispatchOrderEntitlements(bought, { tenantId: tenant, customerId: buyer });
    expect(dispatched.status).toBe('DISPATCHED');
    expect((await request(`/community/${paid}/join`, buyer, {})).status).toBe(201);
    expect(await db.communityMember.count({ where: { product_id: paid, user_id: buyer } })).toBe(1);
    expect((await request(`/community/${paid}/posts`, buyer)).status).toBe(200);
    expect((await request(`/community/${paid}/members`, buyer)).status).toBe(200);
    const post = await request(`/community/${paid}/posts`, buyer, { body: 'verified author', authorId: stranger });
    expect(post.status).toBe(201); expect(post.body.data.author_id).toBe(buyer);
  });
  itDb('bans, refunds, and draft status revoke private reads', async () => {
    await db.communityMember.update({ where: { product_id_user_id: { product_id: paid, user_id: buyer } }, data: { is_banned: true } });
    expect((await request(`/community/${paid}/posts`, buyer)).status).toBe(403);
    expect((await request(`/community/${paid}/join`, buyer, {})).status).toBe(403);
    await db.communityMember.update({ where: { product_id_user_id: { product_id: paid, user_id: buyer } }, data: { is_banned: false } });
    await db.order.update({ where: { id: bought }, data: { status: 'REFUNDED' } });
    expect((await request(`/community/${paid}/posts`, buyer)).status).toBe(403);
    await db.product.update({ where: { id: paid }, data: { status: 'DRAFT' } });
    expect((await request(`/community/${paid}/posts`, buyer)).status).toBe(404);
    await db.product.update({ where: { id: paid }, data: { status: 'ACTIVE' } });
  });
  itDb('INVITE admits only an existing unbanned member or the actual owner', async () => {
    await db.communityMember.create({ data: { tenant_id: tenant, product_id: invite, user_id: buyer, role: 'MEMBER' } });
    expect((await request(`/community/${invite}/posts`, buyer)).status).toBe(200);
    expect((await request(`/community/${invite}/posts`, vendor)).status).toBe(200);
    expect((await request(`/community/${invite}/posts`, stranger)).status).toBe(403);
  });
  itDb('moderators cannot escalate roles or act while banned', async () => {
    await db.communityMember.createMany({ data: [
      { tenant_id: tenant, product_id: free, user_id: buyer, role: 'MODERATOR' },
      { tenant_id: tenant, product_id: free, user_id: stranger, role: 'MEMBER' },
    ] });
    for (const role of ['OWNER', 'ADMIN', 'MODERATOR']) expect((await request(`/community/${free}/moderate`, buyer, { targetUserId: stranger, action: 'promote', newRole: role })).status).toBe(403);
    await db.communityMember.update({ where: { product_id_user_id: { product_id: free, user_id: buyer } }, data: { is_banned: true } });
    expect((await request(`/community/${free}/moderate`, buyer, { targetUserId: stranger, action: 'ban' })).status).toBe(403);
    expect((await request(`/community/${free}/posts`, buyer, { body: 'banned author' })).status).toBe(403);
  });
  itDb('a paid bundle preserves community entitlement and is idempotent', async () => {
    const orderId = await paidOrder(bundle);
    const result = await dispatchOrderEntitlements(orderId, { tenantId: tenant, customerId: buyer });
    expect(result.status).toBe('DISPATCHED');
    expect(result.results[0].detail).toContain(`community:${bundled}`);
    await joinCommunity(bundled, buyer);
    expect(await db.communityMember.count({ where: { product_id: bundled, user_id: buyer } })).toBe(1);
    expect((await request(`/community/${bundled}/posts`, buyer)).status).toBe(200);
    await paidOrder(bundled, stranger);
    await Promise.all([joinCommunity(bundled, stranger), joinCommunity(bundled, vendor)]);
    expect((await db.communityProduct.findUniqueOrThrow({ where: { product_id: bundled } })).member_count).toBe(3);
  });
});
