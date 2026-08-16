/**
 * WMPC WhatsApp Commerce Channel — central configuration.
 *
 * Config lives in the EXISTING WMPC systems (no new credential store):
 *   - Non-secret config   → `OmnichannelChannel` row (name='whatsapp').config
 *   - Credentials/secrets → `SecretEntry` via the existing secrets-management
 *                            service (AES-256 encrypted at rest).
 * Secrets are NEVER returned to clients, vendors, frontend, logs or WhatsApp
 * messages.
 */
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { WHATSAPP_CHANNEL_NAME, WHATSAPP_CONFIG_KEYS, WHATSAPP_SECRET_KEYS } from './whatsApp.constants.js';
import { recordAdminAudit } from '../adminAudit.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 47 (2026-08-12) — WhatsApp Commerce read posture.
// The WhatsApp omnichannel row is a globally unique channel catalog
// (name='whatsapp'). secret_entries is platform-global (no tenant_id).
// ------------------------------------------------------------------
export function whatsAppConfigPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'whatsapp.config',
    requestId: undefined,
  };
}

/** Public (non-secret) shape of the WhatsApp channel configuration. */
export interface WhatsAppPublicConfig {
  businessAccountId?: string;
  phoneNumberId?: string;
  environment?: string;
  webhookUrl?: string;
  enabled: boolean;
  features: {
    aiShopping: boolean;
    imageSearch: boolean;
    voiceShopping: boolean;
  };
  paymentProviders: string[];
  supportedCountries: string[];
  supportedCurrencies: string[];
  templates: Record<string, string>;
  paymentLinkTtlSeconds: number;
}

/** Full config including secrets, used ONLY server-side. */
export interface WhatsAppFullConfig extends WhatsAppPublicConfig {
  accessToken?: string;
  appSecret?: string;
  verifyToken?: string;
}

const DEFAULT_CONFIG: WhatsAppPublicConfig = {
  enabled: false,
  environment: 'sandbox',
  features: { aiShopping: true, imageSearch: true, voiceShopping: true },
  paymentProviders: ['PAYSTACK', 'FLUTTERWAVE', 'STRIPE', 'BANK_TRANSFER', 'WALLET'],
  supportedCountries: ['NG'],
  supportedCurrencies: ['NGN'],
  templates: {},
  paymentLinkTtlSeconds: 900,
};

export interface SaveWhatsAppConfigInput {
  businessAccountId?: string;
  phoneNumberId?: string;
  environment?: string;
  webhookUrl?: string;
  enabled?: boolean;
  features?: Partial<WhatsAppPublicConfig['features']>;
  paymentProviders?: string[];
  supportedCountries?: string[];
  supportedCurrencies?: string[];
  templates?: Record<string, string>;
  paymentLinkTtlSeconds?: number;
  // Secrets (stored separately via SecretEntry; never returned).
  accessToken?: string;
  appSecret?: string;
  verifyToken?: string;
}

async function getChannel() {
  // Module 47 — unique WhatsApp channel catalog (name is the credential).
  return withTenantContext(whatsAppConfigPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.omnichannelChannel.findUnique({ where: { name: WHATSAPP_CHANNEL_NAME } });
  });
}

/** Read the public (secret-free) WhatsApp config. Safe to expose to admins. */
export async function getWhatsAppPublicConfig(): Promise<WhatsAppPublicConfig> {
  const channel = await getChannel();
  if (!channel) return { ...DEFAULT_CONFIG };
  const cfg = (channel.config ?? {}) as Record<string, any>;
  const features = (cfg[WHATSAPP_CONFIG_KEYS.features] ?? {}) as Record<string, any>;
  return {
    businessAccountId: cfg[WHATSAPP_CONFIG_KEYS.businessAccountId],
    phoneNumberId: cfg[WHATSAPP_CONFIG_KEYS.phoneNumberId],
    environment: cfg[WHATSAPP_CONFIG_KEYS.environment] ?? DEFAULT_CONFIG.environment,
    webhookUrl: cfg[WHATSAPP_CONFIG_KEYS.webhookUrl],
    enabled: channel.is_active,
    features: {
      aiShopping: features.aiShopping ?? DEFAULT_CONFIG.features.aiShopping,
      imageSearch: features.imageSearch ?? DEFAULT_CONFIG.features.imageSearch,
      voiceShopping: features.voiceShopping ?? DEFAULT_CONFIG.features.voiceShopping,
    },
    paymentProviders: cfg[WHATSAPP_CONFIG_KEYS.paymentProviders] ?? DEFAULT_CONFIG.paymentProviders,
    supportedCountries: cfg[WHATSAPP_CONFIG_KEYS.supportedCountries] ?? DEFAULT_CONFIG.supportedCountries,
    supportedCurrencies: cfg[WHATSAPP_CONFIG_KEYS.supportedCurrencies] ?? DEFAULT_CONFIG.supportedCurrencies,
    templates: cfg[WHATSAPP_CONFIG_KEYS.templates] ?? {},
    paymentLinkTtlSeconds: cfg[WHATSAPP_CONFIG_KEYS.paymentLinkTtlSeconds] ?? DEFAULT_CONFIG.paymentLinkTtlSeconds,
  };
}

