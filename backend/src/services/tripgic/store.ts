import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withFreshTenantContext, withTenantContext, withTenantId, type RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { openFlightCredentials, sealFlightCredentials, credentialDescriptors } from '../flights/credentials.js';
import { OPTIONAL_TRIPGIC_SERVICES, TRIPGIC_SERVICES, type TripGicEnvironment, type TripGicServiceKey, isTripGicServiceKey } from './registry.js';

const prisma = new PrismaClient(prismaClientOptions());
export function tripgicPlatformContext(): RequestContext {
  return { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'tripgic.platform', requestId: undefined };
}
export const CREDENTIAL_FIELDS = ['baseUrl', 'partnerId', 'apikey', 'secretecode'] as const;
export type CredentialField = typeof CREDENTIAL_FIELDS[number];
export type TripGicCredentials = Record<CredentialField, string>;

/** The only role check used by mutation/test services, in addition to route RBAC. */
export async function assertTripGicSuperAdmin(actorId: number): Promise<void> {
  if (!Number.isInteger(actorId) || actorId <= 0) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  const actor = await withFreshTenantContext(tripgicPlatformContext(), (db) => db.user.findUnique({
    where: { id: actorId }, select: { account_status: true, role: { select: { name: true } } },
  }));
  if (!actor || actor.account_status !== 'ACTIVE' || actor.role.name !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'Only an active Super Admin may manage TripGic');
  }
}

export function validateBaseUrl(value: string): string {
  let url: URL;
  try { url = new URL(value); } catch { throw createError(400, 'INVALID_BASE_URL', 'A valid supplier-issued HTTPS base URL is required'); }
  // Credentials must never be sent to an arbitrary admin-entered host. A new
  // supplier domain requires code review, not a request-time allowlist bypass.
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash
    || (url.port && url.port !== '443') || !(url.hostname === 'tripgic.com' || url.hostname.endsWith('.tripgic.com'))) {
    throw createError(400, 'INVALID_BASE_URL', 'Use the HTTPS TripGic base URL issued for your account, without credentials, query or fragment');
  }
  return url.toString().replace(/\/+$/, '');
}

