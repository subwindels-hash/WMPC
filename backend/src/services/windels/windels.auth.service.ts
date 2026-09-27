/**
 * WMPC WINDELS Integration Gateway — machine-to-machine authentication.
 *
 * WINDELS uses a first-party service identity. Registration stores:
 *   - non-secret service profile + capabilities → PlatformSetting
 *   - long-lived client_secret → SecretEntry (AES-256 encrypted, existing
 *     secrets-management architecture — never in source or logs)
 *
 * Auth flow:
 *   WINDELS ──(client_id + client_secret)──> POST /auth/token ──> short-lived
 *   service access token (JWT) with a scoped `scope` claim ──> authenticated
 *   requests on the integration gateway.
 *
 * Protected capabilities (ledger:write, wallet:write, settlement:write,
 * payment_verification:override, admin:*) are NEVER grantable here.
 */
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import { env } from '../../config/env.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import {
  WINDELS_DEFAULT_CAPABILITIES,
  WINDELS_PLATFORM_SETTING_KEY,
  WINDELS_CLIENT_SECRET_KEY,
  WINDELS_PROTECTED_CAPABILITIES,
  WINDELS_SERVICE_NAME,
  WINDELS_SERVICE_STATUS,
  WINDELS_SERVICE_TYPE,
  type WindelsCapability,
} from './windels.constants.js';

const prisma = new PrismaClient(prismaClientOptions());

export interface WindelsServiceProfile {
  serviceName: string;
  serviceType: string;
  status: string;
  clientId: string;
  capabilities: WindelsCapability[];
  registeredAt?: string;
  updatedAt?: string;
}

export interface ServiceTokenPayload {
  sub: string;
  clientId: string;
  scope: WindelsCapability[];
  type: 'service';
  iat?: number;
  exp?: number;
}

export interface ServiceIdentity {
  serviceName: string;
  clientId: string;
  scope: WindelsCapability[];
}

function masterKey(): string {
  return process.env.SECRETS_MASTER_KEY ?? env.JWT_ACCESS_SECRET;
}

function randomId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

async function getProfile(): Promise<WindelsServiceProfile | null> {
  const row = await prisma.platformSetting.findUnique({ where: { key: WINDELS_PLATFORM_SETTING_KEY } });
  if (!row) return null;
  return (row.value as unknown as WindelsServiceProfile) ?? null;
}

async function saveProfile(profile: WindelsServiceProfile): Promise<void> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('windels.windels.auth.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.platformSetting.upsert({
    where: { key: WINDELS_PLATFORM_SETTING_KEY },
    create: { key: WINDELS_PLATFORM_SETTING_KEY, value: profile as never, category: 'integrations' },
    update: { value: profile as never, category: 'integrations' },
  });
  });}

/** True if the WINDELS service is registered and active. */
export async function isWindelsRegistered(): Promise<boolean> {
  const p = await getProfile();
  return !!p && p.status === WINDELS_SERVICE_STATUS;
}

/**
 * Register (or re-register) the WINDELS service identity. Regenerating issues a
 * new client_secret (stored encrypted). Capabilities are clamped to the safe set.
 */
