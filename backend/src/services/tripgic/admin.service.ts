import { createError } from '../../middleware/errorHandler.js';
import { buildSupplierContext, testSupplierConnection } from '../flights/supplier.service.js';
import { tripgicAdapter } from '../flights/providers/tripgic.js';
import { sealFlightCredentials } from '../flights/credentials.js';
import {
  assertTripGicSuperAdmin, credentialsComplete, credentialUpdateFields, environmentBundle,
  mergeCredentials, readEnvironmentCredentials, readTripGicState, setTripGicServiceEnabled,
  tripgicPlatformContext, tripgicPrisma, withTenantContext, withTenantId, CREDENTIAL_FIELDS,
} from './store.js';
import {
  TRIPGIC_SERVICES, contractBlockers, documentedPaths, isTripGicServiceKey, serviceAvailability,
  type TripGicEnvironment, type TripGicServiceKey,
} from './registry.js';

function assertEnvironment(value: unknown): asserts value is TripGicEnvironment {
  if (value !== 'sandbox' && value !== 'live') throw createError(400, 'INVALID_ENVIRONMENT', 'Environment must be sandbox or live');
}

export async function tripgicOverview(actorId: number) {
  await assertTripGicSuperAdmin(actorId);
  const { supplier, configs } = await readTripGicState();
  const environments = (['sandbox', 'live'] as const).map((environment) => {
    let credentials: Partial<Record<string, string>> = {};
    let readable = Boolean(environmentBundle(supplier.secret, environment));
    try { credentials = readEnvironmentCredentials(supplier.secret, environment); } catch { readable = false; }
    return {
      environment, configured: readable && credentialsComplete(credentials), readable,
      baseUrl: environment === supplier.environment ? supplier.base_url : null,
      fields: CREDENTIAL_FIELDS.map((name) => ({ name, configured: Boolean(credentials[name]), secret: name === 'apikey' || name === 'secretecode' })),
      rotatedAt: (environment === 'sandbox' ? supplier.secret?.sandbox_rotated_at : supplier.secret?.live_rotated_at)?.toISOString() ?? null,
    };
  });
  const configured = environments.find((e) => e.environment === supplier.environment)?.configured ?? false;
  const services = TRIPGIC_SERVICES.map((definition) => {
    const enabled = definition.key === 'FLIGHTS' ? supplier.is_enabled : configs.find((c) => c.service_key === definition.key)?.is_enabled === true;
    return {
      key: definition.key, label: definition.label, primary: definition.key === 'FLIGHTS', enabled,
      ...serviceAvailability(definition.key, enabled, configured),
      blockers: contractBlockers(definition.key), documentedPaths: documentedPaths(definition.key),
      connectionTestSupported: definition.key === 'FLIGHTS',
    };
  });
  return {
    activeEnvironment: supplier.environment, environments, services,
    connection: { status: supplier.last_health_status, checkedAt: supplier.last_health_at?.toISOString() ?? null, latencyMs: supplier.last_health_latency_ms },
    bookingCertified: false,
    policy: 'Only Super Admin may change switches or credentials. Disabled services make no supplier requests. No booking workflow is certified by a connection test.',
  };
}

export async function saveTripGicCredentials(actorId: number, environment: TripGicEnvironment, update: Record<string, unknown>) {
  await assertTripGicSuperAdmin(actorId);
  assertEnvironment(environment);
  const { supplier } = await readTripGicState();
  const merged = mergeCredentials(readEnvironmentCredentials(supplier.secret, environment), update);
  if (!credentialsComplete(merged)) throw createError(400, 'MISSING_CREDENTIALS', 'Base URL, partner ID, API key and secret code are required');
  const active = supplier.environment === environment;
  await withFreshTransaction(async (db) => {
    const fields = credentialUpdateFields(merged, environment, actorId);
    const inactiveEnvironmentFields = 'sandbox_encrypted_bundle' in fields
      ? { sandbox_encrypted_bundle: fields.sandbox_encrypted_bundle, sandbox_rotated_at: fields.sandbox_rotated_at }
      : { live_encrypted_bundle: fields.live_encrypted_bundle, live_rotated_at: fields.live_rotated_at };
    await db.flightSupplierSecret.upsert({
      where: { supplier_id: supplier.id },
      create: withTenantId({ supplier_id: supplier.id, ...fields,
        // A first save for the INACTIVE environment must never become the
        // active flight bundle. Keep the active bundle empty until selection.
        ...(!active && !supplier.secret ? { encrypted_bundle: sealFlightCredentials({}), field_names: [] } : {}),
      }),
      update: active ? fields : inactiveEnvironmentFields,
    });
    if (active) {
      await db.flightSupplier.update({ where: { id: supplier.id }, data: {
        base_url: merged.baseUrl, status: 'PENDING_CREDENTIALS', last_health_at: null, last_health_status: null,
        last_health_latency_ms: null, last_error: null, contract_verified_at: null, contract_verified_by: null,
      } });
    }
    await db.auditLog.create({ data: withTenantId({
      user_id: actorId, role: 'SUPER_ADMIN', action_type: 'TRIPGIC_CREDENTIALS_ROTATED', entity_type: 'flight_supplier', entity_id: supplier.id,
      metadata: { environment, fields: Object.keys(update).filter((k) => CREDENTIAL_FIELDS.includes(k as typeof CREDENTIAL_FIELDS[number])) },
    }) });
  });
  return tripgicOverview(actorId);
}

