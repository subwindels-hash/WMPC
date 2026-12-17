import http from 'node:http';
import express from 'express';
import { generateSync } from 'otplib';
import { expect } from 'vitest';
import { beforeAllDb, afterAllDb, describeDb, itDb, tenantPrisma, uniq } from './dbGate.js';
import { login, loginWithTwoFactor } from '../src/services/auth.service.js';
import { generateSecret } from '../src/services/twoFactor.service.js';
import { hashPassword } from '../src/utils/hash.js';
import { tenantMiddleware } from '../src/middleware/tenant.middleware.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { shipmentRoutes } from '../src/routes/shipment.routes.js';
import type { AuthPortal } from '../src/services/authPortal.service.js';

/**
 * Delivery portal parity with Customer/Vendor/Admin/Super Admin:
 * the DELIVERY role signs in ONLY through the Delivery portal, every other
 * role is rejected there, and the driver job API is a DELIVERY-only
 * surface scoped to the driver's own assigned shipments.
 *
 * Note on the "vendor profile" analogue: WMPC has no delivery-profile
 * record — registration/onboarding never creates a Driver row and
 * shipments reference the delivery USER directly
 * (Shipment.delivery_user_id). Requiring a Driver record would lock out
 * every legitimate delivery account, so the delivery gate is the same as
 * Customer/Admin: correct DB role + ACTIVE account status.
 */
const db = tenantPrisma();
const tag = `delivery-portal-${uniq()}`;
const PASSWORD = 'DeliveryPortal@2024';
const userIds: number[] = [];
const emailsById = new Map<number, string>();
const byRole: Record<string, number> = {};
let suspendedDeliveryId: number, twoFactorDeliveryId: number, twoFactorSecret: string;
let otherDriverId: number;
let server: http.Server, base: string;
const orderIds: number[] = [], shipmentIds: number[] = [];

async function makeUser(roleName: string, overrides: Record<string, unknown> = {}) {
  await db.tenant.upsert({ where: { id: 1 }, update: {}, create: { id: 1, name: 'Default', slug: 'default' } });
  const role = await db.role.upsert({ where: { name: roleName }, update: {}, create: { name: roleName, description: roleName } });
  const user = await db.user.create({
    data: {
      tenant_id: 1,
      email: `${tag}-${roleName.toLowerCase()}-${userIds.length}@example.test`,
      password_hash: await hashPassword(PASSWORD),
      first_name: 'Delivery',
      last_name: roleName,
      role_id: role.id,
      account_status: 'ACTIVE',
      email_verified: true,
      ...overrides,
    },
  });
  userIds.push(user.id);
  emailsById.set(user.id, user.email);
  return user.id;
}

async function loginToken(roleName: string) {
  const result = await login({ email: emailsById.get(byRole[roleName]) as string, password: PASSWORD, portal: roleName as AuthPortal });
  return result.accessToken;
}

async function request(path: string, token?: string) {
  const response = await fetch(`${base}${path}`, { headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'x-tenant-id': '1' } });
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

