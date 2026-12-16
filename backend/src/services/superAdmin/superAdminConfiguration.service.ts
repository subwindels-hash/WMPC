// ============================================================
// Super Admin configuration service
//
// The engine behind `/dashboard/super-admin/configuration`: one overview of
// every external API the platform calls, with the credential state each
// integration actually has, plus the platform-wide settings the placeholder
// card promised.
//
// Two rules keep this honest:
//
// 1. No second implementation of anything. Reads go through each module's
//    own public-config getter and writes through its own saver, so the URL/phone
//    /SID validation, the `enabled`-needs-credentials check, the sandbox
//    branches and the encryption stay in exactly one place. The hub adds no
//    rules of its own beyond "only the fields this registry declares get through".
// 2. A secret never leaves. The vault is write-only by design (that is how
//    SMM provider keys already behave): the hub returns presence, activation,
//    rotation state and the last four characters, and it strips `clientId`/
//    `clientSecret` from modules whose loader returns them in plaintext.
//
// Reads use `Promise.allSettled` per integration: one module throwing must not
// blank the whole screen, because a screen that lies about state is worse than a
// screen with a visible gap.
// ============================================================

import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import {
  describeSecrets,
  secretsMasterKey,
  storeSecret,
  removeSecret,
  setActiveSecret,
} from '../secretsKeyManagement.service.js';
import * as platformSettings from '../platformSetting.service.js';
import {
  API_INTEGRATIONS,
  EDITABLE_PLATFORM_SETTINGS,
  findIntegration,
  summariseIntegration,
  vaultKeysFor,
  type ApiIntegrationDescriptor,
  type ConfigField,
  type IntegrationStatus,
} from './superAdminConfiguration.registry.js';

const prisma = new PrismaClient(prismaClientOptions());

/**
 * Each integration names the module that owns its config. Dynamic imports keep
 * this file free of the providers' own dependency trees (and mirror how
 * nigerianService.controller already reaches these modules).
 *
 * Accessors normalise the two argument orders in this codebase — the Nigerian
 * provider savers take `(actorId, input)`, the social bridges take
 * `(input, actorId?)`.
 */
interface ModuleAccessor {
  getPublic?: () => Promise<Record<string, unknown> | null>;
  save?: (actorId: number, input: Record<string, unknown>) => Promise<unknown>;
}

const ACCESSORS: Record<string, ModuleAccessor> = {
  twilio: {
    getPublic: async () => asRecord(await (await import('../nigeria-providers/twilio.config.js')).getTwilioPublicConfig()),
    save: async (actorId, input) => (await import('../nigeria-providers/twilio.config.js')).saveTwilioConfig(actorId, input as never),
  },
  vonage: {
    getPublic: async () => asRecord(await (await import('../nigeria-providers/vonage.config.js')).getVonagePublicConfig()),
    save: async (actorId, input) => (await import('../nigeria-providers/vonage.config.js')).saveVonageConfig(actorId, input as never),
  },
  vtpass: {
    getPublic: async () => asRecord(await (await import('../nigeria-providers/vtpass.config.js')).getVtpassPublicConfig()),
    save: async (actorId, input) => (await import('../nigeria-providers/vtpass.config.js')).saveVtpassConfig(actorId, input as never),
  },
  airalo: {
    getPublic: async () => asRecord(await (await import('../nigeria-providers/airalo.config.js')).getAiraloPublicConfig()),
    save: async (actorId, input) => (await import('../nigeria-providers/airalo.config.js')).saveAiraloConfig(actorId, input as never),
  },
  truphone: {
    getPublic: async () => asRecord(await (await import('../nigeria-providers/truphone.config.js')).getTruphonePublicConfig()),
    save: async (actorId, input) => (await import('../nigeria-providers/truphone.config.js')).saveTruphoneConfig(actorId, input as never),
  },
  // reloadly/gds: their loaders return the pair in plaintext, so the accessor
  // reduces them to the booleans the UI needs before anything else sees it.
  reloadly: {
    getPublic: async () => maskPair(await (await import('../nigeria-providers/reloadly.config.js')).loadConfig()),
    save: async (actorId, input) => (await import('../nigeria-providers/reloadly.config.js')).saveConfig(actorId, input),
  },
  gds: {
    getPublic: async () => maskPair(await (await import('../nigeria-providers/gds.config.js')).loadConfig()),
    save: async (actorId, input) => (await import('../nigeria-providers/gds.config.js')).saveConfig(actorId, input),
  },
  herosms: {
    getPublic: async () => asRecord(await (await import('../nigeria-providers/herosms.config.js')).getHerosmsPublicConfig()),
    save: async (actorId, input) => (await import('../nigeria-providers/herosms.config.js')).saveHerosmsConfig(actorId, input as never),
  },
  whatsapp: {
    getPublic: async () => asRecord(await (await import('../whatsapp/whatsApp.config.service.js')).getWhatsAppPublicConfig()),
    save: async (actorId, input) => (await import('../whatsapp/whatsApp.config.service.js')).saveWhatsAppConfig(input as never, actorId),
  },
  telegram: {
    getPublic: async () => asRecord(await (await import('../telegram/telegram.config.service.js')).getTelegramPublicConfig()),
    save: async (actorId, input) => (await import('../telegram/telegram.config.service.js')).saveTelegramConfig(input as never, actorId),
  },
  'fx_rates': {
    getPublic: async () => {
      const { getPricingConfig } = await import('../listingPricing.service.js');
      const { providerCredentialStatus } = await import('../fxRateSync.service.js');
      const config = await getPricingConfig();
      return {
        provider: config.provider,
        refreshMinutes: config.refreshMinutes,
        maxRateAgeMinutes: config.maxRateAgeMinutes,
        providerCredential: await providerCredentialStatus(),
      };
    },
    save: async (actorId, input) => {
      const { updatePricingConfig } = await import('../listingPricing.service.js');
      const { saveProviderApiKey } = await import('../fxRateSync.service.js');
      const { apiKey, ...policy } = input as { apiKey?: string } & Record<string, unknown>;
      if (typeof apiKey === 'string' && apiKey.trim()) await saveProviderApiKey(apiKey.trim());
      await updatePricingConfig(
        {
          provider: policy.provider != null ? String(policy.provider) : undefined,
          refreshMinutes: policy.refreshMinutes != null ? Number(policy.refreshMinutes) : undefined,
          maxRateAgeMinutes: policy.maxRateAgeMinutes != null ? Number(policy.maxRateAgeMinutes) : undefined,
        },
        actorId,
      );
    },
  },
  // paystack / flutterwave / search / smm_panels have no module saver here: the
  // first three are environment-supplied, and SMM panel keys are per-provider.
};