export function mergeCredentials(existing: Partial<TripGicCredentials>, update: Record<string, unknown>): TripGicCredentials {
  const merged: Record<string, string> = Object.fromEntries(Object.entries(existing).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  for (const [key, value] of Object.entries(update)) {
    if (!CREDENTIAL_FIELDS.includes(key as CredentialField)) throw createError(400, 'UNKNOWN_CREDENTIAL', 'Unknown TripGic credential field');
    if (value === undefined) continue;
    if (value === null) { delete merged[key]; continue; }
    if (typeof value !== 'string' || value.length > 4096 || /[\r\n\0]/.test(value)) throw createError(400, 'INVALID_CREDENTIAL', 'Credential fields must be single-line strings');
    const text = value.trim();
    if (!text) continue;
    merged[key] = key === 'baseUrl' ? validateBaseUrl(text) : text;
  }
  return merged as TripGicCredentials;
}
export function credentialsComplete(value: Partial<TripGicCredentials>): value is TripGicCredentials {
  return CREDENTIAL_FIELDS.every((key) => typeof value[key] === 'string' && value[key]!.trim().length > 0);
}

/** Additive defaults: never re-enable a service an administrator switched off. */
export async function ensureTripGicDefaults(): Promise<void> {
  await withFreshTenantContext(tripgicPlatformContext(), async (db) => {
    await db.tripGicServiceConfig.createMany({
      data: OPTIONAL_TRIPGIC_SERVICES.map((service) => ({ tenant_id: null, service_key: service.key, is_enabled: false })),
      skipDuplicates: true,
    });
    const supplier = await db.flightSupplier.findUnique({ where: { code: 'TRIPGIC' }, include: { secret: true } });
    if (!supplier) {
      await db.flightSupplier.create({ data: withTenantId({
        code: 'TRIPGIC', name: 'TripGic', kind: 'AGGREGATOR', status: 'PENDING_CREDENTIALS',
        environment: 'sandbox', priority: 1, timeout_ms: 60000, is_enabled: true,
        capabilities: { domestic: true, international: true, oneWay: true, return: false, multiCity: false, ticketing: false, cancellation: false, refund: false, reschedule: false, ancillaries: false, airlineList: false, bookingContractVerified: false },
        supported_currencies: [], notes: 'Primary TripGic service. Missing credentials and uncertified booking contracts fail closed.',
      }) });
    }
  });
}

export async function readTripGicState() {
  await ensureTripGicDefaults();
  return withFreshTenantContext(tripgicPlatformContext(), async (db) => {
    const supplier = await db.flightSupplier.findUniqueOrThrow({ where: { code: 'TRIPGIC' }, include: { secret: true } });
    const configs = await db.tripGicServiceConfig.findMany();
    return { supplier, configs };
  });
}

export function environmentBundle(secret: { encrypted_bundle: string; sandbox_encrypted_bundle: string | null; live_encrypted_bundle: string | null } | null, environment: TripGicEnvironment): string | null {
  return environment === 'sandbox' ? secret?.sandbox_encrypted_bundle ?? null : secret?.live_encrypted_bundle ?? null;
}
export function readEnvironmentCredentials(secret: Parameters<typeof environmentBundle>[0], environment: TripGicEnvironment): Partial<TripGicCredentials> {
  const bundle = environmentBundle(secret, environment);
  return bundle ? openFlightCredentials(bundle) as Partial<TripGicCredentials> : {};
}
export function credentialUpdateFields(bundle: Record<string, string>, environment: TripGicEnvironment, actorId: number) {
  const encrypted = sealFlightCredentials(bundle);
  return {
    ...(environment === 'sandbox' ? { sandbox_encrypted_bundle: encrypted, sandbox_rotated_at: new Date() } : { live_encrypted_bundle: encrypted, live_rotated_at: new Date() }),
    encrypted_bundle: encrypted,
    field_names: credentialDescriptors(bundle, new Date().toISOString()) as unknown as Prisma.InputJsonValue,
    key_version: 'v1', rotated_at: new Date(), rotated_by: actorId,
  };
}

export async function isTripGicServiceEnabled(key: TripGicServiceKey): Promise<boolean> {
  if (!isTripGicServiceKey(key)) return false;
  await ensureTripGicDefaults();
  return withFreshTenantContext(tripgicPlatformContext(), async (db) => {
    if (key === 'FLIGHTS') {
      const row = await db.flightSupplier.findUnique({ where: { code: 'TRIPGIC' }, select: { is_enabled: true } });
      return row?.is_enabled === true;
    }
    const row = await db.tripGicServiceConfig.findUnique({ where: { service_key: key }, select: { is_enabled: true } });
    return row?.is_enabled === true;
  });
}

export async function setTripGicServiceEnabled(actorId: number, key: TripGicServiceKey, enabled: boolean): Promise<void> {
  await assertTripGicSuperAdmin(actorId);
  if (!isTripGicServiceKey(key) || typeof enabled !== 'boolean') throw createError(400, 'INVALID_SERVICE_SWITCH', 'A known service and boolean enabled value are required');
  await withFreshTenantContext(tripgicPlatformContext(), async (db) => {
    if (key === 'FLIGHTS') {
      const supplier = await db.flightSupplier.findUniqueOrThrow({ where: { code: 'TRIPGIC' } });
      await db.flightSupplier.update({ where: { id: supplier.id }, data: { is_enabled: enabled, status: enabled ? supplier.status : 'DISABLED' } });
    } else {
      await db.tripGicServiceConfig.update({ where: { service_key: key }, data: { is_enabled: enabled, updated_by: actorId } });
    }
    // Configuration audit is transactional, unlike best-effort operational audits.
    await db.auditLog.create({ data: withTenantId({
      user_id: actorId, role: 'SUPER_ADMIN', action_type: enabled ? 'TRIPGIC_SERVICE_ENABLED' : 'TRIPGIC_SERVICE_DISABLED',
      entity_type: 'tripgic_service', metadata: { service: key },
    }) });
  });
}

export { prisma as tripgicPrisma, withTenantContext, withTenantId };