/** Read full config including secrets — server-side only (internal services). */
export async function getWhatsAppFullConfig(): Promise<WhatsAppFullConfig> {
  // Intentionally NOT wrapped in withTenantContext: secret_entries is
  // platform-global (no tenant_id). Channel read goes through getChannel.
  const pub = await getWhatsAppPublicConfig();
  const secrets = await prisma.secretEntry.findMany({
    where: { key: { in: Object.values(WHATSAPP_SECRET_KEYS) }, is_active: true },
  });
  const map = new Map(secrets.map((s) => [s.key, s]));
  const accessEntry = map.get(WHATSAPP_SECRET_KEYS.accessToken);
  const appSecretEntry = map.get(WHATSAPP_SECRET_KEYS.appSecret);
  const verifyEntry = map.get(WHATSAPP_SECRET_KEYS.verifyToken);
  const { decryptSecret } = await import('../secretsKeyManagement.service.js');
  const masterKey = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET ?? 'wmpc-master-key';
  const accessToken = accessEntry ? decryptSecret(accessEntry.encrypted_value, masterKey) : undefined;
  const appSecret = appSecretEntry ? decryptSecret(appSecretEntry.encrypted_value, masterKey) : undefined;
  const verifyToken = verifyEntry ? decryptSecret(verifyEntry.encrypted_value, masterKey) : undefined;
  return { ...pub, accessToken, appSecret, verifyToken };
}

/** Store an encrypted secret via the existing secrets-management service. */
async function storeSecretIfProvided(key: string, value: string | undefined) {
  if (!value) return;
  const { storeSecret } = await import('../secretsKeyManagement.service.js');
  const masterKey = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET ?? 'wmpc-master-key';
  await storeSecret(key, value, masterKey, {
    category: 'api',
    description: `WhatsApp Business Cloud API credential (${key})`,
  });
}

/**
 * Save WhatsApp channel configuration. `actorId` is the Super Admin/Admin user
 * performing the change — every change is audited.
 */
