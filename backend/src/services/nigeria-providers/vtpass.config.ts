import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { withTenantContext, getServiceContext } from '../../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

export const VTPASS_SETTING_KEY = 'nigerian_provider_vtpass';
export const VTPASS_SECRET_KEYS = {
  apiKey: 'nigerian.provider.vtpass.api_key',
  publicKey: 'nigerian.provider.vtpass.public_key',
  secretKey: 'nigerian.provider.vtpass.secret_key',
} as const;

export interface VtpassPublicConfig {
  enabled: boolean;
  environment: 'sandbox' | 'live';
  timeoutMs: number;
  baseUrl: string;
  configured: boolean;
  hasApiKey: boolean;
  hasPublicKey: boolean;
  hasSecretKey: boolean;
}

export interface VtpassFullConfig extends VtpassPublicConfig {
  apiKey?: string;
  publicKey?: string;
  secretKey?: string;
}

export interface SaveVtpassConfigInput {
  enabled?: boolean;
  environment?: 'sandbox' | 'live';
  timeoutMs?: number;
  apiKey?: string;
  publicKey?: string;
  secretKey?: string;
}

const DEFAULT_CONFIG = {
  enabled: false,
  environment: 'sandbox' as const,
  timeoutMs: 15_000,
};

export function vtpassBaseUrl(environment: 'sandbox' | 'live'): string {
  return environment === 'live' ? 'https://vtpass.com/api' : 'https://sandbox.vtpass.com/api';
}

function masterKey(): string {
  const key = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET;
  if (!key) throw createError(500, 'SECRETS_KEY_MISSING', 'SECRETS_MASTER_KEY or JWT_ACCESS_SECRET is required');
  return key;
}

async function loadSetting(): Promise<{ enabled: boolean; environment: 'sandbox' | 'live'; timeoutMs: number }> {
  const row = await prisma.platformSetting.findUnique({ where: { key: VTPASS_SETTING_KEY } });
  const value = (row?.value ?? {}) as Record<string, unknown>;
  const environment = value.environment === 'live' ? 'live' : 'sandbox';
  const requestedTimeout = Number(value.timeoutMs ?? DEFAULT_CONFIG.timeoutMs);
  const timeoutMs = Number.isFinite(requestedTimeout) ? Math.max(1_000, Math.min(60_000, requestedTimeout)) : DEFAULT_CONFIG.timeoutMs;
  return { enabled: value.enabled === true, environment, timeoutMs };
}

async function loadSecretEntries() {
  return prisma.secretEntry.findMany({
    where: { key: { in: Object.values(VTPASS_SECRET_KEYS) }, is_active: true },
  });
}

export async function getVtpassFullConfig(): Promise<VtpassFullConfig> {
  const [setting, entries] = await Promise.all([loadSetting(), loadSecretEntries()]);
  const entryMap = new Map(entries.map((entry) => [entry.key, entry.encrypted_value]));
  const encryptedApiKey = entryMap.get(VTPASS_SECRET_KEYS.apiKey);
  const encryptedPublicKey = entryMap.get(VTPASS_SECRET_KEYS.publicKey);
  const encryptedSecretKey = entryMap.get(VTPASS_SECRET_KEYS.secretKey);
  const hasApiKey = !!encryptedApiKey;
  const hasPublicKey = !!encryptedPublicKey;
  const hasSecretKey = !!encryptedSecretKey;
  let apiKey: string | undefined;
  let publicKey: string | undefined;
  let secretKey: string | undefined;
  if (hasApiKey || hasPublicKey || hasSecretKey) {
    const { decryptSecret } = await import('../secretsKeyManagement.service.js');
    const key = masterKey();
    try {
      apiKey = encryptedApiKey ? decryptSecret(encryptedApiKey, key) : undefined;
      publicKey = encryptedPublicKey ? decryptSecret(encryptedPublicKey, key) : undefined;
      secretKey = encryptedSecretKey ? decryptSecret(encryptedSecretKey, key) : undefined;
    } catch {
      // Fail closed after a master-key rotation mismatch. Never return partial
      // or corrupted credentials to an adapter.
      apiKey = undefined;
      publicKey = undefined;
      secretKey = undefined;
    }
  }
  const configured = !!apiKey && !!publicKey && !!secretKey;
  return {
    ...setting,
    baseUrl: vtpassBaseUrl(setting.environment),
    configured,
    hasApiKey,
    hasPublicKey,
    hasSecretKey,
    apiKey,
    publicKey,
    secretKey,
  };
}

export async function getVtpassPublicConfig(): Promise<VtpassPublicConfig> {
  const { apiKey: _apiKey, publicKey: _publicKey, secretKey: _secretKey, ...publicConfig } = await getVtpassFullConfig();
  return publicConfig;
}

async function storeSecretIfProvided(key: string, value: string | undefined): Promise<void> {
  if (!value?.trim()) return;
  const { storeSecret } = await import('../secretsKeyManagement.service.js');
  await storeSecret(key, value.trim(), masterKey(), {
    category: 'api',
    description: `VTPass Nigerian Services credential (${key})`,
  });
}

export async function saveVtpassConfig(actorId: number, input: SaveVtpassConfigInput): Promise<VtpassPublicConfig> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigeria-providers.vtpass.config'), async (dbtx) => {
  const prisma = dbtx;

  const current = await getVtpassFullConfig();
  const nextEnabled = input.enabled ?? current.enabled;
  const willHaveApiKey = !!input.apiKey?.trim() || !!current.apiKey;
  const willHavePublicKey = !!input.publicKey?.trim() || !!current.publicKey;
  const willHaveSecretKey = !!input.secretKey?.trim() || !!current.secretKey;
  if (nextEnabled && !(willHaveApiKey && willHavePublicKey && willHaveSecretKey)) {
    throw createError(400, 'VTPASS_CREDENTIALS_INCOMPLETE', 'API, public and secret keys are required before VTPass can be enabled');
  }

  const environment = input.environment ?? current.environment;
  const timeoutMs = input.timeoutMs ?? current.timeoutMs;
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 60_000) {
    throw createError(400, 'INVALID_TIMEOUT', 'VTPass timeout must be between 1000 and 60000 milliseconds');
  }

  await Promise.all([
    storeSecretIfProvided(VTPASS_SECRET_KEYS.apiKey, input.apiKey),
    storeSecretIfProvided(VTPASS_SECRET_KEYS.publicKey, input.publicKey),
    storeSecretIfProvided(VTPASS_SECRET_KEYS.secretKey, input.secretKey),
  ]);
  await prisma.platformSetting.upsert({
    where: { key: VTPASS_SETTING_KEY },
    create: {
      key: VTPASS_SETTING_KEY,
      value: { enabled: nextEnabled, environment, timeoutMs } as Prisma.InputJsonValue,
      category: 'integrations',
      updated_by: actorId,
    },
    update: {
      value: { enabled: nextEnabled, environment, timeoutMs } as Prisma.InputJsonValue,
      category: 'integrations',
      updated_by: actorId,
    },
  });
  await recordAdminAudit(actorId, 'vtpass_config_update', 'platform_setting', null, {
    enabled: nextEnabled,
    environment,
    timeoutMs,
    credentialsUpdated: [
      input.apiKey ? 'apiKey' : null,
      input.publicKey ? 'publicKey' : null,
      input.secretKey ? 'secretKey' : null,
    ].filter(Boolean),
  });
  return getVtpassPublicConfig();
  });}
