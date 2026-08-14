import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { withTenantContext, getServiceContext } from '../../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());
export const AIRALO_SETTING_KEY = 'nigerian_provider_airalo';
export const AIRALO_SECRET_KEYS = {
  clientId: 'nigerian.provider.airalo.client_id',
  clientSecret: 'nigerian.provider.airalo.client_secret',
} as const;

export interface AiraloPublicConfig {
  enabled: boolean;
  environment: 'sandbox' | 'production';
  timeoutMs: number;
  brandSettingsName?: string;
  configured: boolean;
  hasClientId: boolean;
  hasClientSecret: boolean;
  baseUrl: string;
}
export interface AiraloFullConfig extends AiraloPublicConfig { clientId?: string; clientSecret?: string }
export interface SaveAiraloConfigInput {
  enabled?: boolean; environment?: 'sandbox' | 'production'; timeoutMs?: number;
  brandSettingsName?: string; clientId?: string; clientSecret?: string;
}

export const AIRALO_BASE_URL = 'https://partners-api.airalo.com';
function masterKey() {
  const key = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET;
  if (!key) throw createError(500, 'SECRETS_KEY_MISSING', 'SECRETS_MASTER_KEY or JWT_ACCESS_SECRET is required');
  return key;
}
async function setting() {
  const row = await prisma.platformSetting.findUnique({ where: { key: AIRALO_SETTING_KEY } });
  const value = (row?.value ?? {}) as Record<string, unknown>;
  const timeout = Number(value.timeoutMs ?? 15_000);
  return {
    enabled: value.enabled === true,
    environment: value.environment === 'production' ? 'production' as const : 'sandbox' as const,
    timeoutMs: Number.isFinite(timeout) ? Math.max(1_000, Math.min(60_000, timeout)) : 15_000,
    brandSettingsName: typeof value.brandSettingsName === 'string' && value.brandSettingsName.trim() ? value.brandSettingsName.trim() : undefined,
  };
}
async function secrets() { return prisma.secretEntry.findMany({ where: { key: { in: Object.values(AIRALO_SECRET_KEYS) }, is_active: true } }); }

export async function getAiraloFullConfig(): Promise<AiraloFullConfig> {
  const [cfg, rows] = await Promise.all([setting(), secrets()]);
  const map = new Map(rows.map(row => [row.key, row.encrypted_value]));
  const encryptedId = map.get(AIRALO_SECRET_KEYS.clientId);
  const encryptedSecret = map.get(AIRALO_SECRET_KEYS.clientSecret);
  let clientId: string | undefined; let clientSecret: string | undefined;
  try {
    if (encryptedId || encryptedSecret) {
      const { decryptSecret } = await import('../secretsKeyManagement.service.js');
      clientId = encryptedId ? decryptSecret(encryptedId, masterKey()) : undefined;
      clientSecret = encryptedSecret ? decryptSecret(encryptedSecret, masterKey()) : undefined;
    }
  } catch { clientId = undefined; clientSecret = undefined; }
  return { ...cfg, configured: !!clientId && !!clientSecret, hasClientId: !!encryptedId, hasClientSecret: !!encryptedSecret, baseUrl: AIRALO_BASE_URL, clientId, clientSecret };
}
export async function getAiraloPublicConfig(): Promise<AiraloPublicConfig> {
  const { clientId: _clientId, clientSecret: _clientSecret, ...publicConfig } = await getAiraloFullConfig();
  return publicConfig;
}
async function store(key: string, value?: string) {
  if (!value?.trim()) return;
  const { storeSecret } = await import('../secretsKeyManagement.service.js');
  await storeSecret(key, value.trim(), masterKey(), { category: 'api', description: `Airalo credential (${key})` });
}
export async function saveAiraloConfig(actorId: number, input: SaveAiraloConfigInput): Promise<AiraloPublicConfig> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigeria-providers.airalo.config'), async (dbtx) => {
  const prisma = dbtx;

  const current = await getAiraloFullConfig();
  const enabled = input.enabled ?? current.enabled;
  if (enabled && (!(input.clientId?.trim() || current.clientId) || !(input.clientSecret?.trim() || current.clientSecret))) {
    throw createError(400, 'AIRALO_CREDENTIALS_INCOMPLETE', 'Airalo client ID and client secret are required before enabling');
  }
  const timeoutMs = input.timeoutMs ?? current.timeoutMs;
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 60_000) throw createError(400, 'INVALID_TIMEOUT', 'Airalo timeout must be between 1000 and 60000 milliseconds');
  const environment = input.environment ?? current.environment;
  const brandSettingsName = input.brandSettingsName?.trim() || current.brandSettingsName;
  await Promise.all([store(AIRALO_SECRET_KEYS.clientId, input.clientId), store(AIRALO_SECRET_KEYS.clientSecret, input.clientSecret)]);
  const value = { enabled, environment, timeoutMs, brandSettingsName };
  await prisma.platformSetting.upsert({
    where: { key: AIRALO_SETTING_KEY },
    create: { key: AIRALO_SETTING_KEY, value: value as Prisma.InputJsonValue, category: 'integrations', updated_by: actorId },
    update: { value: value as Prisma.InputJsonValue, category: 'integrations', updated_by: actorId },
  });
  await recordAdminAudit(actorId, 'airalo_config_update', 'platform_setting', null, { enabled, environment, timeoutMs, credentialsUpdated: [input.clientId ? 'clientId' : null, input.clientSecret ? 'clientSecret' : null].filter(Boolean) });
  return getAiraloPublicConfig();
  });}
