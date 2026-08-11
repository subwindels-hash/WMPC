import { PrismaClient, Prisma } from '@prisma/client';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';

const prisma = new PrismaClient();
export const TRUPHONE_SETTING_KEY = 'nigerian_provider_truphone_1global';
export const TRUPHONE_SECRET_KEYS = { clientId: 'nigerian.provider.truphone.client_id', clientSecret: 'nigerian.provider.truphone.client_secret' } as const;
export const ONEGLOBAL_API_BASE = 'https://api.1global.com/connect';
export const ONEGLOBAL_TOKEN_URL = 'https://api.1global.com/auth/realms/1global-connect/protocol/openid-connect/token';

export interface TruphonePublicConfig {
  enabled: boolean; timeoutMs: number; configured: boolean; hasClientId: boolean; hasClientSecret: boolean;
  activationMode: 'first_usage' | 'immediate'; apiBase: string;
}
export interface TruphoneFullConfig extends TruphonePublicConfig { clientId?: string; clientSecret?: string }
export interface SaveTruphoneConfigInput { enabled?: boolean; timeoutMs?: number; activationMode?: 'first_usage' | 'immediate'; clientId?: string; clientSecret?: string }
function masterKey() { const key = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET; if (!key) throw createError(500, 'SECRETS_KEY_MISSING', 'A secrets master key is required'); return key; }
async function setting() {
  const row = await prisma.platformSetting.findUnique({ where: { key: TRUPHONE_SETTING_KEY } });
  const value = (row?.value ?? {}) as Record<string, unknown>; const timeout = Number(value.timeoutMs ?? 15_000);
  return { enabled: value.enabled === true, timeoutMs: Number.isFinite(timeout) ? Math.max(1_000, Math.min(60_000, timeout)) : 15_000, activationMode: value.activationMode === 'immediate' ? 'immediate' as const : 'first_usage' as const };
}
async function secrets() { return prisma.secretEntry.findMany({ where: { key: { in: Object.values(TRUPHONE_SECRET_KEYS) }, is_active: true } }); }
export async function getTruphoneFullConfig(): Promise<TruphoneFullConfig> {
  const [cfg, rows] = await Promise.all([setting(), secrets()]); const map = new Map(rows.map(row => [row.key, row.encrypted_value]));
  const encryptedId = map.get(TRUPHONE_SECRET_KEYS.clientId); const encryptedSecret = map.get(TRUPHONE_SECRET_KEYS.clientSecret);
  let clientId: string | undefined; let clientSecret: string | undefined;
  try { if (encryptedId || encryptedSecret) { const { decryptSecret } = await import('../secretsKeyManagement.service.js'); clientId = encryptedId ? decryptSecret(encryptedId, masterKey()) : undefined; clientSecret = encryptedSecret ? decryptSecret(encryptedSecret, masterKey()) : undefined; } } catch { clientId = undefined; clientSecret = undefined; }
  return { ...cfg, configured: !!clientId && !!clientSecret, hasClientId: !!encryptedId, hasClientSecret: !!encryptedSecret, apiBase: ONEGLOBAL_API_BASE, clientId, clientSecret };
}
export async function getTruphonePublicConfig(): Promise<TruphonePublicConfig> { const { clientId: _id, clientSecret: _secret, ...pub } = await getTruphoneFullConfig(); return pub; }
async function store(key: string, value?: string) { if (!value?.trim()) return; const { storeSecret } = await import('../secretsKeyManagement.service.js'); await storeSecret(key, value.trim(), masterKey(), { category: 'api', description: `1GLOBAL Connect credential (${key})` }); }
export async function saveTruphoneConfig(actorId: number, input: SaveTruphoneConfigInput): Promise<TruphonePublicConfig> {
  const current = await getTruphoneFullConfig(); const enabled = input.enabled ?? current.enabled;
  if (enabled && (!(input.clientId?.trim() || current.clientId) || !(input.clientSecret?.trim() || current.clientSecret))) throw createError(400, 'TRUPHONE_CREDENTIALS_INCOMPLETE', '1GLOBAL client ID and secret are required before enabling');
  const timeoutMs = input.timeoutMs ?? current.timeoutMs; if (!Number.isFinite(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 60_000) throw createError(400, 'INVALID_TIMEOUT', '1GLOBAL timeout must be between 1000 and 60000 milliseconds');
  const activationMode = input.activationMode ?? current.activationMode;
  await Promise.all([store(TRUPHONE_SECRET_KEYS.clientId, input.clientId), store(TRUPHONE_SECRET_KEYS.clientSecret, input.clientSecret)]);
  const value = { enabled, timeoutMs, activationMode };
  await prisma.platformSetting.upsert({ where: { key: TRUPHONE_SETTING_KEY }, create: { key: TRUPHONE_SETTING_KEY, value: value as Prisma.InputJsonValue, category: 'integrations', updated_by: actorId }, update: { value: value as Prisma.InputJsonValue, category: 'integrations', updated_by: actorId } });
  await recordAdminAudit(actorId, 'truphone_1global_config_update', 'platform_setting', null, { enabled, timeoutMs, activationMode, credentialsUpdated: [input.clientId ? 'clientId' : null, input.clientSecret ? 'clientSecret' : null].filter(Boolean) });
  return getTruphonePublicConfig();
}
