import { afterAll, beforeAll, expect } from 'vitest';
import { describeDb, itDb, tenantPrisma, ensureParentFixtures, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  assertTripGicSuperAdmin, ensureTripGicDefaults, readTripGicState, setTripGicServiceEnabled,
  isTripGicServiceEnabled, readEnvironmentCredentials, credentialsComplete,
} from '../src/services/tripgic/store.js';
import {
  saveTripGicCredentials, selectTripGicEnvironment, testTripGicConnection, retryTripGicConnection,
  listTripGicLogs, tripgicOverview,
} from '../src/services/tripgic/admin.service.js';
import { OPTIONAL_TRIPGIC_SERVICES, TRIPGIC_SERVICES } from '../src/services/tripgic/registry.js';
import { fulfilBooking } from '../src/services/flights/booking.service.js';

const prisma = tenantPrisma();
const SUPER_ID = 910001;
const ADMIN_ID = 910002;
/** audit_logs is append-only; rows from earlier runs persist (by design). */
let auditBaseline = 0;
const sandbox = { baseUrl: 'https://sandbox.api.tripgic.com/v1', partnerId: 'sandbox-partner', apikey: 'sandbox-key', secretecode: 'sandbox-secret' };
const live = { baseUrl: 'https://api.tripgic.com/v1', partnerId: 'live-partner', apikey: 'live-key', secretecode: 'live-secret' };

function errOf(error: unknown) { return (error ?? {}) as { code?: string; statusCode?: number }; }

