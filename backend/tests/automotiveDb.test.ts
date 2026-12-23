// End-to-end vehicle sale over HTTP against real PostgreSQL (RLS on).
// Opt in: WMPC_RUN_DB_TESTS=1 DATABASE_URL=... npx vitest run tests/automotiveDb.test.ts
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { beforeAllDb, describeDb } from './dbGate.js';

// Notifications have their own suite; here we only assert who gets told.
const told = vi.hoisted(() => [] as Array<{ userId: number; title: string }>);
vi.mock('../src/services/notification.service.js', () => ({ notify: async (userId: number, n: { title: string }) => { told.push({ userId, title: n.title }); } }));

import { automotiveRoutes } from '../src/routes/automotive.routes.js';
import { automotiveAdminRoutes } from '../src/routes/automotiveAdmin.routes.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { withFreshTenantContext, type RequestContext } from '../src/config/database.js';
import { signAccessToken } from '../src/utils/token.js';
import { expireReservations } from '../src/services/automotive/orders.service.js';
import { defaultTenantId } from '../src/services/automotive/common.js';

const su: RequestContext = { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'test', requestId: 'test' };
const db = <T>(fn: Parameters<typeof withFreshTenantContext<T>>[1]) => withFreshTenantContext(su, fn);

let server: Server;
let base = '';
let tenantId: number;
type Who = { id: number; token: string };
let seller: Who, buyer: Who, rival: Who, admin: Who, superAdmin: Who;

async function user(roleName: string, balance = 0): Promise<Who> {
  return db(async (tx) => {
    const role = await tx.role.findUniqueOrThrow({ where: { name: roleName } });
    const u = await tx.user.create({ data: { email: `auto-${crypto.randomUUID()}@example.test`, first_name: 'Auto', last_name: 'Test', password_hash: 'x', role_id: role.id, tenant_id: tenantId, email_verified: true } });
    await tx.wallet.create({ data: { user_id: u.id, tenant_id: tenantId, balance } });
    return { id: u.id, token: signAccessToken({ userId: u.id, email: u.email, roleId: role.id, roleName, tokenVersion: 0 }) };
  });
}

