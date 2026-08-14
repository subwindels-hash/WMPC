import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { withTenantContext, getServiceContext } from '../../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());
export const TRUPHONE_SETTING_KEY = 'nigerian_provider_truphone_1global';
export const TRUPHONE_SECRET_KEYS = {
  clientId: 'nigerian.provider.truphone.client_id',
  clientSecret: 'nigerian.provider.truphone.client_secret',
  webhookUsername: 'nigerian.provider.truphone.webhook_username',
  webhookPassword: 'nigerian.provider.truphone.webhook_password',
} as const;
export const ONEGLOBAL_API_BASE = 'https://api.1global.com/connect';
export const ONEGLOBAL_TOKEN_URL = 'https://api.1global.com/auth/realms/1global-connect/protocol/openid-connect/token';

export interface TruphonePublicConfig {
  enabled: boolean; timeoutMs: number; configured: boolean; hasClientId: boolean; hasClientSecret: boolean;
  activationMode: 'first_usage' | 'immediate'; apiBase: string; webhookUrl?: string;
  hasWebhookUsername: boolean; hasWebhookPassword: boolean;
}
export interface TruphoneFullConfig extends TruphonePublicConfig { clientId?: string; clientSecret?: string; webhookUsername?: string; webhookPassword?: string }
export interface SaveTruphoneConfigInput { enabled?: boolean; timeoutMs?: number; activationMode?: 'first_usage' | 'immediate'; webhookUrl?: string; clientId?: string; clientSecret?: string; webhookUsername?: string; webhookPassword?: string }
function masterKey() { const key = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET; if (!key) throw createError(500, 'SECRETS_KEY_MISSING', 'A secrets master key is required'); return key; }
function publicWebhookUrl(value?: string) {
  if (!value) return undefined;
  let url: URL; try { url = new URL(value); } catch { throw createError(400, 'INVALID_ONEGLOBAL_WEBHOOK_URL', 'Webhook URL must be valid HTTPS'); }
  if (url.protocol !== 'https:' || ['localhost', '127.0.0.1', '::1'].includes(url.hostname)) throw createError(400, 'INVALID_ONEGLOBAL_WEBHOOK_URL', 'Webhook URL must be public HTTPS');
  return url.toString();
}
async function setting() {
  const row = await prisma.platformSetting.findUnique({ where: { key: TRUPHONE_SETTING_KEY } });
  const value = (row?.value ?? {}) as Record<string, unknown>; const timeout = Number(value.timeoutMs ?? 15_000);
  return { enabled: value.enabled === true, timeoutMs: Number.isFinite(timeout) ? Math.max(1_000, Math.min(60_000, timeout)) : 15_000, activationMode: value.activationMode === 'immediate' ? 'immediate' as const : 'first_usage' as const, webhookUrl: typeof value.webhookUrl === 'string' ? value.webhookUrl : undefined };
}
async function secrets() { return prisma.secretEntry.findMany({ where: { key: { in: Object.values(TRUPHONE_SECRET_KEYS) }, is_active: true } }); }
export async function getTruphoneFullConfig(): Promise<TruphoneFullConfig> {
  const [cfg, rows] = await Promise.all([setting(), secrets()]); const map = new Map(rows.map(row => [row.key, row.encrypted_value]));
  const encryptedId = map.get(TRUPHONE_SECRET_KEYS.clientId); const encryptedSecret = map.get(TRUPHONE_SECRET_KEYS.clientSecret);
  const encryptedWebhookUsername = map.get(TRUPHONE_SECRET_KEYS.webhookUsername); const encryptedWebhookPassword = map.get(TRUPHONE_SECRET_KEYS.webhookPassword);
  let clientId: string | undefined; let clientSecret: string | undefined; let webhookUsername: string | undefined; let webhookPassword: string | undefined;
  try {
    if (encryptedId || encryptedSecret || encryptedWebhookUsername || encryptedWebhookPassword) {
      const { decryptSecret } = await import('../secretsKeyManagement.service.js');
      clientId = encryptedId ? decryptSecret(encryptedId, masterKey()) : undefined; clientSecret = encryptedSecret ? decryptSecret(encryptedSecret, masterKey()) : undefined;
      webhookUsername = encryptedWebhookUsername ? decryptSecret(encryptedWebhookUsername, masterKey()) : undefined; webhookPassword = encryptedWebhookPassword ? decryptSecret(encryptedWebhookPassword, masterKey()) : undefined;
    }
  } catch { clientId = undefined; clientSecret = undefined; webhookUsername = undefined; webhookPassword = undefined; }
  return { ...cfg, configured: !!clientId && !!clientSecret, hasClientId: !!encryptedId, hasClientSecret: !!encryptedSecret, hasWebhookUsername: !!encryptedWebhookUsername, hasWebhookPassword: !!encryptedWebhookPassword, apiBase: ONEGLOBAL_API_BASE, clientId, clientSecret, webhookUsername, webhookPassword };
}
export async function getTruphonePublicConfig(): Promise<TruphonePublicConfig> { const { clientId: _id, clientSecret: _secret, webhookUsername: _webhookUsername, webhookPassword: _webhookPassword, ...pub } = await getTruphoneFullConfig(); return pub; }
async function store(key: string, value?: string) { if (!value?.trim()) return; const { storeSecret } = await import('../secretsKeyManagement.service.js'); await storeSecret(key, value.trim(), masterKey(), { category: 'api', description: `1GLOBAL Connect credential (${key})` }); }
export async function saveTruphoneConfig(actorId: number, input: SaveTruphoneConfigInput): Promise<TruphonePublicConfig> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigeria-providers.truphone.config'), async (dbtx) => {
  const prisma = dbtx;

  const current = await getTruphoneFullConfig(); const enabled = input.enabled ?? current.enabled;
  if (enabled && (!(input.clientId?.trim() || current.clientId) || !(input.clientSecret?.trim() || current.clientSecret))) throw createError(400, 'TRUPHONE_CREDENTIALS_INCOMPLETE', '1GLOBAL client ID and secret are required before enabling');
  const timeoutMs = input.timeoutMs ?? current.timeoutMs; if (!Number.isFinite(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 60_000) throw createError(400, 'INVALID_TIMEOUT', '1GLOBAL timeout must be between 1000 and 60000 milliseconds');
  const activationMode = input.activationMode ?? current.activationMode;
  const webhookUrl = publicWebhookUrl(input.webhookUrl ?? current.webhookUrl);
  const webhookUsername = input.webhookUsername?.trim() || current.webhookUsername; const webhookPassword = input.webhookPassword?.trim() || current.webhookPassword;
  if ((webhookUsername && !webhookPassword) || (!webhookUsername && webhookPassword)) throw createError(400, 'ONEGLOBAL_WEBHOOK_CREDENTIALS_INCOMPLETE', 'Webhook username and password must be configured together');
  await Promise.all([
    store(TRUPHONE_SECRET_KEYS.clientId, input.clientId), store(TRUPHONE_SECRET_KEYS.clientSecret, input.clientSecret),
    store(TRUPHONE_SECRET_KEYS.webhookUsername, input.webhookUsername), store(TRUPHONE_SECRET_KEYS.webhookPassword, input.webhookPassword),
  ]);
  const value = { enabled, timeoutMs, activationMode, webhookUrl };
  await prisma.platformSetting.upsert({ where: { key: TRUPHONE_SETTING_KEY }, create: { key: TRUPHONE_SETTING_KEY, value: value as Prisma.InputJsonValue, category: 'integrations', updated_by: actorId }, update: { value: value as Prisma.InputJsonValue, category: 'integrations', updated_by: actorId } });
  await recordAdminAudit(actorId, 'truphone_1global_config_update', 'platform_setting', null, { enabled, timeoutMs, activationMode, credentialsUpdated: [input.clientId ? 'clientId' : null, input.clientSecret ? 'clientSecret' : null, input.webhookUsername ? 'webhookUsername' : null, input.webhookPassword ? 'webhookPassword' : null].filter(Boolean) });
  return getTruphonePublicConfig();
  });}
