import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { withTenantContext, getServiceContext } from '../../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

export const VONAGE_SETTING_KEY = 'nigerian_provider_vonage';
export const VONAGE_SECRET_KEYS = {
  apiKey: 'nigerian.provider.vonage.api_key',
  apiSecret: 'nigerian.provider.vonage.api_secret',
  privateKey: 'nigerian.provider.vonage.private_key',
  signatureSecret: 'nigerian.provider.vonage.signature_secret',
} as const;

export interface VonagePublicConfig {
  enabled: boolean;
  timeoutMs: number;
  senderId: string;
  brand: string;
  applicationId?: string;
  voiceFrom?: string;
  voiceAnswerUrl?: string;
  webhookUrl?: string;
  configured: boolean;
  voiceConfigured: boolean;
  hasApiKey: boolean;
  hasApiSecret: boolean;
  hasPrivateKey: boolean;
  hasSignatureSecret: boolean;
}

export interface VonageFullConfig extends VonagePublicConfig {
  apiKey?: string;
  apiSecret?: string;
  privateKey?: string;
  signatureSecret?: string;
}

export interface SaveVonageConfigInput {
  enabled?: boolean;
  timeoutMs?: number;
  senderId?: string;
  brand?: string;
  applicationId?: string;
  voiceFrom?: string;
  voiceAnswerUrl?: string;
  webhookUrl?: string;
  apiKey?: string;
  apiSecret?: string;
  privateKey?: string;
  signatureSecret?: string;
}

function masterKey(): string {
  const key = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET;
  if (!key) throw createError(500, 'SECRETS_KEY_MISSING', 'SECRETS_MASTER_KEY or JWT_ACCESS_SECRET is required');
  return key;
}

function stringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function publicHttpsUrl(value?: string): string | undefined {
  if (!value) return undefined;
  let url: URL;
  try { url = new URL(value); } catch { throw createError(400, 'INVALID_VONAGE_VOICE_URL', 'Voice answer URL must be a valid HTTPS URL'); }
  if (url.protocol !== 'https:' || ['localhost', '127.0.0.1', '::1'].includes(url.hostname)) throw createError(400, 'INVALID_VONAGE_VOICE_URL', 'Voice answer URL must be public HTTPS');
  return url.toString();
}

async function loadSetting() {
  const row = await prisma.platformSetting.findUnique({ where: { key: VONAGE_SETTING_KEY } });
  const value = (row?.value ?? {}) as Record<string, unknown>;
  const timeout = Number(value.timeoutMs ?? 15_000);
  return {
    enabled: value.enabled === true,
    timeoutMs: Number.isFinite(timeout) ? Math.max(1_000, Math.min(60_000, timeout)) : 15_000,
    senderId: stringValue(value.senderId, 'WMPC').slice(0, 15),
    brand: stringValue(value.brand, 'WMPC').slice(0, 18),
    applicationId: stringValue(value.applicationId) || undefined,
    voiceFrom: stringValue(value.voiceFrom) || undefined,
    voiceAnswerUrl: stringValue(value.voiceAnswerUrl) || undefined,
    webhookUrl: stringValue(value.webhookUrl) || undefined,
  };
}

async function loadSecrets() {
  return prisma.secretEntry.findMany({ where: { key: { in: Object.values(VONAGE_SECRET_KEYS) }, is_active: true } });
}

export async function getVonageFullConfig(): Promise<VonageFullConfig> {
  const [setting, entries] = await Promise.all([loadSetting(), loadSecrets()]);
  const map = new Map(entries.map((entry) => [entry.key, entry.encrypted_value]));
  const encryptedApiKey = map.get(VONAGE_SECRET_KEYS.apiKey);
  const encryptedApiSecret = map.get(VONAGE_SECRET_KEYS.apiSecret);
  const encryptedPrivateKey = map.get(VONAGE_SECRET_KEYS.privateKey);
  const encryptedSignatureSecret = map.get(VONAGE_SECRET_KEYS.signatureSecret);
  let apiKey: string | undefined;
  let apiSecret: string | undefined;
  let privateKey: string | undefined;
  let signatureSecret: string | undefined;
  if (encryptedApiKey || encryptedApiSecret || encryptedPrivateKey || encryptedSignatureSecret) {
    try {
      const { decryptSecret } = await import('../secretsKeyManagement.service.js');
      apiKey = encryptedApiKey ? decryptSecret(encryptedApiKey, masterKey()) : undefined;
      apiSecret = encryptedApiSecret ? decryptSecret(encryptedApiSecret, masterKey()) : undefined;
      privateKey = encryptedPrivateKey ? decryptSecret(encryptedPrivateKey, masterKey()) : undefined;
      signatureSecret = encryptedSignatureSecret ? decryptSecret(encryptedSignatureSecret, masterKey()) : undefined;
    } catch {
      apiKey = undefined; apiSecret = undefined; privateKey = undefined; signatureSecret = undefined;
    }
  }
  const configured = !!apiKey && !!apiSecret;
  const voiceConfigured = configured && !!setting.applicationId && !!privateKey && !!setting.voiceFrom && !!setting.voiceAnswerUrl;
  return {
    ...setting, configured, voiceConfigured,
    hasApiKey: !!encryptedApiKey, hasApiSecret: !!encryptedApiSecret, hasPrivateKey: !!encryptedPrivateKey, hasSignatureSecret: !!encryptedSignatureSecret,
    apiKey, apiSecret, privateKey, signatureSecret,
  };
}