export async function saveWhatsAppConfig(input: SaveWhatsAppConfigInput, actorId?: number): Promise<WhatsAppPublicConfig> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('whatsapp.whatsApp.config.service'), async (dbtx) => {
  const prisma = dbtx;

  // Persist secrets via the existing secret store (best-effort, then null them).
  await storeSecretIfProvided(WHATSAPP_SECRET_KEYS.accessToken, input.accessToken);
  await storeSecretIfProvided(WHATSAPP_SECRET_KEYS.appSecret, input.appSecret);
  await storeSecretIfProvided(WHATSAPP_SECRET_KEYS.verifyToken, input.verifyToken);

  const existing = await getChannel();
  const prev = (existing?.config ?? {}) as Record<string, any>;
  const prevFeatures = (prev[WHATSAPP_CONFIG_KEYS.features] ?? {}) as Record<string, any>;
  const nextFeatures = {
    aiShopping: input.features?.aiShopping ?? prevFeatures.aiShopping ?? DEFAULT_CONFIG.features.aiShopping,
    imageSearch: input.features?.imageSearch ?? prevFeatures.imageSearch ?? DEFAULT_CONFIG.features.imageSearch,
    voiceShopping: input.features?.voiceShopping ?? prevFeatures.voiceShopping ?? DEFAULT_CONFIG.features.voiceShopping,
  };
  const next: Record<string, any> = {
    ...prev,
    [WHATSAPP_CONFIG_KEYS.businessAccountId]: input.businessAccountId ?? prev[WHATSAPP_CONFIG_KEYS.businessAccountId],
    [WHATSAPP_CONFIG_KEYS.phoneNumberId]: input.phoneNumberId ?? prev[WHATSAPP_CONFIG_KEYS.phoneNumberId],
    [WHATSAPP_CONFIG_KEYS.environment]: input.environment ?? prev[WHATSAPP_CONFIG_KEYS.environment] ?? 'sandbox',
    [WHATSAPP_CONFIG_KEYS.webhookUrl]: input.webhookUrl ?? prev[WHATSAPP_CONFIG_KEYS.webhookUrl],
    [WHATSAPP_CONFIG_KEYS.features]: nextFeatures,
    [WHATSAPP_CONFIG_KEYS.paymentProviders]: input.paymentProviders ?? prev[WHATSAPP_CONFIG_KEYS.paymentProviders] ?? DEFAULT_CONFIG.paymentProviders,
    [WHATSAPP_CONFIG_KEYS.supportedCountries]: input.supportedCountries ?? prev[WHATSAPP_CONFIG_KEYS.supportedCountries] ?? DEFAULT_CONFIG.supportedCountries,
    [WHATSAPP_CONFIG_KEYS.supportedCurrencies]: input.supportedCurrencies ?? prev[WHATSAPP_CONFIG_KEYS.supportedCurrencies] ?? DEFAULT_CONFIG.supportedCurrencies,
    [WHATSAPP_CONFIG_KEYS.templates]: input.templates ?? prev[WHATSAPP_CONFIG_KEYS.templates] ?? {},
    [WHATSAPP_CONFIG_KEYS.paymentLinkTtlSeconds]: input.paymentLinkTtlSeconds ?? prev[WHATSAPP_CONFIG_KEYS.paymentLinkTtlSeconds] ?? DEFAULT_CONFIG.paymentLinkTtlSeconds,
  };

  const channel = existing
    ? await prisma.omnichannelChannel.update({ where: { id: existing.id }, data: { config: next as never, is_active: input.enabled ?? existing.is_active } })
    : await prisma.omnichannelChannel.create({ data: withTenantId({ name: WHATSAPP_CHANNEL_NAME, display_name: 'WhatsApp', config: next as never, is_active: input.enabled ?? false }) });

  // Audit every configuration change.
  await writeAuditLog({
    userId: actorId,
    actionType: 'WHATSAPP_CONFIG_UPDATE',
    entityType: 'omnichannel_channel',
    entityId: channel.id,
    metadata: { channel: WHATSAPP_CHANNEL_NAME, keysUpdated: Object.keys(next), enabled: channel.is_active },
  }).catch(() => null);

  return getWhatsAppPublicConfig();
  });}

/** Webhook health + delivery stats derived from existing WebhookInboundEvent. */
export async function whatsAppHealth(): Promise<{
  enabled: boolean;
  webhookUrl?: string;
  eventsReceived: number;
  signatureValid: number;
  signatureInvalid: number;
  processed: number;
  failed: number;
  lastEventAt?: string;
}> {
  const pub = await getWhatsAppPublicConfig();
  const { listWebhookEvents } = await import('../paymentIntentEngine.service.js');
  // listWebhookEvents requires a DB; guard for environments without one.
  let events: Array<{ status: string; signature_valid: boolean; created_at: Date }> = [];
  try {
    events = (await listWebhookEvents('whatsapp')) as unknown as Array<{ status: string; signature_valid: boolean; created_at: Date }>;
  } catch {
    events = [];
  }
  return {
    enabled: pub.enabled,
    webhookUrl: pub.webhookUrl,
    eventsReceived: events.length,
    signatureValid: events.filter((e) => e.signature_valid).length,
    signatureInvalid: events.filter((e) => !e.signature_valid).length,
    processed: events.filter((e) => e.status === 'PROCESSED').length,
    failed: events.filter((e) => e.status === 'FAILED' || e.status === 'DLQ').length,
    lastEventAt: events.length ? events[events.length - 1].created_at.toISOString() : undefined,
  };
}

/** Enqueue an audit log row (best-effort, non-fatal). */
export async function writeAuditLog(input: {
  userId?: number;
  role?: string;
  actionType: string;
  entityType: string;
  entityId?: number;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('whatsapp.whatsApp.config.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.auditLog.create({
    data: withTenantId({
      user_id: input.userId ?? undefined,
      role: input.role,
      action_type: input.actionType,
      entity_type: input.entityType,
      entity_id: input.entityId ?? undefined,
      metadata: input.metadata ? JSON.parse(JSON.stringify(input.metadata)) : undefined,
      ip_address: input.ipAddress,
    }),
  });
  });}

/** Validate that WhatsApp commerce is enabled before processing. */
export async function assertWhatsAppEnabled(): Promise<WhatsAppFullConfig> {
  const cfg = await getWhatsAppFullConfig();
  if (!cfg.enabled) throw createError(423, 'WHATSAPP_DISABLED', 'WhatsApp commerce is disabled by Super Admin');
  return cfg;
}
