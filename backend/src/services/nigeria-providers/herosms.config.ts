import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { withTenantContext, getServiceContext } from '../../config/database.js';

// ============================================================
// HeroSMS (OTP receipts + activation numbers) provider config.
//
// Same shape as the other Nigerian-services provider configs: the API key is
// sealed in secret_entries and only the booleans the admin UI needs are
// returned. The public HeroSMS API has no sandbox host, so the adapter is
// fail-closed until a key is stored (or supplied through HEROSMS_API_KEY).
// ============================================================

const prisma = new PrismaClient(prismaClientOptions());

export const HEROSMS_SETTING_KEY = 'nigerian_provider_herosms';
export const HEROSMS_SECRET_KEYS = {
  apiKey: 'nigerian.provider.herosms.api_key',
} as const;

export interface HerosmsPublicConfig {
  enabled: boolean;
  timeoutMs: number;
  configured: boolean;
  hasApiKey: boolean;
}

export interface HerosmsFullConfig extends HerosmsPublicConfig {
  apiKey?: string;
}

export interface SaveHerosmsConfigInput {
  enabled?: boolean;
  timeoutMs?: number;
  apiKey?: string;
}

const DEFAULT_TIMEOUT_MS = 15_000;

function masterKey(): string {
  const key = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET;
  if (!key) throw createError(500, 'SECRETS_KEY_MISSING', 'SECRETS_MASTER_KEY or JWT_ACCESS_SECRET is required');
  return key;
}

function environmentApiKey(): string | undefined {
  const value = process.env.HEROSMS_API_KEY;
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

async function loadSetting() {
  const row = await prisma.platformSetting.findUnique({ where: { key: HEROSMS_SETTING_KEY } });
  const value = (row?.value ?? {}) as Record<string, unknown>;
  const requestedTimeout = Number(value.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  return {
    enabled: value.enabled === true,
    timeoutMs: Number.isFinite(requestedTimeout)
      ? Math.max(1_000, Math.min(60_000, requestedTimeout))
      : DEFAULT_TIMEOUT_MS,
  };
}

async function loadSecrets() {
  return prisma.secretEntry.findMany({
    where: { key: { in: Object.values(HEROSMS_SECRET_KEYS) }, is_active: true },
  });
}

export async function getHerosmsFullConfig(): Promise<HerosmsFullConfig> {
  const [setting, entries] = await Promise.all([loadSetting(), loadSecrets()]);
  const encryptedApiKey = entries.find((entry) => entry.key === HEROSMS_SECRET_KEYS.apiKey)?.encrypted_value;
  let storedApiKey: string | undefined;
  if (encryptedApiKey) {
    // A row exists, so the vault is the authority: an undecryptable row must
    // never be masked by falling back to a deployment variable.
    try {
      const { decryptSecret } = await import('../secretsKeyManagement.service.js');
      storedApiKey = decryptSecret(encryptedApiKey, masterKey());
    } catch {
      storedApiKey = undefined;
    }
  }
  const apiKey = encryptedApiKey ? storedApiKey : environmentApiKey();
  return {
    ...setting,
    configured: !!apiKey,
    hasApiKey: !!apiKey,
    apiKey,
  };
}

export async function getHerosmsPublicConfig(): Promise<HerosmsPublicConfig> {
  const { apiKey: _apiKey, ...publicConfig } = await getHerosmsFullConfig();
  return publicConfig;
}

async function storeApiKey(value: string | undefined): Promise<void> {
  if (!value?.trim()) return;
  const { storeSecret } = await import('../secretsKeyManagement.service.js');
  await storeSecret(HEROSMS_SECRET_KEYS.apiKey, value.trim(), masterKey(), {
    category: 'api',
    description: `HeroSMS credential (${HEROSMS_SECRET_KEYS.apiKey})`,
  });
}

export async function saveHerosmsConfig(actorId: number, input: SaveHerosmsConfigInput): Promise<HerosmsPublicConfig> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigeria-providers.herosms.config'), async (dbtx) => {
    const prisma = dbtx;

    const current = await getHerosmsFullConfig();
    const enabled = input.enabled ?? current.enabled;
    const apiKey = input.apiKey?.trim() || current.apiKey;
    if (enabled && !apiKey) {
      throw createError(400, 'HEROSMS_CREDENTIALS_INCOMPLETE', 'A HeroSMS API key is required before enabling');
    }
    const timeoutMs = input.timeoutMs ?? current.timeoutMs;
    if (!Number.isFinite(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 60_000) {
      throw createError(400, 'INVALID_TIMEOUT', 'HeroSMS timeout must be between 1000 and 60000 milliseconds');
    }

    await storeApiKey(input.apiKey);
    const value = { enabled, timeoutMs };
    await prisma.platformSetting.upsert({
      where: { key: HEROSMS_SETTING_KEY },
      create: { key: HEROSMS_SETTING_KEY, value: value as Prisma.InputJsonValue, category: 'integrations', updated_by: actorId },
      update: { value: value as Prisma.InputJsonValue, category: 'integrations', updated_by: actorId },
    });
    await recordAdminAudit(actorId, 'herosms_config_update', 'platform_setting', null, {
      enabled,
      timeoutMs,
      credentialsUpdated: [input.apiKey ? 'apiKey' : null].filter(Boolean),
    });
    return getHerosmsPublicConfig();
  });
}
