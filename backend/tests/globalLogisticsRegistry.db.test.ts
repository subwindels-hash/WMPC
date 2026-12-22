import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import { globalLogisticsRoutes } from '../src/routes/globalLogistics.routes.js';
import { adminRoutes } from '../src/routes/admin.routes.js';
import { adminDeliveryRoutes } from '../src/routes/adminDelivery.routes.js';
import { logisticsNetworkRoutes } from '../src/routes/logisticsNetwork.routes.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { signAccessToken } from '../src/utils/token.js';
import { runWithTenantContext, withTenantContext, type RequestContext } from '../src/config/database.js';
import { acquireDbSuiteLock } from './dbGate.js';
import * as registry from '../src/services/delivery/global/registry.service.js';

// Exercises the real migration, FORCE RLS, advisory lock and service path.
// Opt in with WMPC_RUN_DB_TESTS=1 against a migrated disposable PostgreSQL DB.
const enabled = process.env.WMPC_RUN_DB_TESTS === '1';
const superCtx: RequestContext = { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'test', requestId: 'test' };
let superId: number;
let adminId: number;
let globalAdminId: number;
let deliveryId: number;
let releaseSuiteLock: (() => Promise<void>) | undefined;
let superActor: registry.Actor;
let adminActor: registry.Actor;
const context = (userId: number, role: string): RequestContext => ({ ...superCtx, userId, platformRole: role });
const runAs = <T>(userId: number, role: string, fn: () => Promise<T>) => runWithTenantContext(context(userId, role), fn);
const rate: registry.RateInput = { cityId: 'lagos', level: 'LOCAL', currency: 'NGN', minDistanceMeters: 0, maxDistanceMeters: 10000, amountMinor: 80000, priority: 5, effectiveFrom: new Date('2026-01-01T00:00:00Z'), effectiveTo: null };