export interface ConfigurationOverview {
  vault: {
    /** Whether a master key can be resolved at all — nothing works without it. */
    keyConfigured: boolean;
    /** Which variable resolved, never its value. */
    keySource: 'SECRETS_MASTER_KEY' | 'JWT_ACCESS_SECRET' | null;
  };
  generatedAt: string;
  integrations: IntegrationStatus[];
  settings: Array<{
    key: string;
    label: string;
    category: string;
    help: string;
    value: Record<string, unknown> | null;
    stored: boolean;
    updatedAt: string | null;
  }>;
  /** Vault rows that exist but are not named by the registry, so nothing is invisible. */
  unmanagedSecrets: Array<{ key: string; category: string; isActive: boolean; rotationDue: boolean; masked: string | null }>;
  summary: {
    total: number;
    ready: number;
    incomplete: number;
    disabled: number;
    storedUnusable: number;
    environmentOnly: number;
    /** Modules whose own loader threw — reported, not hidden. */
    unavailable: string[];
  };
}

/**
 * The whole screen in one call. Every read is either a module getter or a
 * metadata-only vault query, so this is safe to hit on page load and cannot
 * return a secret.
 */
export async function getConfigurationOverview(): Promise<ConfigurationOverview> {
  const keySource = masterKeySource();
  const descriptors: ApiIntegrationDescriptor[] = [...API_INTEGRATIONS];
  const smmDescriptors = await smmPanelDescriptors().catch(() => [] as ApiIntegrationDescriptor[]);
  const smmIndex = descriptors.findIndex((d) => d.id === 'smm_panels');
  // One synthetic descriptor per panel: the provider list is data, not code.
  if (smmIndex >= 0 && smmDescriptors.length) {
    descriptors.splice(smmIndex, 1, ...smmDescriptors);
  } else if (smmIndex >= 0) {
    descriptors.splice(smmIndex, 1);
  }

  const everyKey = new Set<string>();
  for (const descriptor of descriptors) for (const key of vaultKeysFor(descriptor)) everyKey.add(key);
  const secrets = await describeSecrets([...everyKey]).catch(() => new Map());

  const integrations = await Promise.all(
    descriptors.map(async (descriptor): Promise<IntegrationStatus> => {
      const accessor = ACCESSORS[descriptor.id];
      let publicConfig: Record<string, unknown> | null = null;
      if (accessor?.getPublic) {
        try {
          publicConfig = await accessor.getPublic();
        } catch {
          // A provider module can fail on its own (bad stored JSON, a dependent
          // table missing). Report it as unknown instead of answering for it.
          publicConfig = null;
        }
      }
      const status = summariseIntegration(descriptor, { publicConfig, secrets, env: process.env });
      if (accessor?.getPublic && !publicConfig) {
        status.notes.unshift('This service could not be read right now; its state above is what the vault alone shows.');
        status.summaryUntracked = true;
      }
      return status;
    })
  );

  const stored = await platformSettings.getAllSettings().catch(() => []);
  const byKey = new Map(stored.map((row) => [row.key, row]));
  const settings = EDITABLE_PLATFORM_SETTINGS.map((descriptor) => {
    const row = byKey.get(descriptor.key);
    return {
      key: descriptor.key,
      label: descriptor.label,
      category: descriptor.category,
      help: descriptor.help,
      value: (row?.value as Record<string, unknown>) ?? null,
      stored: Boolean(row),
      updatedAt: row?.updated_at ? new Date(row.updated_at).toISOString() : null,
    };
  });

  const managedKeys = new Set(everyKey);
  const unmanagedRows = [...secrets.entries()]
    .filter(([key]) => !managedKeys.has(key))
    .map(([key, row]) => ({
      key,
      category: row.category,
      isActive: row.isActive,
      rotationDue: row.rotationDue,
      masked: row.masked,
    }));

  const summary = {
    total: integrations.length,
    ready: integrations.filter((i) => i.state === 'ready').length,
    incomplete: integrations.filter((i) => i.state === 'incomplete').length,
    disabled: integrations.filter((i) => i.state === 'disabled').length,
    storedUnusable: integrations.filter((i) => i.state === 'stored_unusable').length,
    environmentOnly: integrations.filter((i) => i.state === 'environment_only').length,
    unavailable: integrations.filter((i) => (i as IntegrationStatus & { summaryUntracked?: boolean }).summaryUntracked).map((i) => i.id),
  };

  return {
    vault: { keyConfigured: keySource !== null, keySource },
    generatedAt: new Date().toISOString(),
    integrations,
    settings,
    unmanagedSecrets: unmanagedRows,
    summary,
  };
}

