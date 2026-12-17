import { beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../src/config/env.js';
import { withTenantContext, type RequestContext } from '../src/config/database.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { shipmentRoutes } from '../src/routes/shipment.routes.js';
import { logisticsNetworkRoutes } from '../src/routes/logisticsNetwork.routes.js';
import { signAccessToken } from '../src/utils/token.js';
import { assignInHouseCourier } from '../src/services/delivery/shipmentLifecycle.service.js';

const superContext: RequestContext = { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'test', requestId: 'legacy-audit' };
let superId = 0, adminId = 0, customerId = 0, vendorId = 0, strangerId = 0, driverId = 0, shipmentId = 0, orderId = 0;
let tracking = '';
const token = (id: number, role: string) => signAccessToken({ userId: id, email: 'test@example.test', roleId: 0, roleName: role, tokenVersion: 0 });

describe.skipIf(process.env.WMPC_RUN_DB_TESTS !== '1')('legacy courier HTTP security on PostgreSQL', () => {
  beforeAll(async () => {
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    tracking = `WMPC-${tag}`;
    await withTenantContext(superContext, async tx => {
      for (const name of ['SUPER_ADMIN', 'ADMIN', 'CUSTOMER', 'VENDOR', 'DELIVERY'] as const) await tx.role.upsert({ where: { name }, create: { name, ...(name === 'SUPER_ADMIN' ? { id: 9004 } : name === 'ADMIN' ? { id: 9003 } : name === 'CUSTOMER' ? { id: 9001 } : name === 'VENDOR' ? { id: 9002 } : {}) }, update: {} });
      const roles = await tx.role.findMany({ where: { name: { in: ['SUPER_ADMIN', 'ADMIN', 'CUSTOMER', 'VENDOR', 'DELIVERY'] } } });
      const make = (name: string, suffix: string) => tx.user.create({ data: { email: `legacy-${suffix}-${tag}@example.test`, first_name: 'Legacy', last_name: 'Test', password_hash: 'test', role_id: roles.find(r => r.name === name)!.id, email_verified: true } });
      superId = (await make('SUPER_ADMIN', 'super')).id; adminId = (await make('ADMIN', 'admin')).id;
      customerId = (await make('CUSTOMER', 'customer')).id; vendorId = (await make('VENDOR', 'vendor')).id;
      strangerId = (await make('VENDOR', 'stranger')).id; driverId = (await make('DELIVERY', 'driver')).id;
      const vendorRole = roles.find(r => r.name === 'VENDOR')!;
      await tx.permission.upsert({ where: { role_id_resource_action: { role_id: vendorRole.id, resource: 'orders', action: 'update' } }, create: { role_id: vendorRole.id, resource: 'orders', action: 'update' }, update: {} });
      const order = await tx.order.create({ data: { order_number: `LEGACY-${tag}`, customer_id: customerId, vendor_id: vendorId, subtotal: 1000, total_amount: 2000, shipping_fee: 1000, payment_method: 'WALLET', shipping_address: { line1: 'Private address', phone: 'secret-phone' } } });
      orderId = order.id;
      shipmentId = (await tx.shipment.create({ data: { order_id: order.id, tracking_number: tracking, status: 'OUT_FOR_DELIVERY', delivery_user_id: driverId, delivery_address: { line1: 'Private address' }, notes: 'private note', status_history: { create: { status: 'OUT_FOR_DELIVERY', changed_by: driverId, note: 'private internal history' } } } })).id;
      await tx.courierIntegration.create({ data: { name: `legacy-${tag}`, config: { apiKey: 'never-return-this-secret' }, is_active: true } });
    });
  });

  it('enforces roles, ownership and redaction and blocks legacy delivery credits', async () => {
    const app = express();
    app.use(express.json()); app.use(databaseContextMiddleware);
    app.use('/shipments', shipmentRoutes); app.use('/logistics', logisticsNetworkRoutes); app.use(globalErrorHandler);
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    const addr = server.address(); if (!addr || typeof addr === 'string') throw new Error('Missing address');
    const base = `http://127.0.0.1:${addr.port}`;
    const call = (method: string, path: string, bearer?: string, body?: unknown) => fetch(`${base}${path}`, { method, headers: { ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const customer = token(customerId, 'CUSTOMER'), stranger = token(strangerId, 'VENDOR'), driver = token(driverId, 'DELIVERY'), admin = token(adminId, 'ADMIN'), superToken = token(superId, 'SUPER_ADMIN');
    try {
      expect((await call('GET', `/shipments/${shipmentId}`)).status).toBe(401);
      expect((await call('GET', `/shipments/${shipmentId}`, stranger)).status).toBe(403);
      expect((await call('GET', `/shipments/${shipmentId}`, customer)).status).toBe(200);
      expect((await call('GET', `/shipments/${shipmentId}`, driver)).status).toBe(200);
      const tracked = await call('GET', `/shipments/track/${encodeURIComponent(tracking)}`);
      expect(tracked.status).toBe(200);
      const text = await tracked.text();
      expect(text).not.toContain('Private address'); expect(text).not.toContain('secret-phone'); expect(text).not.toContain('private note'); expect(text).not.toContain('private internal history');
      expect((await call('GET', `/shipments/order/${orderId}`, stranger)).status).toBe(403);
      expect((await call('POST', '/shipments', stranger, { orderId })).status).toBe(403);
      expect((await call('POST', `/shipments/${shipmentId}/assign`, stranger, { driverUserId: driverId })).status).toBe(503);
      expect((await call('POST', `/shipments/${shipmentId}/assign`, token(vendorId, 'VENDOR'), { driverUserId: driverId })).status).toBe(503);
      await expect(assignInHouseCourier({ shipmentId, courierUserId: driverId, actorId: vendorId, actorRole: 'VENDOR' })).rejects.toMatchObject({ code: 'ASSIGNMENT_DISABLED' });
      expect((await call('PUT', `/shipments/${shipmentId}/status`, driver, { status: 'DELIVERED' })).status).toBe(409);
      expect((await call('POST', `/shipments/${shipmentId}/proof`, stranger, { imageUrl: 'https://example.test/proof' })).status).toBe(403);
      expect((await call('GET', '/shipments/driver/jobs', customer)).status).toBe(403);
      for (const [method, path, body] of [['GET', '/logistics/couriers', undefined], ['POST', '/logistics/couriers', { name: 'unauthorized' }], ['POST', '/logistics/routes', { waypoints: [] }]] as const) expect((await call(method, path, customer, body)).status).toBe(403);
      expect((await call('POST', '/logistics/couriers', admin, { name: 'unauthorized' })).status).toBe(403);
      // Database role wins over a forged role claim, even on a valid JWT.
      expect((await call('GET', '/logistics/couriers', token(customerId, 'SUPER_ADMIN'))).status).toBe(403);
      const expired = jwt.sign({ userId: customerId, email: 'test@example.test', roleId: 0, roleName: 'CUSTOMER' }, env.JWT_ACCESS_SECRET, { algorithm: 'HS256', expiresIn: -1, issuer: 'wmpc', audience: 'wmpc-api' });
      expect((await call('GET', `/shipments/${shipmentId}`, expired)).status).toBe(401);
      await withTenantContext(superContext, tx => tx.user.update({ where: { id: customerId }, data: { account_status: 'SUSPENDED' } }));
      expect((await call('GET', `/shipments/${shipmentId}`, customer)).status).toBe(401);
      expect((await call('POST', '/logistics/couriers', superToken, { name: 'invalid', config: { apiKey: 'secret' } })).status).toBe(400);
      const catalog = await call('GET', '/logistics/couriers', admin); expect(catalog.status).toBe(200);
      expect(await catalog.text()).not.toContain('never-return-this-secret');
      const state = await withTenantContext(superContext, tx => tx.shipment.findUniqueOrThrow({ where: { id: shipmentId }, select: { status: true, delivered_at: true } }));
      expect(state).toEqual({ status: 'OUT_FOR_DELIVERY', delivered_at: null });
    } finally { await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve())); }
  });
});
