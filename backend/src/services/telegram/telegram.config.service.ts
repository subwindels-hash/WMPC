/**
 * WMPC Telegram Commerce Channel — central configuration.
 *
 * Config lives in the EXISTING WMPC systems (no new credential store):
 *   - Non-secret config   → `OmnichannelChannel` row (name='telegram').config
 *   - Credentials/secrets → `SecretEntry` via the existing secrets-management
 *                            service (AES-256 encrypted at rest).
 * Secrets are NEVER returned to clients, vendors, frontend, logs or Telegram
 * messages.
 */
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { TELEGRAM_CHANNEL_NAME, TELEGRAM_CONFIG_KEYS, TELEGRAM_SECRET_KEYS } from './telegram.constants.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Telegram channel config is a globally unique channel catalog
// (name='telegram'). secret_entries is platform-global (no tenant_id).
// ------------------------------------------------------------------
export function telegramConfigPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'telegram.config',
    requestId: undefined,
  };
}

/** Public (non-secret) shape of the Telegram channel configuration. */
export interface TelegramPublicConfig {
  botUsername?: string;
  botDisplayName?: string;
  environment?: string;
  webhookUrl?: string;
  miniAppUrl?: string;
  deepLinkBase?: string;
  enabled: boolean;
  features: {
    aiShopping: boolean;
    imageSearch: boolean;
    voiceShopping: boolean;
    miniApp: boolean;
    inlineSearch: boolean;
    checkout: boolean;
    notifications: boolean;
    promotions: boolean;
    vendorTools: boolean;
    aiCustomerCare: boolean;
  };
  paymentProviders: string[];
  supportedCountries: string[];
  supportedCurrencies: string[];
  templates: Record<string, string>;
  paymentLinkTtlSeconds: number;
  /** Whether bot token is configured (never the token itself). */
  hasBotToken: boolean;
  /** Whether webhook secret is configured. */
  hasWebhookSecret: boolean;
}

/** Full config including secrets, used ONLY server-side. */
export interface TelegramFullConfig extends Omit<TelegramPublicConfig, 'hasBotToken' | 'hasWebhookSecret'> {
  botToken?: string;
  webhookSecret?: string;
}

const DEFAULT_FEATURES: TelegramPublicConfig['features'] = {
  aiShopping: true,
  imageSearch: true,
  voiceShopping: true,
  miniApp: true,
  inlineSearch: true,
  checkout: true,
  notifications: true,
  promotions: true,
  vendorTools: true,
  aiCustomerCare: true,
};

const DEFAULT_CONFIG: Omit<TelegramPublicConfig, 'hasBotToken' | 'hasWebhookSecret'> = {
  enabled: false,
  environment: 'sandbox',
  botDisplayName: 'WINDELS Marketplace Community',
  features: { ...DEFAULT_FEATURES },
  paymentProviders: ['PAYSTACK', 'FLUTTERWAVE', 'STRIPE', 'BANK_TRANSFER', 'WALLET'],
  supportedCountries: ['NG'],
  supportedCurrencies: ['NGN'],
  templates: {},
  paymentLinkTtlSeconds: 900,
};

export interface SaveTelegramConfigInput {
  botUsername?: string;
  botDisplayName?: string;
  environment?: string;
  webhookUrl?: string;
  miniAppUrl?: string;
  deepLinkBase?: string;
  enabled?: boolean;
  features?: Partial<TelegramPublicConfig['features']>;
  paymentProviders?: string[];
  supportedCountries?: string[];
  supportedCurrencies?: string[];
  templates?: Record<string, string>;
  paymentLinkTtlSeconds?: number;
  // Secrets (stored separately via SecretEntry; never returned).
  botToken?: string;
  webhookSecret?: string;
}

async function getChannel() {
  return withTenantContext(telegramConfigPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.omnichannelChannel.findUnique({ where: { name: TELEGRAM_CHANNEL_NAME } });
  });
}