describe.skipIf(!enabled)('global logistics registry on PostgreSQL', () => {
  beforeAll(async () => {
    // Serialize against migrationPrivilegeRegression, which REVOKEs/GRANTs
    // privileges on the global_logistics_* tables these tests query.
    releaseSuiteLock = await acquireDbSuiteLock();
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    rate.cityId = `test-${tag}`;
    await withTenantContext(superCtx, async (tx) => {
      for (const name of ['SUPER_ADMIN', 'LOGISTICS_COUNTRY_ADMIN', 'ADMIN', 'DELIVERY'] as const) await tx.role.upsert({ where: { name }, create: { name, ...(name === 'SUPER_ADMIN' ? { id: 9004 } : name === 'ADMIN' ? { id: 9003 } : {}) }, update: {} });
      const roles = await tx.role.findMany({ where: { name: { in: ['SUPER_ADMIN', 'LOGISTICS_COUNTRY_ADMIN', 'ADMIN', 'DELIVERY'] } } });
      const create = async (name: string) => tx.user.create({ data: { email: `global-${name}-${tag}@example.test`, first_name: 'Test', last_name: 'Registry', password_hash: 'test', role_id: roles.find((r) => r.name === name)!.id, email_verified: true } });
      superId = (await create('SUPER_ADMIN')).id;
      adminId = (await create('LOGISTICS_COUNTRY_ADMIN')).id;
      globalAdminId = (await create('ADMIN')).id;
      deliveryId = (await create('DELIVERY')).id;
    });
    superActor = { userId: superId, role: 'SUPER_ADMIN' };
    adminActor = { userId: adminId, role: 'LOGISTICS_COUNTRY_ADMIN' };
  }, 120000);

  afterAll(async () => {
    await releaseSuiteLock?.();
  }, 60000);

  it('enforces grants, isolates rows in RLS and registers only unverified agents', async () => {
    // Fixture-only direct insertion; public provisioning remains disabled.
    await withTenantContext(context(superId, 'SUPER_ADMIN'), (tx) => tx.globalLogisticsCountryGrant.create({ data: { user_id: adminId, country: 'NG' } }));
    await expect(runAs(superId, 'SUPER_ADMIN', () => registry.setCountryGrant(superActor, 'GB', adminId, true))).rejects.toMatchObject({ code: 'COUNTRY_ADMIN_PROVISIONING_DISABLED' });
    await runAs(superId, 'SUPER_ADMIN', () => registry.registerAgent(superActor, 'GB', { userId: deliveryId, regionIds: ['london'], supportedLevels: ['LOCAL'], vehicleType: 'bicycle', capacityGrams: 20000, maxActiveDeliveries: 3 }));
    const agent = await runAs(adminId, 'LOGISTICS_COUNTRY_ADMIN', () => registry.registerAgent(adminActor, 'NG', { userId: deliveryId, regionIds: ['lagos'], supportedLevels: ['LOCAL'], vehicleType: 'bike', capacityGrams: 20000, maxActiveDeliveries: 3 }));
    expect([agent.verified, agent.vehicle_verified, agent.payment_account_verified, agent.available]).toEqual([false, false, false, false]);
    await expect(runAs(adminId, 'LOGISTICS_COUNTRY_ADMIN', () => registry.listAgents(adminActor, 'GB', 0))).rejects.toMatchObject({ statusCode: 403 });
    await expect(runAs(adminId, 'LOGISTICS_COUNTRY_ADMIN', () => registry.listRates(adminActor, 'GB', 0))).rejects.toMatchObject({ statusCode: 403 });
    await expect(runAs(adminId, 'LOGISTICS_COUNTRY_ADMIN', () => registry.createRate(adminActor, 'GB', rate))).rejects.toMatchObject({ statusCode: 403 });
    await expect(runAs(adminId, 'LOGISTICS_COUNTRY_ADMIN', () => registry.listCountryGrants(adminActor, 'GB'))).rejects.toMatchObject({ statusCode: 403 });
    const gbRate = await runAs(superId, 'SUPER_ADMIN', () => registry.createRate(superActor, 'GB', { ...rate, cityId: `gb-${rate.cityId}`, currency: 'GBP' }));
    const snapshot = await withTenantContext(context(adminId, 'LOGISTICS_COUNTRY_ADMIN'), async (tx) => ({
      current: await tx.$queryRaw<Array<{ current_user: string }>>`SELECT current_user::text AS current_user`,
      grants: await tx.globalLogisticsCountryGrant.findMany(),
      rates: await tx.globalLogisticsAgentRate.findMany({ where: { id: gbRate.id } }),
      audits: await tx.globalLogisticsAudit.findMany({ where: { country: 'GB' } }),
    }));
    expect(snapshot.current[0].current_user).toBe('wmpc_runtime');
    expect(snapshot.grants.every(g => g.user_id === adminId && g.country === 'NG')).toBe(true);
    expect(snapshot.rates).toEqual([]);
    expect(snapshot.audits).toEqual([]);
    await expect(runAs(adminId, 'LOGISTICS_COUNTRY_ADMIN', () => registry.deactivateRate(adminActor, 'GB', gbRate.id))).rejects.toMatchObject({ statusCode: 403 });
    await expect(withTenantContext(context(superId, 'SUPER_ADMIN'), (tx) => tx.globalLogisticsAgent.create({ data: { user_id: deliveryId, country: 'US', region_ids: ['us-test'], supported_levels: ['LOCAL'], vehicle_type: 'bike', capacity_grams: 1, max_active_deliveries: 1, verified: true } }))).rejects.toThrow();

    const visible = await withTenantContext(context(adminId, 'LOGISTICS_COUNTRY_ADMIN'), (tx) => tx.globalLogisticsAgent.findMany({ where: { user_id: deliveryId } }));
    expect(visible.map((a) => a.country)).toEqual(['NG']);
    await expect(withTenantContext(context(adminId, 'LOGISTICS_COUNTRY_ADMIN'), (tx) => tx.globalLogisticsAgent.updateMany({ where: { user_id: deliveryId, country: 'GB' }, data: { available: true } }))).rejects.toThrow();
    await expect(runAs(adminId, 'LOGISTICS_COUNTRY_ADMIN', () => registry.setCountryGrant(adminActor, 'GB', adminId, true))).rejects.toMatchObject({ statusCode: 403 });
  });

  it('rejects nonexistent ISO country and currency codes', async () => {
    await expect(runAs(superId, 'SUPER_ADMIN', () => registry.listAgents(superActor, 'XX', 0))).rejects.toMatchObject({ code: 'INVALID_COUNTRY' });
    await expect(runAs(superId, 'SUPER_ADMIN', () => registry.createRate(superActor, 'NG', { ...rate, cityId: `iso-${Date.now()}`, currency: 'ZZZ' }))).rejects.toMatchObject({ code: 'INVALID_CURRENCY' });
    await expect(runAs(superId, 'SUPER_ADMIN', () => registry.createRate(superActor, 'NG', { ...rate, cityId: `iso-${Date.now()}`, currency: 'XXX' }))).rejects.toMatchObject({ code: 'INVALID_CURRENCY' });
  });

  it('enforces real HTTP authentication, country scope and legacy admin boundaries', async () => {
    const app = express();
    app.use(express.json());
    app.use(databaseContextMiddleware);
    app.use('/global', globalLogisticsRoutes);
    app.use('/delivery-admin', adminDeliveryRoutes);
    app.use('/admins', adminRoutes);
    app.use('/legacy', logisticsNetworkRoutes);
    app.use(globalErrorHandler);
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No test address');
    const base = `http://127.0.0.1:${address.port}`;
    const token = signAccessToken({ userId: adminId, roleId: 0, roleName: 'LOGISTICS_COUNTRY_ADMIN', email: 'test@example.test', tokenVersion: 0 });
    const headers = { Authorization: `Bearer ${token}` };
    try {
      expect((await fetch(`${base}/global/NG/agents`)).status).toBe(401);
      expect((await fetch(`${base}/global/NG/agents`, { headers })).status).toBe(200);
      const globalToken = signAccessToken({ userId: globalAdminId, roleId: 0, roleName: 'ADMIN', email: 'test@example.test', tokenVersion: 0 });
      expect((await fetch(`${base}/global/NG/agents`, { headers: { Authorization: `Bearer ${globalToken}` } })).status).toBe(403);
      const superAccess = signAccessToken({ userId: superId, roleId: 0, roleName: 'SUPER_ADMIN', email: 'test@example.test', tokenVersion: 0 });
      expect((await fetch(`${base}/global/GB/agents`, { headers: { Authorization: `Bearer ${superAccess}` } })).status).toBe(200);
      expect((await fetch(`${base}/global/GB/agents`, { headers })).status).toBe(403);
      expect((await fetch(`${base}/delivery-admin/dashboard`, { headers })).status).toBe(403);
      expect((await fetch(`${base}/legacy/couriers`, { headers })).status).toBe(403);
      expect((await fetch(`${base}/global/NG/grants`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: adminId, active: true }) })).status).toBe(403);
      const superToken = signAccessToken({ userId: superId, roleId: 0, roleName: 'SUPER_ADMIN', email: 'test@example.test', tokenVersion: 0 });
      const email = `logistics-provision-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
      const password = 'registry-test-password';
      const created = await fetch(`${base}/admins/accounts`, { method: 'POST', headers: { Authorization: `Bearer ${superToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, firstName: 'Registry', lastName: 'Admin', roleName: 'LOGISTICS_COUNTRY_ADMIN' }) });
      expect(created.status).toBe(503);
      expect((await created.json() as { error: { code: string } }).error.code).toBe('COUNTRY_ADMIN_PROVISIONING_DISABLED');

    } finally {
      await new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
    }
  });

  it('serializes overlapping rate creation, allows adjacent bands, and audits changes', async () => {
    const outcomes = await Promise.allSettled([1, 2].map(() => runAs(adminId, 'LOGISTICS_COUNTRY_ADMIN', () => registry.createRate(adminActor, 'NG', rate))));
    expect(outcomes.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((r) => r.status === 'rejected')).toHaveLength(1);
    const first = outcomes.find((r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof registry.createRate>>> => r.status === 'fulfilled')!.value;
    const second = await runAs(adminId, 'LOGISTICS_COUNTRY_ADMIN', () => registry.createRate(adminActor, 'NG', { ...rate, minDistanceMeters: 10000, maxDistanceMeters: 20000 }));
    await runAs(adminId, 'LOGISTICS_COUNTRY_ADMIN', () => registry.deactivateRate(adminActor, 'NG', first.id));
    await expect(withTenantContext(context(adminId, 'LOGISTICS_COUNTRY_ADMIN'), (tx) => tx.globalLogisticsAgentRate.updateMany({ where: { id: second.id }, data: { amount_minor: 1 } }))).rejects.toThrow();
    await expect(withTenantContext(context(adminId, 'LOGISTICS_COUNTRY_ADMIN'), (tx) => tx.globalLogisticsAudit.deleteMany({ where: { country: 'NG' } }))).rejects.toThrow();
    await expect(withTenantContext(context(superId, 'SUPER_ADMIN'), (tx) => tx.globalLogisticsAudit.updateMany({ where: { country: 'NG', actor_id: adminId }, data: { action: 'forged' } }))).rejects.toThrow();
    await expect(withTenantContext(context(superId, 'SUPER_ADMIN'), (tx) => tx.globalLogisticsAgentRate.updateMany({ where: { id: first.id }, data: { active: true } }))).rejects.toThrow();
    const records = await withTenantContext(context(adminId, 'LOGISTICS_COUNTRY_ADMIN'), (tx) => tx.globalLogisticsAudit.findMany({ where: { entity_id: { in: [first.id, second.id] }, action: { startsWith: 'rate.' } } }));
    expect(records.map((r) => r.action).sort()).toEqual(['rate.created', 'rate.created', 'rate.deactivated']);
  });

  it('revokes a suspended administrator and denies country access immediately', async () => {
    await withTenantContext(context(superId, 'SUPER_ADMIN'), (tx) => tx.user.update({ where: { id: adminId }, data: { account_status: 'SUSPENDED' } }));
    await runAs(superId, 'SUPER_ADMIN', () => registry.setCountryGrant(superActor, 'NG', adminId, false));
    await expect(runAs(adminId, 'LOGISTICS_COUNTRY_ADMIN', () => registry.listRates(adminActor, 'NG', 0))).rejects.toMatchObject({ statusCode: 403 });
    const rows = await withTenantContext(context(adminId, 'LOGISTICS_COUNTRY_ADMIN'), (tx) => tx.globalLogisticsAgent.findMany({ where: { user_id: deliveryId } }));
    expect(rows).toEqual([]);
  });
});