async function call(who: Who | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { ...(who ? { authorization: `Bearer ${who.token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json()) as { data?: any; error?: { code: string } };
  return { status: res.status, data: json.data, code: json.error?.code };
}
const order = (who: Who, vehicle: number, mode: 'reserve' | 'buy', price: number, key: string = crypto.randomUUID()) =>
  call(who, 'POST', `/automotive/vehicles/${vehicle}/orders`, { mode, expectedPrice: price }, { 'idempotency-key': key });
const wallet = (who: Who) => db((tx) => tx.wallet.findUniqueOrThrow({ where: { user_id: who.id } }))
  .then((w) => ({ balance: Number(w.balance), pending: Number(w.pending_balance) }));

const PRICE = 10_000_000;
const listing = {
  make: 'Testmake', model: 'Roadster', year: 2020, price: PRICE, condition: 'FOREIGN_USED', body_type: 'SEDAN', transmission: 'AUTOMATIC',
  fuel_type: 'PETROL', mileage_km: 1000, color: 'Silver', country: 'NG', city: 'Lagos', vin: 'TESTVIN0000012345',
  description: 'Integration test vehicle listing.', images: [{ url: '/uploads/test.jpg', kind: 'EXTERIOR' }],
};

async function publishedVehicle() {
  const made = await call(seller, 'POST', '/automotive/seller/vehicles', listing);
  expect(made.status).toBe(201);
  expect((await call(seller, 'POST', `/automotive/seller/vehicles/${made.data.id}/submit`)).status).toBe(200);
  expect((await call(admin, 'POST', `/admin/automotive/vehicles/${made.data.id}/moderate`, { action: 'approve' })).status).toBe(200);
  return made.data as { id: number; slug: string };
}

describeDb('automotive marketplace end to end', () => {
  // Standard roles come from the shared fixtures, which insert them with fixed ids.
  beforeAllDb(() => {});
  beforeAll(async () => {
    // CI runs on an empty migrated database: create the rows this suite relies on.
    await db(async (tx) => {
      await tx.tenant.upsert({ where: { slug: 'wmpc' }, update: {}, create: { slug: 'wmpc', name: 'WMPC' } });
    });
    tenantId = await defaultTenantId();
    const app = express();
    app.use(express.json());
    app.use('/automotive', automotiveRoutes);
    app.use('/admin/automotive', automotiveAdminRoutes);
    app.use(globalErrorHandler);
    server = app.listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    [seller, buyer, rival, admin, superAdmin] = await Promise.all([
      user('CUSTOMER'), user('CUSTOMER', 30_000_000), user('CUSTOMER', 30_000_000), user('ADMIN'), user('SUPER_ADMIN'),
    ]);
  });
  afterAll(() => { server?.close(); });

  it('only verified sellers may list, and only staff may verify', async () => {
    expect((await call(seller, 'POST', '/automotive/seller/vehicles', listing)).code).toBe('SELLER_REQUIRED');
    const profile = await call(seller, 'PUT', '/automotive/seller', { seller_type: 'INDIVIDUAL', display_name: 'Test Seller', phone: '+2348012345678', country: 'NG', city: 'Lagos' });
    expect(profile.data.status).toBe('PENDING');
    expect((await call(seller, 'POST', '/automotive/seller/vehicles', listing)).code).toBe('SELLER_NOT_VERIFIED');
    expect((await call(seller, 'POST', `/admin/automotive/sellers/${profile.data.id}/review`, { status: 'VERIFIED' })).status).toBe(403);
    expect((await call(admin, 'POST', `/admin/automotive/sellers/${profile.data.id}/review`, { status: 'VERIFIED' })).status).toBe(200);
  });

  it('keeps unapproved listings private and enforces ownership', async () => {
    const made = await call(seller, 'POST', '/automotive/seller/vehicles', listing);
    expect((await call(null, 'GET', `/automotive/vehicles/${made.data.slug}`)).status).toBe(404);
    expect((await call(buyer, 'PUT', `/automotive/seller/vehicles/${made.data.id}`, { ...listing, price: 1 })).status).toBe(403);
    expect((await order(buyer, made.data.id, 'buy', PRICE)).status).toBe(404);
  });

  it('masks the VIN from the public', async () => {
    const v = await publishedVehicle();
    const pub = await call(null, 'GET', `/automotive/vehicles/${v.slug}`);
    expect(pub.data.vin).toBeNull();
    expect(JSON.stringify(pub.data)).not.toContain('TESTVIN0000012345');
    expect((await call(seller, 'GET', `/automotive/vehicles/${v.slug}`)).data.vin).toBe('TESTVIN0000012345');
  });

  it('lets exactly one of two concurrent buyers take a vehicle', async () => {
    const v = await publishedVehicle();
    const before = [await wallet(buyer), await wallet(rival)];
    const results = await Promise.all([order(buyer, v.id, 'reserve', PRICE), order(rival, v.id, 'reserve', PRICE)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const after = [await wallet(buyer), await wallet(rival)];
    const spent = before[0].balance + before[1].balance - after[0].balance - after[1].balance;
    expect(spent).toBe(1_000_000);
    const winner = results[0].status === 201 ? buyer : rival;
    expect((await call(winner, 'POST', `/automotive/orders/${results.find((r) => r.status === 201)!.data.id}/cancel`, {})).data.status).toBe('CANCELLED');
    expect([await wallet(buyer), await wallet(rival)]).toEqual(before);
  });

  it('runs reservation → payment → handover → confirmation → reviewed settlement', async () => {
    const v = await publishedVehicle();
    const start = await wallet(buyer);
    const sellerStart = await wallet(seller);
    expect((await order(seller, v.id, 'buy', PRICE)).code).toBe('OWN_VEHICLE');
    expect((await order(buyer, v.id, 'buy', PRICE - 1)).code).toBe('PRICE_CHANGED');

    const key = crypto.randomUUID();
    const placed = await order(buyer, v.id, 'reserve', PRICE, key);
    expect(placed.data.status).toBe('RESERVED');
    const replay = await order(buyer, v.id, 'reserve', PRICE, key);
    expect(replay.data.id).toBe(placed.data.id);
    expect((await wallet(buyer))).toEqual({ balance: start.balance - 1_000_000, pending: start.pending + 1_000_000 });
    expect((await call(seller, 'PUT', `/automotive/seller/vehicles/${v.id}`, { ...listing, price: 1 })).code).toBe('VEHICLE_LOCKED');

    const id = placed.data.id;
    const act = (who: Who, action: string) => call(who, 'POST', `/automotive/orders/${id}/${action}`, {});
    const resolve = (who: Who, decision: string) => call(who, 'POST', `/admin/automotive/orders/${id}/resolve`, { decision, note: 'checked documents' });
    expect((await act(rival, 'cancel')).status).toBe(404);
    expect((await act(buyer, 'pay-balance')).data.status).toBe('PAID');
    expect((await resolve(superAdmin, 'release')).code).toBe('INVALID_ORDER_STATE');
    expect((await act(buyer, 'handover')).status).toBe(403);
    expect((await act(seller, 'handover')).data.status).toBe('HANDOVER');
    expect((await act(seller, 'cancel')).status).toBe(409);
    expect((await act(seller, 'confirm')).status).toBe(403);
    expect((await act(buyer, 'confirm')).data.status).toBe('BUYER_CONFIRMED');
    // Nothing has reached the seller yet.
    expect((await wallet(seller)).balance).toBe(sellerStart.balance);
    expect((await resolve(admin, 'release')).status).toBe(403);

    const settled = await Promise.all([resolve(superAdmin, 'release'), resolve(superAdmin, 'release')]);
    expect(settled.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await wallet(seller)).balance).toBe(sellerStart.balance + PRICE - 250_000);
    expect(await wallet(buyer)).toEqual({ balance: start.balance - PRICE, pending: start.pending });
    expect((await call(null, 'GET', `/automotive/vehicles/${v.slug}`)).data.availability).toBe('SOLD');
    expect((await order(rival, v.id, 'buy', PRICE)).code).toBe('VEHICLE_UNAVAILABLE');
    expect((await call(buyer, 'POST', `/automotive/orders/${id}/review`, { rating: 5, comment: 'Smooth' })).status).toBe(201);
    expect((await call(buyer, 'POST', `/automotive/orders/${id}/review`, { rating: 1 })).code).toBe('ALREADY_REVIEWED');
    expect(told.some((n) => n.userId === seller.id && n.title === 'Vehicle sale completed')).toBe(true);
  });

  it('refunds a lapsed reservation once and frees the vehicle', async () => {
    const v = await publishedVehicle();
    const start = await wallet(rival);
    await order(rival, v.id, 'reserve', PRICE);
    const later = new Date(Date.now() + 49 * 3_600_000);
    expect(await expireReservations(tenantId, later)).toBeGreaterThanOrEqual(1);
    await expireReservations(tenantId, later);
    expect(await wallet(rival)).toEqual(start);
    expect((await call(null, 'GET', `/automotive/vehicles/${v.slug}`)).data.availability).toBe('AVAILABLE');
  });

  it('refuses a purchase without funds and leaves no trace', async () => {
    const v = await publishedVehicle();
    const poor = await user('CUSTOMER', 10);
    expect((await order(poor, v.id, 'buy', PRICE)).code).toBe('INSUFFICIENT_BALANCE');
    expect(await db((tx) => tx.autoOrder.count({ where: { vehicle_id: v.id } }))).toBe(0);
    expect((await call(null, 'GET', `/automotive/vehicles/${v.slug}`)).data.availability).toBe('AVAILABLE');
  });

  it('restricts money settings to super admins and keeps the audit trail append-only', async () => {
    expect((await call(admin, 'PATCH', '/admin/automotive/config', { commission_bps: 0 })).status).toBe(403);
    expect((await call(buyer, 'GET', '/admin/automotive/overview')).status).toBe(403);
    await expect(db((tx) => tx.autoEvent.updateMany({ data: { action: 'forged' } }))).rejects.toThrow();
    await expect(db((tx) => tx.autoEvent.deleteMany({}))).rejects.toThrow();
  });

  it('isolates tenants at the database', async () => {
    const other: RequestContext = { ...su, platformRole: null, tenantId: tenantId + 9999 };
    expect(await withFreshTenantContext(other, (tx) => tx.autoVehicle.count())).toBe(0);
  });
});