export async function selectTripGicEnvironment(actorId: number, environment: TripGicEnvironment, acknowledgeProduction = false) {
  await assertTripGicSuperAdmin(actorId);
  assertEnvironment(environment);
  if (environment === 'live' && acknowledgeProduction !== true) throw createError(400, 'PRODUCTION_ACK_REQUIRED', 'Explicit production acknowledgement is required');
  const { supplier } = await readTripGicState();
  const credentials = readEnvironmentCredentials(supplier.secret, environment);
  if (!credentialsComplete(credentials)) throw createError(409, 'SUPPLIER_NOT_CONFIGURED', 'Save complete credentials for this environment before selecting it');
  const fields = credentialUpdateFields(credentials, environment, actorId);
  await withFreshTransaction(async (db) => {
    await db.flightSupplierSecret.update({ where: { supplier_id: supplier.id }, data: fields });
    await db.flightSupplier.update({ where: { id: supplier.id }, data: {
      environment, base_url: credentials.baseUrl,
      status: 'PENDING_CREDENTIALS', last_health_at: null, last_health_status: null, last_health_latency_ms: null,
      last_error: null, contract_verified_at: null, contract_verified_by: null,
    } });
    await db.auditLog.create({ data: withTenantId({
      user_id: actorId, role: 'SUPER_ADMIN', action_type: 'TRIPGIC_ENVIRONMENT_SELECTED', entity_type: 'flight_supplier', entity_id: supplier.id,
      metadata: { environment },
    }) });
  });
  return tripgicOverview(actorId);
}

export async function changeTripGicService(actorId: number, key: TripGicServiceKey, enabled: boolean) {
  if (!isTripGicServiceKey(key)) throw createError(404, 'UNKNOWN_SERVICE', 'Unknown TripGic service');
  await setTripGicServiceEnabled(actorId, key, enabled);
  return tripgicOverview(actorId);
}

export async function testTripGicConnection(actorId: number, key: TripGicServiceKey, retryOf?: number) {
  await assertTripGicSuperAdmin(actorId);
  if (!isTripGicServiceKey(key)) throw createError(404, 'UNKNOWN_SERVICE', 'Unknown TripGic service');
  const { supplier } = await readTripGicState();
  const enabled = key === 'FLIGHTS' ? supplier.is_enabled : (await withFreshTransaction((db) => db.tripGicServiceConfig.findUnique({ where: { service_key: key } })))?.is_enabled === true;
  if (!enabled) throw createError(409, 'TRIPGIC_SERVICE_DISABLED', 'A disabled service cannot make API requests, including connection tests');
  if (key !== 'FLIGHTS') throw createError(503, 'TRIPGIC_CONTRACT_BLOCKED', 'No certified connection-test contract is available for this service');
  if (!credentialsComplete(readEnvironmentCredentials(supplier.secret, supplier.environment as TripGicEnvironment))) {
    throw createError(503, 'SUPPLIER_NOT_CONFIGURED', 'Complete credentials are required before a connection test');
  }
  const ctx = await buildSupplierContext('TRIPGIC');
  ctx.audit = { actorId, retryOf };
  const result = await tripgicAdapter.health(ctx);
  const checkedAt = new Date();
  await withFreshTransaction(async (db) => {
    await db.flightSupplier.update({ where: { id: supplier.id }, data: {
      last_health_at: checkedAt, last_health_status: result.ok ? 'OK' : 'FAILED', last_health_latency_ms: result.latencyMs,
      last_error: result.ok ? null : 'CONNECTION_FAILED', status: result.ok ? (supplier.environment === 'live' ? 'LIVE' : 'SANDBOX') : 'ERROR',
      // Search authentication is NOT evidence of a booking/price/refund contract.
      contract_verified_at: null, contract_verified_by: null,
    } });
    await db.auditLog.create({ data: withTenantId({
      user_id: actorId, role: 'SUPER_ADMIN', action_type: 'TRIPGIC_CONNECTION_TEST', entity_type: 'flight_supplier', entity_id: supplier.id,
      metadata: { service: key, environment: supplier.environment, ok: result.ok, retryOf: retryOf ?? null },
    }) });
  });
  return { ...result, checkedAt: checkedAt.toISOString(), bookingCertified: false };
}