export async function getVonagePublicConfig(): Promise<VonagePublicConfig> {
  const { apiKey: _apiKey, apiSecret: _apiSecret, privateKey: _privateKey, signatureSecret: _signatureSecret, ...publicConfig } = await getVonageFullConfig();
  return publicConfig;
}

async function storeIfProvided(key: string, value?: string): Promise<void> {
  if (!value?.trim()) return;
  const { storeSecret } = await import('../secretsKeyManagement.service.js');
  await storeSecret(key, value.trim(), masterKey(), { category: 'api', description: `Vonage credential (${key})` });
}

export async function saveVonageConfig(actorId: number, input: SaveVonageConfigInput): Promise<VonagePublicConfig> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigeria-providers.vonage.config'), async (dbtx) => {
  const prisma = dbtx;

  const current = await getVonageFullConfig();
  const enabled = input.enabled ?? current.enabled;
  const apiKey = input.apiKey?.trim() || current.apiKey;
  const apiSecret = input.apiSecret?.trim() || current.apiSecret;
  if (enabled && (!apiKey || !apiSecret)) throw createError(400, 'VONAGE_CREDENTIALS_INCOMPLETE', 'Vonage API key and secret are required before enabling');
  const timeoutMs = input.timeoutMs ?? current.timeoutMs;
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 60_000) throw createError(400, 'INVALID_TIMEOUT', 'Vonage timeout must be between 1000 and 60000 milliseconds');
  const senderId = (input.senderId ?? current.senderId).trim();
  const brand = (input.brand ?? current.brand).trim();
  if (!/^[A-Za-z0-9 ._-]{1,15}$/.test(senderId)) throw createError(400, 'INVALID_VONAGE_SENDER', 'Vonage sender ID must contain 1–15 safe characters');
  if (!/^[^/{}:$]{1,18}$/.test(brand)) throw createError(400, 'INVALID_VONAGE_BRAND', 'Vonage Verify brand is invalid');
  const applicationId = input.applicationId?.trim() || current.applicationId;
  if (applicationId && !/^[0-9a-fA-F-]{30,40}$/.test(applicationId)) throw createError(400, 'INVALID_VONAGE_APPLICATION_ID', 'Vonage Application ID is invalid');
  const voiceFrom = input.voiceFrom?.trim() || current.voiceFrom;
  if (voiceFrom && !/^\+?[1-9]\d{7,14}$/.test(voiceFrom)) throw createError(400, 'INVALID_VONAGE_PHONE', 'Vonage voice sender must be E.164');
  const voiceAnswerUrl = publicHttpsUrl(input.voiceAnswerUrl ?? current.voiceAnswerUrl);
  const webhookUrl = publicHttpsUrl(input.webhookUrl ?? current.webhookUrl);

  await Promise.all([
    storeIfProvided(VONAGE_SECRET_KEYS.apiKey, input.apiKey),
    storeIfProvided(VONAGE_SECRET_KEYS.apiSecret, input.apiSecret),
    storeIfProvided(VONAGE_SECRET_KEYS.privateKey, input.privateKey),
    storeIfProvided(VONAGE_SECRET_KEYS.signatureSecret, input.signatureSecret),
  ]);
  const value = { enabled, timeoutMs, senderId, brand, applicationId, voiceFrom, voiceAnswerUrl, webhookUrl };
  await prisma.platformSetting.upsert({
    where: { key: VONAGE_SETTING_KEY },
    create: { key: VONAGE_SETTING_KEY, value: value as Prisma.InputJsonValue, category: 'integrations', updated_by: actorId },
    update: { value: value as Prisma.InputJsonValue, category: 'integrations', updated_by: actorId },
  });
  await recordAdminAudit(actorId, 'vonage_config_update', 'platform_setting', null, {
    enabled, timeoutMs, credentialsUpdated: [input.apiKey ? 'apiKey' : null, input.apiSecret ? 'apiSecret' : null, input.privateKey ? 'privateKey' : null, input.signatureSecret ? 'signatureSecret' : null].filter(Boolean),
  });
  return getVonagePublicConfig();
  });}