/**
 * Save one integration's public fields and/or credentials. The body is filtered
 * to the registry's declared fields, so this endpoint cannot be used to write
 * arbitrary keys into a provider's settings row; the module then applies its own
 * validation (E.164 numbers, MG/VA SIDs, public HTTPS URLs, sandbox branches,
 * "credentials required before enabling").
 */
export async function saveIntegrationConfig(
  actorId: number,
  integrationId: string,
  input: { config?: Record<string, unknown>; credentials?: Record<string, string> }
): Promise<{ integration: IntegrationStatus; saved: string[] }> {
  const descriptor = findIntegration(integrationId);
  if (!descriptor) throw createError(404, 'INTEGRATION_NOT_FOUND', `No integration is registered as ${integrationId}`);
  const accessor = ACCESSORS[integrationId];
  if (!accessor?.save) {
    throw createError(
      405,
      'INTEGRATION_NOT_CONFIGURABLE',
      descriptor.credentials.every((c) => c.source === 'env')
        ? `${descriptor.label} is configured by the deployment environment (${descriptor.credentials.map((c) => c.envVar).filter(Boolean).join(', ')}), not by an admin setting. Change the environment or move the value into the vault and route the consumer to it.`
        : `${descriptor.label} is configured from its own admin screen, which keeps its validation in one place.`
    );
  }

  const payload: Record<string, unknown> = {
    ...pickConfigFields(descriptor, input.config ?? {}),
    ...pickCredentialFields(descriptor, input.credentials ?? {}),
  };
  if (Object.keys(payload).length === 0) {
    throw createError(400, 'NOTHING_TO_SAVE', 'Send at least one field or credential to change');
  }

  const saved = Object.keys(payload);
  await accessor.save(actorId, payload);
  await recordAdminAudit(actorId, 'super_admin_integration_config_update', 'api_integration', null, {
    integration: integrationId,
    // Field *names* only. Never the values, never a credential, not even masked:
    // the audit log is read by more people than this screen is. `entity_id` is an
    // Int column, so the id lives in metadata rather than in that slot.
    fields: saved,
  });

  const publicConfig = await readPublic(integrationId);
  const secrets = await describeSecrets(vaultKeysFor(descriptor));
  return { integration: summariseIntegration(descriptor, { publicConfig, secrets, env: process.env }), saved };
}