async function secretPresence(): Promise<{ hasBotToken: boolean; hasWebhookSecret: boolean }> {
  const secrets = await prisma.secretEntry.findMany({
    where: { key: { in: Object.values(TELEGRAM_SECRET_KEYS) }, is_active: true },
    select: { key: true },
  });
  const keys = new Set(secrets.map((s) => s.key));
  return {
    hasBotToken: keys.has(TELEGRAM_SECRET_KEYS.botToken),
    hasWebhookSecret: keys.has(TELEGRAM_SECRET_KEYS.webhookSecret),
  };
}

/** Read the public (secret-free) Telegram config. Safe to expose to admins. */
export async function getTelegramPublicConfig(): Promise<TelegramPublicConfig> {
  const channel = await getChannel();
  const presence = await secretPresence().catch(() => ({ hasBotToken: false, hasWebhookSecret: false }));
  if (!channel) {
    return { ...DEFAULT_CONFIG, features: { ...DEFAULT_FEATURES }, ...presence };
  }
  const cfg = (channel.config ?? {}) as Record<string, any>;
  const features = (cfg[TELEGRAM_CONFIG_KEYS.features] ?? {}) as Record<string, any>;
  return {
    botUsername: cfg[TELEGRAM_CONFIG_KEYS.botUsername],
    botDisplayName: cfg[TELEGRAM_CONFIG_KEYS.botDisplayName] ?? DEFAULT_CONFIG.botDisplayName,
    environment: cfg[TELEGRAM_CONFIG_KEYS.environment] ?? DEFAULT_CONFIG.environment,
    webhookUrl: cfg[TELEGRAM_CONFIG_KEYS.webhookUrl],
    miniAppUrl: cfg[TELEGRAM_CONFIG_KEYS.miniAppUrl],
    deepLinkBase: cfg[TELEGRAM_CONFIG_KEYS.deepLinkBase],
    enabled: channel.is_active,
    features: {
      aiShopping: features.aiShopping ?? DEFAULT_FEATURES.aiShopping,
      imageSearch: features.imageSearch ?? DEFAULT_FEATURES.imageSearch,
      voiceShopping: features.voiceShopping ?? DEFAULT_FEATURES.voiceShopping,
      miniApp: features.miniApp ?? DEFAULT_FEATURES.miniApp,
      inlineSearch: features.inlineSearch ?? DEFAULT_FEATURES.inlineSearch,
      checkout: features.checkout ?? DEFAULT_FEATURES.checkout,
      notifications: features.notifications ?? DEFAULT_FEATURES.notifications,
      promotions: features.promotions ?? DEFAULT_FEATURES.promotions,
      vendorTools: features.vendorTools ?? DEFAULT_FEATURES.vendorTools,
      aiCustomerCare: features.aiCustomerCare ?? DEFAULT_FEATURES.aiCustomerCare,
    },
    paymentProviders: cfg[TELEGRAM_CONFIG_KEYS.paymentProviders] ?? DEFAULT_CONFIG.paymentProviders,
    supportedCountries: cfg[TELEGRAM_CONFIG_KEYS.supportedCountries] ?? DEFAULT_CONFIG.supportedCountries,
    supportedCurrencies: cfg[TELEGRAM_CONFIG_KEYS.supportedCurrencies] ?? DEFAULT_CONFIG.supportedCurrencies,
    templates: cfg[TELEGRAM_CONFIG_KEYS.templates] ?? {},
    paymentLinkTtlSeconds: cfg[TELEGRAM_CONFIG_KEYS.paymentLinkTtlSeconds] ?? DEFAULT_CONFIG.paymentLinkTtlSeconds,
    ...presence,
  };
}

/** Read full config including secrets — server-side only (internal services). */
export async function getTelegramFullConfig(): Promise<TelegramFullConfig> {
  const pub = await getTelegramPublicConfig();
  const { hasBotToken: _a, hasWebhookSecret: _b, ...rest } = pub;
  const secrets = await prisma.secretEntry.findMany({
    where: { key: { in: Object.values(TELEGRAM_SECRET_KEYS) }, is_active: true },
  });
  const map = new Map(secrets.map((s) => [s.key, s]));
  const botTokenEntry = map.get(TELEGRAM_SECRET_KEYS.botToken);
  const webhookSecretEntry = map.get(TELEGRAM_SECRET_KEYS.webhookSecret);
  const { decryptSecret } = await import('../secretsKeyManagement.service.js');
  const masterKey = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET ?? 'wmpc-master-key';
  const botToken = botTokenEntry ? decryptSecret(botTokenEntry.encrypted_value, masterKey) : undefined;
  const webhookSecret = webhookSecretEntry ? decryptSecret(webhookSecretEntry.encrypted_value, masterKey) : undefined;
  return { ...rest, botToken, webhookSecret };
}

