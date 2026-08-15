import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { withTenantContext, getServiceContext } from '../../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

export const TWILIO_SETTING_KEY = 'nigerian_provider_twilio';
export const TWILIO_SECRET_KEYS = {
  accountSid: 'nigerian.provider.twilio.account_sid',
  authToken: 'nigerian.provider.twilio.auth_token',
} as const;

export interface TwilioPublicConfig {
  enabled: boolean;
  timeoutMs: number;
  senderNumber?: string;
  messagingServiceSid?: string;
  verifyServiceSid?: string;
  whatsappFrom?: string;
  voiceFrom?: string;
  voiceAnswerUrl?: string;
  webhookUrl?: string;
  configured: boolean;
  hasAccountSid: boolean;
  hasAuthToken: boolean;
}

export interface TwilioFullConfig extends TwilioPublicConfig {
  accountSid?: string;
  authToken?: string;
}

export interface SaveTwilioConfigInput {
  enabled?: boolean;
  timeoutMs?: number;
  senderNumber?: string;
  messagingServiceSid?: string;
  verifyServiceSid?: string;
  whatsappFrom?: string;
  voiceFrom?: string;
  voiceAnswerUrl?: string;
  webhookUrl?: string;
  accountSid?: string;
  authToken?: string;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const E164 = /^\+[1-9]\d{7,14}$/;

function masterKey(): string {
  const key = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET;
  if (!key) throw createError(500, 'SECRETS_KEY_MISSING', 'SECRETS_MASTER_KEY or JWT_ACCESS_SECRET is required');
  return key;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function validatePhone(value: string | undefined, field: string): string | undefined {
  if (value && !E164.test(value)) throw createError(400, 'INVALID_TWILIO_PHONE', `${field} must use E.164 format`);
  return value;
}

function validateSid(value: string | undefined, field: string, prefix: 'MG' | 'VA'): string | undefined {
  if (value && !new RegExp(`^${prefix}[0-9a-fA-F]{32}$`).test(value)) throw createError(400, 'INVALID_TWILIO_SID', `${field} is not a valid ${prefix} Twilio SID`);
  return value;
}

function validatePublicUrl(value: string | undefined, code: string, label: string): string | undefined {
  if (!value) return undefined;
  let url: URL;
  try { url = new URL(value); } catch { throw createError(400, code, `${label} must be a valid HTTPS URL`); }
  if (url.protocol !== 'https:' || ['localhost', '127.0.0.1', '::1'].includes(url.hostname)) {
    throw createError(400, code, `${label} must be a public HTTPS URL`);
  }
  return url.toString();
}

function validateVoiceUrl(value: string | undefined): string | undefined {
  return validatePublicUrl(value, 'INVALID_TWILIO_VOICE_URL', 'Voice answer URL');
}

async function loadSetting() {
  const row = await prisma.platformSetting.findUnique({ where: { key: TWILIO_SETTING_KEY } });
  const value = (row?.value ?? {}) as Record<string, unknown>;
  const requestedTimeout = Number(value.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  return {
    enabled: value.enabled === true,
    timeoutMs: Number.isFinite(requestedTimeout) ? Math.max(1_000, Math.min(60_000, requestedTimeout)) : DEFAULT_TIMEOUT_MS,
    senderNumber: optionalString(value.senderNumber),
    messagingServiceSid: optionalString(value.messagingServiceSid),
    verifyServiceSid: optionalString(value.verifyServiceSid),
    whatsappFrom: optionalString(value.whatsappFrom),
    voiceFrom: optionalString(value.voiceFrom),
    voiceAnswerUrl: optionalString(value.voiceAnswerUrl),
    webhookUrl: optionalString(value.webhookUrl),
  };
}

async function loadSecrets() {
  return prisma.secretEntry.findMany({ where: { key: { in: Object.values(TWILIO_SECRET_KEYS) }, is_active: true } });
}

export async function getTwilioFullConfig(): Promise<TwilioFullConfig> {
  const [setting, entries] = await Promise.all([loadSetting(), loadSecrets()]);
  const map = new Map(entries.map((entry) => [entry.key, entry.encrypted_value]));
  const encryptedAccountSid = map.get(TWILIO_SECRET_KEYS.accountSid);
  const encryptedAuthToken = map.get(TWILIO_SECRET_KEYS.authToken);
  let accountSid: string | undefined;
  let authToken: string | undefined;
  if (encryptedAccountSid || encryptedAuthToken) {
    try {
      const { decryptSecret } = await import('../secretsKeyManagement.service.js');
      accountSid = encryptedAccountSid ? decryptSecret(encryptedAccountSid, masterKey()) : undefined;
      authToken = encryptedAuthToken ? decryptSecret(encryptedAuthToken, masterKey()) : undefined;
    } catch {
      accountSid = undefined;
      authToken = undefined;
    }
  }
  const configured = !!accountSid && !!authToken && /^AC[0-9a-fA-F]{32}$/.test(accountSid);
  return {
    ...setting,
    configured,
    hasAccountSid: !!encryptedAccountSid,
    hasAuthToken: !!encryptedAuthToken,
    accountSid,
    authToken,
  };
}

export async function getTwilioPublicConfig(): Promise<TwilioPublicConfig> {
  const { accountSid: _accountSid, authToken: _authToken, ...publicConfig } = await getTwilioFullConfig();
  return publicConfig;
}

async function storeIfProvided(key: string, value: string | undefined): Promise<void> {
  if (!value?.trim()) return;
  const { storeSecret } = await import('../secretsKeyManagement.service.js');
  await storeSecret(key, value.trim(), masterKey(), { category: 'api', description: `Twilio credential (${key})` });
}

export async function saveTwilioConfig(actorId: number, input: SaveTwilioConfigInput): Promise<TwilioPublicConfig> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('nigeria-providers.twilio.config'), async (dbtx) => {
  const prisma = dbtx;

  const current = await getTwilioFullConfig();
  const enabled = input.enabled ?? current.enabled;
  const accountSid = input.accountSid?.trim() || current.accountSid;
  const authToken = input.authToken?.trim() || current.authToken;
  if (enabled && (!accountSid || !authToken)) {
    throw createError(400, 'TWILIO_CREDENTIALS_INCOMPLETE', 'Twilio Account SID and Auth Token are required before enabling');
  }
  if (accountSid && !/^AC[0-9a-fA-F]{32}$/.test(accountSid)) throw createError(400, 'INVALID_TWILIO_ACCOUNT_SID', 'Twilio Account SID is invalid');
  const timeoutMs = input.timeoutMs ?? current.timeoutMs;
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 60_000) throw createError(400, 'INVALID_TIMEOUT', 'Twilio timeout must be between 1000 and 60000 milliseconds');

  const value = {
    enabled,
    timeoutMs,
    senderNumber: validatePhone(input.senderNumber ?? current.senderNumber, 'senderNumber'),
    messagingServiceSid: validateSid(input.messagingServiceSid ?? current.messagingServiceSid, 'messagingServiceSid', 'MG'),
    verifyServiceSid: validateSid(input.verifyServiceSid ?? current.verifyServiceSid, 'verifyServiceSid', 'VA'),
    whatsappFrom: validatePhone(input.whatsappFrom ?? current.whatsappFrom, 'whatsappFrom'),
    voiceFrom: validatePhone(input.voiceFrom ?? current.voiceFrom, 'voiceFrom'),
    voiceAnswerUrl: validateVoiceUrl(input.voiceAnswerUrl ?? current.voiceAnswerUrl),
    webhookUrl: validatePublicUrl(input.webhookUrl ?? current.webhookUrl, 'INVALID_TWILIO_WEBHOOK_URL', 'Webhook URL'),
  };
  await Promise.all([
    storeIfProvided(TWILIO_SECRET_KEYS.accountSid, input.accountSid),
    storeIfProvided(TWILIO_SECRET_KEYS.authToken, input.authToken),
  ]);
  await prisma.platformSetting.upsert({
    where: { key: TWILIO_SETTING_KEY },
    create: { key: TWILIO_SETTING_KEY, value: value as Prisma.InputJsonValue, category: 'integrations', updated_by: actorId },
    update: { value: value as Prisma.InputJsonValue, category: 'integrations', updated_by: actorId },
  });
  await recordAdminAudit(actorId, 'twilio_config_update', 'platform_setting', null, {
    enabled, timeoutMs, credentialsUpdated: [input.accountSid ? 'accountSid' : null, input.authToken ? 'authToken' : null].filter(Boolean),
    services: { sms: !!(value.senderNumber || value.messagingServiceSid), otp: !!value.verifyServiceSid, whatsapp: !!value.whatsappFrom, voice: !!(value.voiceFrom && value.voiceAnswerUrl) },
  });
  return getTwilioPublicConfig();
  });}