export async function registerWindelsService(input: {
  capabilities?: WindelsCapability[];
  actorId?: number;
}): Promise<{ clientId: string; capabilities: WindelsCapability[]; serviceName: string }> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('windels.windels.auth.service'), async (dbtx) => {
  const prisma = dbtx;

  const requested = input.capabilities ?? [...WINDELS_DEFAULT_CAPABILITIES];
  // Clamp: never grant protected capabilities through this integration.
  const safe = requested.filter((c) => (WINDELS_DEFAULT_CAPABILITIES as readonly string[]).includes(c));

  const clientId = randomId('windels');
  const { generateApiKey } = await import('../secretsKeyManagement.service.js');
  const generated = generateApiKey('windels');
  const clientSecret = generated.secret;
  const { storeSecret } = await import('../secretsKeyManagement.service.js');
  await storeSecret(WINDELS_CLIENT_SECRET_KEY, clientSecret, masterKey(), {
    category: 'api',
    description: 'WINDELS AI OS machine credential (client_secret)',
    rotationDays: 90,
  });

  const now = new Date().toISOString();
  const profile: WindelsServiceProfile = {
    serviceName: WINDELS_SERVICE_NAME,
    serviceType: WINDELS_SERVICE_TYPE,
    status: WINDELS_SERVICE_STATUS,
    clientId,
    capabilities: safe,
    registeredAt: now,
    updatedAt: now,
  };
  await saveProfile(profile);

  // Audit the registration.
  await prisma.auditLog.create({
    data: withTenantId({
      user_id: input.actorId ?? undefined,
      role: input.actorId ? 'ADMIN' : 'SUPER_ADMIN',
      action_type: 'WINDELS_SERVICE_REGISTER',
      entity_type: 'integration_windels',
      metadata: { serviceName: WINDELS_SERVICE_NAME, clientId, capabilities: safe },
    }),
  }).catch(() => null);

  return { clientId, capabilities: safe, serviceName: WINDELS_SERVICE_NAME };
  });}

/** Verify a client_credentials grant and return a short-lived service token. */
export async function issueServiceToken(clientId: string, clientSecret: string): Promise<string> {
  const profile = await getProfile();
  if (!profile || profile.status !== WINDELS_SERVICE_STATUS) throw createError(401, 'UNAUTHORIZED', 'WINDELS service is not registered');
  if (profile.clientId !== clientId) throw createError(401, 'UNAUTHORIZED', 'Invalid client_id');

  const { decryptSecret } = await import('../secretsKeyManagement.service.js');
  const entry = await prisma.secretEntry.findUnique({ where: { key: WINDELS_CLIENT_SECRET_KEY } });
  if (!entry) throw createError(401, 'UNAUTHORIZED', 'WINDELS credentials not configured');
  const stored = decryptSecret(entry.encrypted_value, masterKey());
  if (stored !== clientSecret) throw createError(401, 'UNAUTHORIZED', 'Invalid client_secret');

  const token = jwt.sign(
    { sub: profile.serviceName, clientId, scope: profile.capabilities, type: 'service' } as ServiceTokenPayload,
    env.JWT_ACCESS_SECRET,
    { expiresIn: (env.WINDELS_SERVICE_TOKEN_EXPIRY || '15m') as any, issuer: 'wmpc', audience: 'wmpc-service' }
  );
  return token;
}

/** Verify a service access token → service identity (or throw). */
export function verifyServiceToken(token: string): ServiceIdentity {
  let payload: ServiceTokenPayload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'], issuer: 'wmpc', audience: 'wmpc-service' }) as ServiceTokenPayload;
  } catch {
    throw createError(401, 'UNAUTHORIZED', 'Invalid or expired service token');
  }
  if (payload.type !== 'service' || payload.sub !== WINDELS_SERVICE_NAME) {
    throw createError(401, 'UNAUTHORIZED', 'Not a valid WINDELS service token');
  }
  return { serviceName: payload.sub, clientId: payload.clientId, scope: payload.scope ?? [] };
}

/** Read the WINDELS service profile (secret-free, for admin + health). */
export async function getWindelsServiceProfile(): Promise<WindelsServiceProfile | null> {
  return getProfile();
}

/** Check a capability against the granted scope. */
export function hasCapability(scope: WindelsCapability[] | undefined, capability: WindelsCapability): boolean {
  return !!scope && (scope as string[]).includes(capability);
}

/** Assert a capability is granted (throws FORBIDDEN otherwise). */
export function assertCapability(scope: WindelsCapability[] | undefined, capability: WindelsCapability): void {
  if (!hasCapability(scope, capability)) {
    throw createError(403, 'FORBIDDEN', `WINDELS service lacks capability: ${capability}`);
  }
}

/** Guard that a requested capability is not protected (defense in depth). */
export function assertNotProtected(capability: string): void {
  if ((WINDELS_PROTECTED_CAPABILITIES as readonly string[]).includes(capability)) {
    throw createError(403, 'FORBIDDEN', `Capability ${capability} is protected and cannot be granted to WINDELS`);
  }
}