/** Store an encrypted secret via the existing secrets-management service. */
async function storeSecretIfProvided(key: string, value: string | undefined) {
  if (!value) return;
  const { storeSecret } = await import('../secretsKeyManagement.service.js');
  const masterKey = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET ?? 'wmpc-master-key';
  await storeSecret(key, value, masterKey, {
    category: 'api',
    description: `Telegram Bot API credential (${key})`,
  });
}

/**
 * Save Telegram channel configuration. `actorId` is the Super Admin/Admin user
 * performing the change — every change is audited.
 */
export async function saveTelegramConfig(input: SaveTelegramConfigInput, actorId?: number): Promise<TelegramPublicConfig> {
  return withTenantContext(getServiceContext('telegram.telegram.config.service'), async (dbtx) => {
    const prisma = dbtx;

    await storeSecretIfProvided(TELEGRAM_SECRET_KEYS.botToken, input.botToken);
    await storeSecretIfProvided(TELEGRAM_SECRET_KEYS.webhookSecret, input.webhookSecret);

    const existing = await getChannel();
    const prev = (existing?.config ?? {}) as Record<string, any>;
    const prevFeatures = (prev[TELEGRAM_CONFIG_KEYS.features] ?? {}) as Record<string, any>;
    const nextFeatures = {
      aiShopping: input.features?.aiShopping ?? prevFeatures.aiShopping ?? DEFAULT_FEATURES.aiShopping,
      imageSearch: input.features?.imageSearch ?? prevFeatures.imageSearch ?? DEFAULT_FEATURES.imageSearch,
      voiceShopping: input.features?.voiceShopping ?? prevFeatures.voiceShopping ?? DEFAULT_FEATURES.voiceShopping,
      miniApp: input.features?.miniApp ?? prevFeatures.miniApp ?? DEFAULT_FEATURES.miniApp,
      inlineSearch: input.features?.inlineSearch ?? prevFeatures.inlineSearch ?? DEFAULT_FEATURES.inlineSearch,
      checkout: input.features?.checkout ?? prevFeatures.checkout ?? DEFAULT_FEATURES.checkout,
      notifications: input.features?.notifications ?? prevFeatures.notifications ?? DEFAULT_FEATURES.notifications,
      promotions: input.features?.promotions ?? prevFeatures.promotions ?? DEFAULT_FEATURES.promotions,
      vendorTools: input.features?.vendorTools ?? prevFeatures.vendorTools ?? DEFAULT_FEATURES.vendorTools,
      aiCustomerCare: input.features?.aiCustomerCare ?? prevFeatures.aiCustomerCare ?? DEFAULT_FEATURES.aiCustomerCare,
    };
    const next: Record<string, any> = {
      ...prev,
      [TELEGRAM_CONFIG_KEYS.botUsername]: input.botUsername ?? prev[TELEGRAM_CONFIG_KEYS.botUsername],
      [TELEGRAM_CONFIG_KEYS.botDisplayName]: input.botDisplayName ?? prev[TELEGRAM_CONFIG_KEYS.botDisplayName] ?? DEFAULT_CONFIG.botDisplayName,
      [TELEGRAM_CONFIG_KEYS.environment]: input.environment ?? prev[TELEGRAM_CONFIG_KEYS.environment] ?? 'sandbox',
      [TELEGRAM_CONFIG_KEYS.webhookUrl]: input.webhookUrl ?? prev[TELEGRAM_CONFIG_KEYS.webhookUrl],
      [TELEGRAM_CONFIG_KEYS.miniAppUrl]: input.miniAppUrl ?? prev[TELEGRAM_CONFIG_KEYS.miniAppUrl],
      [TELEGRAM_CONFIG_KEYS.deepLinkBase]: input.deepLinkBase ?? prev[TELEGRAM_CONFIG_KEYS.deepLinkBase],
      [TELEGRAM_CONFIG_KEYS.features]: nextFeatures,
      [TELEGRAM_CONFIG_KEYS.paymentProviders]: input.paymentProviders ?? prev[TELEGRAM_CONFIG_KEYS.paymentProviders] ?? DEFAULT_CONFIG.paymentProviders,
      [TELEGRAM_CONFIG_KEYS.supportedCountries]: input.supportedCountries ?? prev[TELEGRAM_CONFIG_KEYS.supportedCountries] ?? DEFAULT_CONFIG.supportedCountries,
      [TELEGRAM_CONFIG_KEYS.supportedCurrencies]: input.supportedCurrencies ?? prev[TELEGRAM_CONFIG_KEYS.supportedCurrencies] ?? DEFAULT_CONFIG.supportedCurrencies,
      [TELEGRAM_CONFIG_KEYS.templates]: input.templates ?? prev[TELEGRAM_CONFIG_KEYS.templates] ?? {},
      [TELEGRAM_CONFIG_KEYS.paymentLinkTtlSeconds]:
        input.paymentLinkTtlSeconds ?? prev[TELEGRAM_CONFIG_KEYS.paymentLinkTtlSeconds] ?? DEFAULT_CONFIG.paymentLinkTtlSeconds,
    };

    const channel = existing
      ? await prisma.omnichannelChannel.update({
          where: { id: existing.id },
          data: { config: next as never, is_active: input.enabled ?? existing.is_active },
        })
      : await prisma.omnichannelChannel.create({
          data: withTenantId({
            name: TELEGRAM_CHANNEL_NAME,
            display_name: 'Telegram',
            config: next as never,
            is_active: input.enabled ?? false,
          }),
        });

    await writeAuditLog({
      userId: actorId,
      actionType: 'TELEGRAM_CONFIG_UPDATE',
      entityType: 'omnichannel_channel',
      entityId: channel.id,
      metadata: {
        channel: TELEGRAM_CHANNEL_NAME,
        keysUpdated: Object.keys(next),
        enabled: channel.is_active,
        secretsUpdated: {
          botToken: Boolean(input.botToken),
          webhookSecret: Boolean(input.webhookSecret),
        },
      },
    }).catch(() => null);

    return getTelegramPublicConfig();
  });
}