/** Store or replace one vault entry. Values are encrypted here and never returned. */
export async function putSecret(
  actorId: number,
  key: string,
  value: string,
  meta?: { description?: string; category?: string; rotationDays?: number }
) {
  assertSecretKey(key);
  if (!value || !value.trim()) throw createError(400, 'EMPTY_SECRET', 'A secret value cannot be empty — deactivate the entry instead of blanking it');
  // secretsMasterKey() fails closed, so a misconfigured vault never encrypts with
  // a guessable constant and reports success.
  const masterKey = secretsMasterKey();
  await storeSecret(key.trim(), value, masterKey, {
    description: meta?.description,
    // 'api' is the category the schema documents for integration credentials.
    category: meta?.category ?? 'api',
    rotationDays: meta?.rotationDays,
  });
  await recordAdminAudit(actorId, 'super_admin_secret_store', 'secret_entry', null, { key: key.trim(), category: meta?.category ?? 'api' });
  const described = await describeSecrets([key.trim()]);
  return described.get(key.trim()) ?? { key: key.trim(), stored: true };
}

export async function retireSecret(actorId: number, key: string, opts: { hard?: boolean } = {}) {
  assertSecretKey(key);
  const result = await removeSecret(key, opts);
  await recordAdminAudit(actorId, opts.hard ? 'super_admin_secret_delete' : 'super_admin_secret_deactivate', 'secret_entry', null, {
    key,
    hard: Boolean(opts.hard),
  });
  return result;
}

export async function reactivateSecret(actorId: number, key: string, isActive: boolean) {
  assertSecretKey(key);
  const result = await setActiveSecret(key, isActive);
  await recordAdminAudit(actorId, 'super_admin_secret_activate', 'secret_entry', null, { key, isActive });
  return result;
}

/** Write one platform setting through the settings service (which enforces object values). */
export async function putPlatformSetting(actorId: number, key: string, value: unknown, category?: string) {
  if (!EDITABLE_PLATFORM_SETTINGS.some((s) => s.key === key)) {
    throw createError(
      400,
      'SETTING_NOT_EDITABLE',
      `${key} is not managed from this screen. Provider-specific settings belong to their own module, which owns their validation.`
    );
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw createError(400, 'INVALID_VALUE', 'Setting value must be a JSON object');
  }
  const descriptor = EDITABLE_PLATFORM_SETTINGS.find((s) => s.key === key)!;
  const row = await platformSettings.upsertSetting(actorId, key, value, category ?? descriptor.category);
  await recordAdminAudit(actorId, 'super_admin_platform_setting_update', 'platform_setting', null, { key, category: descriptor.category });
  return { key, value: row?.value ?? value, updatedAt: row?.updated_at ? new Date(row.updated_at).toISOString() : null };
}

// ---- internals -------------------------------------------------------------

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

/** Reduce a `{clientId, clientSecret, …}` loader result to non-secret facts. Exported for tests. */
export function maskPair(value: unknown): Record<string, unknown> | null {
  const record = asRecord(value);
  if (!record) return null;
  const { clientId, clientSecret, ...rest } = record;
  return {
    ...rest,
    hasClientId: Boolean(clientId),
    hasClientSecret: Boolean(clientSecret),
    // `configured` in these modules means "both present"; keep that meaning even
    // though the values themselves are gone from this object.
    configured: record.configured === true || (Boolean(clientId) && Boolean(clientSecret)),
  };
}

async function readPublic(integrationId: string): Promise<Record<string, unknown> | null> {
  const accessor = ACCESSORS[integrationId];
  if (!accessor?.getPublic) return null;
  try {
    return await accessor.getPublic();
  } catch {
    return null;
  }
}

/** Keep only declared config fields, coerced by kind, dropping blanks. */
export function pickConfigFields(descriptor: ApiIntegrationDescriptor, body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const byName = new Map<string, ConfigField>(descriptor.fields.map((f) => [f.name, f]));
  for (const [name, raw] of Object.entries(body ?? {})) {
    const field = byName.get(name);
    if (!field) {
      throw createError(400, 'UNKNOWN_CONFIG_FIELD', `${name} is not a setting this integration accepts here`);
    }
    if (raw === null || raw === '') continue;
    out[name] = coerce(field, raw);
  }
  return out;
}

/** Credentials: trimmed non-empty strings only; blank means "leave it alone". */
export function pickCredentialFields(descriptor: ApiIntegrationDescriptor, body: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  const allowed = new Set(descriptor.credentials.map((c) => c.name));
  for (const [name, raw] of Object.entries(body ?? {})) {
    if (!allowed.has(name)) {
      throw createError(400, 'UNKNOWN_CREDENTIAL', `${descriptor.label} has no credential named ${name}`);
    }
    if (typeof raw !== 'string' || !raw.trim()) continue;
    out[name] = raw.trim();
  }
  return out;
}