export async function listTripGicLogs(actorId: number, filter: { service?: string; status?: string; limit?: number } = {}) {
  await assertTripGicSuperAdmin(actorId);
  if (filter.service && !isTripGicServiceKey(filter.service)) throw createError(400, 'INVALID_SERVICE', 'Unknown TripGic service');
  const logs = await withFreshTransaction((db) => db.tripGicApiLog.findMany({
    where: { ...(filter.service ? { service_key: filter.service } : {}), ...(filter.status ? { status: filter.status } : {}) },
    orderBy: { id: 'desc' }, take: Math.min(Math.max(filter.limit ?? 50, 1), 200),
    select: {
      id: true, service_key: true, environment: true, operation: true, endpoint: true, method: true, status: true,
      http_status: true, latency_ms: true, request_hash: true, response_hash: true, request_summary: true,
      response_summary: true, error_code: true, retryable: true, retry_count: true, retry_of: true, created_at: true, completed_at: true,
    },
  }));
  return logs.map((log) => ({ ...log, retryable: log.retryable && log.status === 'FAILED' && log.retry_count < 3 }));
}

export async function retryTripGicConnection(actorId: number, logId: number) {
  await assertTripGicSuperAdmin(actorId);
  const log = await withFreshTransaction((db) => db.tripGicApiLog.findUnique({ where: { id: logId } }));
  if (!log || log.operation !== 'CONNECTION_TEST' || log.status !== 'FAILED' || !log.retryable || log.retry_count >= 3) {
    throw createError(409, 'RETRY_NOT_ALLOWED', 'Only failed connection checks may be retried, at most three times. Booking and payment POSTs are never replayed.');
  }
  const claimed = await withFreshTransaction((db) => db.tripGicApiLog.updateMany({
    where: { id: logId, status: 'FAILED', retry_count: log.retry_count }, data: { retry_count: { increment: 1 } },
  }));
  if (claimed.count !== 1) throw createError(409, 'RETRY_IN_PROGRESS', 'This connection check was already retried');
  return testTripGicConnection(actorId, log.service_key as TripGicServiceKey, logId);
}

/** Reuses the existing flight order/payment/ledger tables; no parallel booking system. */
export async function tripgicMonitoring(actorId: number) {
  await assertTripGicSuperAdmin(actorId);
  return withFreshTransaction(async (db) => {
    const supplier = await db.flightSupplier.findUniqueOrThrow({ where: { code: 'TRIPGIC' } });
    const where = { supplier_id: supplier.id };
    const [bookings, payments, transactions, refunds, bookingCount, failedRequests] = await Promise.all([
      db.flightBookingOrder.findMany({ where, orderBy: { id: 'desc' }, take: 50, select: {
        booking_ref: true, status: true, payment_status: true, charge_amount: true, charge_currency: true,
        supplier_order_id: true, supplier_status: true, failure_code: true, created_at: true, confirmed_at: true,
      } }),
      db.flightPayment.findMany({ where: { booking: where }, orderBy: { id: 'desc' }, take: 50, select: {
        reference: true, method: true, amount: true, currency: true, status: true, verified_at: true, created_at: true,
      } }),
      db.flightSupplierTransaction.findMany({ where, orderBy: { id: 'desc' }, take: 50, select: {
        id: true, operation: true, status: true, amount: true, currency: true, error_code: true, reconciliation_status: true, created_at: true,
      } }),
      db.flightRefundRequest.findMany({ where: { booking: where }, orderBy: { id: 'desc' }, take: 50, select: {
        id: true, type: true, status: true, approved_amount: true, currency: true, requested_at: true,
      } }),
      db.flightBookingOrder.count({ where }),
      db.tripGicApiLog.count({ where: { status: 'FAILED' } }),
    ]);
    return { bookings, payments, transactions, refunds, bookingCount, failedRequests, optionalServiceBookings: 0 };
  });
}

async function withFreshTransaction<T>(fn: (db: Parameters<Parameters<typeof withTenantContext>[1]>[0]) => Promise<T>): Promise<T> {
  const { withFreshTenantContext } = await import('../../config/database.js');
  return withFreshTenantContext(tripgicPlatformContext(), fn);
}