/** Disconnect Telegram bot (disable channel; secrets remain encrypted until rotated). */
export async function disconnectTelegramBot(actorId?: number): Promise<TelegramPublicConfig> {
  return saveTelegramConfig({ enabled: false }, actorId);
}

/** Webhook health + delivery stats derived from existing WebhookInboundEvent. */
export async function telegramHealth(): Promise<{
  enabled: boolean;
  webhookUrl?: string;
  botUsername?: string;
  hasBotToken: boolean;
  hasWebhookSecret: boolean;
  eventsReceived: number;
  signatureValid: number;
  signatureInvalid: number;
  processed: number;
  failed: number;
  lastEventAt?: string;
}> {
  const pub = await getTelegramPublicConfig();
  const { listWebhookEvents } = await import('../paymentIntentEngine.service.js');
  let events: Array<{ status: string; signature_valid: boolean; created_at: Date }> = [];
  try {
    events = (await listWebhookEvents('telegram')) as unknown as Array<{
      status: string;
      signature_valid: boolean;
      created_at: Date;
    }>;
  } catch {
    events = [];
  }
  return {
    enabled: pub.enabled,
    webhookUrl: pub.webhookUrl,
    botUsername: pub.botUsername,
    hasBotToken: pub.hasBotToken,
    hasWebhookSecret: pub.hasWebhookSecret,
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
  return withTenantContext(getServiceContext('telegram.telegram.config.service'), async (dbtx) => {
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
  });
}

/** Validate that Telegram commerce is enabled before processing. */
export async function assertTelegramEnabled(): Promise<TelegramFullConfig> {
  const cfg = await getTelegramFullConfig();
  if (!cfg.enabled) throw createError(423, 'TELEGRAM_DISABLED', 'Telegram commerce is disabled by Super Admin');
  return cfg;
}