function coerce(field: ConfigField, raw: unknown): unknown {
  switch (field.kind) {
    case 'bool':
      return raw === true || raw === 'true' || raw === 1 || raw === '1';
    case 'number': {
      const value = Number(raw);
      if (!Number.isFinite(value)) throw createError(400, 'INVALID_CONFIG_FIELD', `${field.label} must be a number`);
      if (field.min != null && value < field.min) throw createError(400, 'INVALID_CONFIG_FIELD', `${field.label} must be at least ${field.min}`);
      if (field.max != null && value > field.max) throw createError(400, 'INVALID_CONFIG_FIELD', `${field.label} must be at most ${field.max}`);
      return value;
    }
    case 'select': {
      const value = String(raw).trim();
      if (field.options && !field.options.includes(value)) {
        throw createError(400, 'INVALID_CONFIG_FIELD', `${field.label} must be one of ${field.options.join(', ')}`);
      }
      return value;
    }
    case 'url': {
      const value = String(raw).trim();
      try {
        const parsed = new URL(value);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          throw createError(400, 'INVALID_CONFIG_FIELD', `${field.label} must be an http(s) URL`);
        }
      } catch (error) {
        if ((error as { code?: string })?.code) throw error;
        throw createError(400, 'INVALID_CONFIG_FIELD', `${field.label} must be a valid URL`);
      }
      return value;
    }
    case 'password':
      throw createError(400, 'INVALID_CONFIG_FIELD', `${field.label} must be sent as a credential, not a config field`);
    case 'text':
    default:
      return String(raw).trim();
  }
}

/**
 * Vault keys are dotted lowercase identifiers (`payment.paystack.secret_key`).
 * Enforcing the shape is not decoration: a typo'd key stores fine and is simply
 * never read, which is the worst kind of success.
 */
export function assertSecretKey(key: string): void {
  const trimmed = (key ?? '').trim();
  // Uppercase is allowed because SMM panel keys embed the provider code
  // verbatim (`smm.provider.SMMPANEL.api_key`), and codes are uppercase.
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{2,127}$/.test(trimmed) || !trimmed.includes('.')) {
    throw createError(
      400,
      'INVALID_SECRET_KEY',
      'Use a dotted lowercase key that matches how the consumer reads it, e.g. nigerian.provider.twilio.auth_token'
    );
  }
}

/** Which variable supplies the vault key — reported so an operator can fix the right one. */
function masterKeySource(): 'SECRETS_MASTER_KEY' | 'JWT_ACCESS_SECRET' | null {
  if (process.env.SECRETS_MASTER_KEY) return 'SECRETS_MASTER_KEY';
  if (process.env.JWT_ACCESS_SECRET) return 'JWT_ACCESS_SECRET';
  return null;
}

interface SmmProviderRow {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
}

/**
 * SMM panel keys are per-provider rows, so their descriptors are built from the
 * catalogue. Key naming comes from the SMM module's own helper — importing it
 * rather than repeating the template is what keeps a renamed key from becoming
 * an invisible orphan.
 */
async function smmPanelDescriptors(): Promise<ApiIntegrationDescriptor[]> {
  const { smmSecretKey } = await import('../smmPanel.service.js');
  // smm_providers is FORCE-RLS: read it in a GUC-scoped transaction. Inside a
  // Super Admin request the ambient context is reused, so the view spans
  // tenants; outside one this degrades to the service context rather than
  // silently returning zero panels.
  const providers = (await withTenantContext(getServiceContext('superAdminConfiguration.service'), (dbtx) =>
    dbtx.smmProvider.findMany({
      select: { id: true, code: true, name: true, is_active: true },
      orderBy: { code: 'asc' },
    })
  )) as SmmProviderRow[];
  return providers.map((provider) => ({
    id: `smm.${provider.code}`,
    label: `SMM panel — ${provider.name}`,
    group: 'social' as const,
    purpose: `Outbound fulfilment for the ${provider.name} catalogue${provider.is_active ? '' : ' (provider deactivated)'}.`,
    credentials: [
      {
        name: 'apiKey',
        label: 'Panel API key',
        source: 'vault' as const,
        secretKey: smmSecretKey(provider.code),
        required: true,
      },
    ],
    fields: [],
    advancedHref: '/dashboard/admin/smm',
    advancedLabel: 'SMM service management',
  }));
}