describeDb('TripGic control plane — real PostgreSQL/RLS', () => {
  beforeAll(async () => {
    await ensureParentFixtures();
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const q = (tx as unknown as { $executeRawUnsafe: (sql: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, updated_at)
               VALUES (${SUPER_ID}, NULL, 'tripgic-super@example.com', 'x', 'Trip', 'Super', (SELECT id FROM roles WHERE name='SUPER_ADMIN'), 'ACTIVE', NOW()),
                      (${ADMIN_ID}, 1, 'tripgic-admin@example.com', 'x', 'Trip', 'Admin', (SELECT id FROM roles WHERE name='ADMIN'), 'ACTIVE', NOW())
               ON CONFLICT (id) DO NOTHING`);
      await q(`DELETE FROM tripgic_api_logs`);
      await q(`DELETE FROM flight_supplier_secrets WHERE supplier_id IN (SELECT id FROM flight_suppliers WHERE code='TRIPGIC')`);
      await q(`UPDATE flight_suppliers SET is_enabled=true, status='PENDING_CREDENTIALS', environment='sandbox', base_url=NULL, last_health_status=NULL WHERE code='TRIPGIC'`);
      await q(`UPDATE tripgic_service_configs SET is_enabled=false`);
    });
    // audit_logs is append-only (database-level immutability) — fixture audit
    // rows from earlier runs persist, so the suite records a baseline and the
    // toggle test asserts the per-run delta (still an exact count).
    auditBaseline = await prisma.auditLog.count({
      where: { action_type: { in: ['TRIPGIC_SERVICE_ENABLED', 'TRIPGIC_SERVICE_DISABLED'] } },
    });
    await ensureTripGicDefaults();
  });

  afterAll(async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const q = (tx as unknown as { $executeRawUnsafe: (sql: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
      await q(`DELETE FROM tripgic_api_logs`);
      await q(`DELETE FROM flight_supplier_secrets WHERE supplier_id IN (SELECT id FROM flight_suppliers WHERE code='TRIPGIC')`);
      await q(`UPDATE tripgic_service_configs SET is_enabled=false`);
      await q(`UPDATE flight_suppliers SET is_enabled=true, status='PENDING_CREDENTIALS', environment='sandbox', base_url=NULL WHERE code='TRIPGIC'`);
    });
  });

  itDb('seeds 12 services with flight primary and all 11 optional services disabled', async () => {
    const state = await readTripGicState();
    expect(state.configs).toHaveLength(11);
    expect(state.supplier.is_enabled).toBe(true);
    for (const service of OPTIONAL_TRIPGIC_SERVICES) {
      expect(await isTripGicServiceEnabled(service.key)).toBe(false);
    }
    const overview = await tripgicOverview(SUPER_ID);
    expect(overview.services).toHaveLength(TRIPGIC_SERVICES.length);
    expect(overview.bookingCertified).toBe(false);
    expect(JSON.stringify(overview)).not.toContain('sandbox-key');
  });

  itDb('rejects non-Super-Admin mutation and test actors even if a route were misconfigured', async () => {
    await expect(assertTripGicSuperAdmin(ADMIN_ID)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(setTripGicServiceEnabled(ADMIN_ID, 'HOTELS', true)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(testTripGicConnection(ADMIN_ID, 'FLIGHTS')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await isTripGicServiceEnabled('HOTELS')).toBe(false);
  });

  itDb('toggles each optional service independently and writes a transactional audit row', async () => {
    for (const service of OPTIONAL_TRIPGIC_SERVICES) {
      await setTripGicServiceEnabled(SUPER_ID, service.key, true);
      expect(await isTripGicServiceEnabled(service.key)).toBe(true);
      for (const other of OPTIONAL_TRIPGIC_SERVICES.filter((s) => s.key !== service.key)) {
        expect(await isTripGicServiceEnabled(other.key)).toBe(false);
      }
      await setTripGicServiceEnabled(SUPER_ID, service.key, false);
      expect(await isTripGicServiceEnabled(service.key)).toBe(false);
    }
    const audits = await prisma.auditLog.findMany({ where: { action_type: { in: ['TRIPGIC_SERVICE_ENABLED', 'TRIPGIC_SERVICE_DISABLED'] } } });
    // Exact per-run count: every toggle writes exactly one row, regardless of
    // immutable audit rows left by earlier runs.
    expect(audits).toHaveLength(auditBaseline + OPTIONAL_TRIPGIC_SERVICES.length * 2);
  });

  itDb('stores environment credentials separately; inactive-first save never activates them', async () => {
    await saveTripGicCredentials(SUPER_ID, 'live', live);
    let state = await readTripGicState();
    expect(state.supplier.environment).toBe('sandbox');
    expect(state.supplier.secret?.encrypted_bundle).toBeTruthy();
    expect(credentialsComplete(readEnvironmentCredentials(state.supplier.secret, 'sandbox'))).toBe(false);
    expect(readEnvironmentCredentials(state.supplier.secret, 'live').apikey).toBe('live-key');
    await expect(selectTripGicEnvironment(SUPER_ID, 'live', false)).rejects.toMatchObject({ code: 'PRODUCTION_ACK_REQUIRED' });
    await selectTripGicEnvironment(SUPER_ID, 'live', true);
    state = await readTripGicState();
    expect(state.supplier.environment).toBe('live');
    expect(readEnvironmentCredentials(state.supplier.secret, 'live').apikey).toBe('live-key');
    await saveTripGicCredentials(SUPER_ID, 'sandbox', sandbox);
    await selectTripGicEnvironment(SUPER_ID, 'sandbox');
    state = await readTripGicState();
    expect(readEnvironmentCredentials(state.supplier.secret, 'sandbox').apikey).toBe('sandbox-key');
    expect(readEnvironmentCredentials(state.supplier.secret, 'live').apikey).toBe('live-key');
    const overview = await tripgicOverview(SUPER_ID);
    expect(JSON.stringify(overview)).not.toContain('sandbox-secret');
    expect(JSON.stringify(overview)).not.toContain('live-secret');
  });

  itDb('disabled and optional services cannot create connection-test logs or supplier requests', async () => {
    await setTripGicServiceEnabled(SUPER_ID, 'FLIGHTS', false);
    await expect(testTripGicConnection(SUPER_ID, 'FLIGHTS')).rejects.toMatchObject({ code: 'TRIPGIC_SERVICE_DISABLED' });
    await setTripGicServiceEnabled(SUPER_ID, 'FLIGHTS', true);
    await setTripGicServiceEnabled(SUPER_ID, 'HOTELS', true);
    await expect(testTripGicConnection(SUPER_ID, 'HOTELS')).rejects.toMatchObject({ code: 'TRIPGIC_CONTRACT_BLOCKED' });
    expect(await prisma.tripGicApiLog.count()).toBe(0);
  });

  itDb('bounds connection retries to three atomic claims and never replays booking operations', async () => {
    // No supplier network in this suite: remove credentials so each retry fails
    // at the configuration gate after consuming its bounded claim.
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const q = (tx as unknown as { $executeRawUnsafe: (sql: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
      await q(`DELETE FROM flight_supplier_secrets WHERE supplier_id IN (SELECT id FROM flight_suppliers WHERE code='TRIPGIC')`);
    });
    const log = await prisma.tripGicApiLog.create({ data: {
      service_key: 'FLIGHTS', environment: 'sandbox', operation: 'CONNECTION_TEST', endpoint: '/flight/search',
      status: 'FAILED', retryable: true, retry_count: 0,
    } });
    // Missing credentials fail before any network call, but each retry still
    // consumes one bounded claim and leaves an auditable failure.
    for (let i = 0; i < 3; i += 1) {
      await expect(retryTripGicConnection(SUPER_ID, log.id)).rejects.toMatchObject({ code: 'SUPPLIER_NOT_CONFIGURED' });
    }
    await expect(retryTripGicConnection(SUPER_ID, log.id)).rejects.toMatchObject({ code: 'RETRY_NOT_ALLOWED' });
    const booking = await prisma.tripGicApiLog.create({ data: {
      service_key: 'FLIGHTS', environment: 'sandbox', operation: 'FLIGHT_BOOK', endpoint: '/flight/create-booking',
      status: 'FAILED', retryable: true,
    } });
    await expect(retryTripGicConnection(SUPER_ID, booking.id)).rejects.toMatchObject({ code: 'RETRY_NOT_ALLOWED' });
    const visible = await listTripGicLogs(SUPER_ID);
    expect(visible.find((row) => row.id === log.id)?.retryable).toBe(false);
  });

  itDb('blocks historical paid TripGic fulfilment before claim and keeps payment held', async () => {
    const state = await readTripGicState();
    const booking = await prisma.flightBookingOrder.create({ data: {
      booking_ref: 'TG-TEST-PAID-001', idempotency_key: 'TG-TEST-PAID-001', user_id: SUPER_ID,
      supplier_id: state.supplier.id, status: 'PAID', payment_status: 'PAID', trip_type: 'ONE_WAY', cabin: 'ECONOMY',
      currency: 'NGN', supplier_currency: 'NGN', supplier_total: '1000.00', total_amount: '1000.00',
      charge_currency: 'NGN', charge_amount: '1000.00', expires_at: new Date(Date.now() + 3600_000),
    } });
    await expect(fulfilBooking(booking.booking_ref)).rejects.toMatchObject({ code: 'TRIPGIC_CONTRACT_BLOCKED' });
    const after = await prisma.flightBookingOrder.findUniqueOrThrow({ where: { id: booking.id } });
    expect(after.status).toBe('PAID');
    expect(after.payment_status).toBe('PAID');
    expect(after.supplier_order_id).toBeNull();
    await prisma.flightBookingOrder.delete({ where: { id: booking.id } });
  });

  itDb('enforces FORCE RLS on the new control/log tables for tenant sessions', async () => {
    const forced = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const q = (tx as unknown as { $queryRawUnsafe: (sql: string) => Promise<Array<{ relname: string; relforcerowsecurity: boolean }>> }).$queryRawUnsafe.bind(tx);
      return q(`SELECT relname::text AS relname, relforcerowsecurity FROM pg_class WHERE relname IN ('tripgic_service_configs','tripgic_api_logs')`);
    });
    expect(forced).toHaveLength(2);
    expect(forced.every((row) => row.relforcerowsecurity)).toBe(true);
    await withTenantContext({ tenantId: 1, userId: ADMIN_ID, platformRole: 'ADMIN', tenantRole: 'ADMIN', serviceIdentity: 'tripgic.rls-test' }, async (tx) => {
      expect(await tx.tripGicServiceConfig.count()).toBe(0);
      expect(await tx.tripGicApiLog.count()).toBe(0);
    });
  });
});