describeDb('delivery portal separation (live auth service + driver API)', () => {
  beforeAllDb(async () => {
    for (const roleName of ['DELIVERY', 'CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN']) byRole[roleName] = await makeUser(roleName);
    if (byRole.VENDOR) {
      await db.vendorProfile.create({ data: { tenant_id: 1, user_id: byRole.VENDOR, business_name: `${tag} Store`, vendor_type: 'GENERAL', what_are_you_selling: 'Fixtures' } });
    }
    otherDriverId = await makeUser('DELIVERY');
    suspendedDeliveryId = await makeUser('DELIVERY', { account_status: 'SUSPENDED' });
    const secret = generateSecret(`${tag}-2fa@example.test`);
    twoFactorSecret = secret.secret;
    twoFactorDeliveryId = await makeUser('DELIVERY', { two_factor_enabled: true, two_factor_secret: secret.secret });

    // Two shipments: one assigned to the portal delivery user, one to another driver.
    for (const [driverId, marker] of [[byRole.DELIVERY, 'own'], [otherDriverId, 'other']] as const) {
      const order = await db.order.create({
        data: { tenant_id: 1, order_number: `${tag}-${marker}`, customer_id: byRole.CUSTOMER, vendor_id: byRole.VENDOR, status: 'PAID', payment_method: 'WALLET', subtotal: 100, shipping_fee: 10, total_amount: 110 },
      });
      orderIds.push(order.id);
      const shipment = await db.shipment.create({
        data: { tenant_id: 1, order_id: order.id, delivery_user_id: driverId, tracking_number: `${tag}-${marker}`, status: 'PENDING' },
      });
      shipmentIds.push(shipment.id);
    }

    const app = express();
    app.use(express.json()); app.use(tenantMiddleware); app.use(databaseContextMiddleware);
    app.use('/shipments', shipmentRoutes);
    app.use(globalErrorHandler);
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });

  afterAllDb(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await db.shipment.deleteMany({ where: { id: { in: shipmentIds } } });
    await db.order.deleteMany({ where: { id: { in: orderIds } } });
    await db.refreshToken.deleteMany({ where: { user_id: { in: userIds } } });
    await db.loginActivity.deleteMany({ where: { user_id: { in: userIds } } });
    await db.vendorProfile.deleteMany({ where: { user_id: { in: userIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  itDb('delivery signs in through the Delivery portal only', async () => {
    const email = emailsById.get(byRole.DELIVERY) as string;
    const result = await login({ email, password: PASSWORD, portal: 'DELIVERY' });
    expect(result.user.roleName).toBe('DELIVERY');
    expect(result.accessToken).toBeTruthy();
    for (const portal of ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'] as AuthPortal[]) {
      await expect(login({ email, password: PASSWORD, portal }), `DELIVERY via ${portal}`)
        .rejects.toMatchObject({ statusCode: 403, code: 'PORTAL_ROLE_MISMATCH' });
    }
  });

  itDb('no other role can sign in through the Delivery portal', async () => {
    for (const roleName of ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN']) {
      await expect(login({ email: emailsById.get(byRole[roleName]) as string, password: PASSWORD, portal: 'DELIVERY' }), `${roleName} via DELIVERY`)
        .rejects.toMatchObject({ statusCode: 403, code: 'PORTAL_ROLE_MISMATCH' });
    }
    // The message points the delivery account holder at Delivery Login.
    await expect(login({ email: emailsById.get(byRole.CUSTOMER) as string, password: PASSWORD, portal: 'DELIVERY' }))
      .rejects.toMatchObject({ message: expect.stringContaining('Customer Login') });
    await expect(login({ email: emailsById.get(byRole.DELIVERY) as string, password: PASSWORD, portal: 'CUSTOMER' }))
      .rejects.toMatchObject({ message: 'This account is a Delivery account. Please use Delivery Login to access your delivery dashboard.' });
  });

  itDb('delivery credential failures stay generic; suspended delivery is denied on its own portal', async () => {
    const email = emailsById.get(byRole.DELIVERY) as string;
    await expect(login({ email, password: 'WrongPassword@1', portal: 'DELIVERY' })).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
    await expect(login({ email: emailsById.get(suspendedDeliveryId) as string, password: PASSWORD, portal: 'DELIVERY' }))
      .rejects.toMatchObject({ statusCode: 403, code: 'ACCOUNT_INACTIVE' });
  });

  itDb('delivery 2FA cannot be completed through another portal', async () => {
    const email = emailsById.get(twoFactorDeliveryId) as string;
    await expect(login({ email, password: PASSWORD, portal: 'CUSTOMER' })).rejects.toMatchObject({ code: 'PORTAL_ROLE_MISMATCH' });
    const challenge = await login({ email, password: PASSWORD, portal: 'DELIVERY' }) as unknown as { twoFactorRequired: boolean };
    expect(challenge.twoFactorRequired).toBe(true);
    const code = generateSync({ secret: twoFactorSecret });
    await expect(loginWithTwoFactor({ userId: twoFactorDeliveryId, token: code, portal: 'CUSTOMER' })).rejects.toMatchObject({ statusCode: 403, code: 'PORTAL_ROLE_MISMATCH' });
    const completed = await loginWithTwoFactor({ userId: twoFactorDeliveryId, token: code, portal: 'DELIVERY' });
    expect(completed.accessToken).toBeTruthy();
  });

  itDb('driver jobs API is DELIVERY-only and shows only the caller\'s own jobs', async () => {
    const deliveryToken = await loginToken('DELIVERY');
    const mine = await request('/shipments/driver/jobs', deliveryToken);
    expect(mine.status).toBe(200);
    const tracking = (mine.body.data as Array<{ tracking_number: string }>).map((row) => row.tracking_number);
    expect(tracking).toContain(`${tag}-own`);
    expect(tracking).not.toContain(`${tag}-other`);

    for (const roleName of ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN']) {
      const res = await request('/shipments/driver/jobs', await loginToken(roleName));
      expect(res.status, `${roleName} on /driver/jobs`).toBe(403);
    }
    expect((await request('/shipments/driver/jobs')).status).toBe(401);
  });

  itDb('a delivery account whose role changed loses driver access on its existing token', async () => {
    const token = await loginToken('DELIVERY');
    expect((await request('/shipments/driver/jobs', token)).status).toBe(200);
    const customerRole = await db.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } });
    const deliveryRole = await db.role.findUniqueOrThrow({ where: { name: 'DELIVERY' } });
    await db.user.update({ where: { id: byRole.DELIVERY }, data: { role_id: customerRole.id } });
    try {
      expect((await request('/shipments/driver/jobs', token)).status).toBe(403);
    } finally {
      await db.user.update({ where: { id: byRole.DELIVERY }, data: { role_id: deliveryRole.id } });
    }
  });
});
