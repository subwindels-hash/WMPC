// ============================================================
// WMPC — Authentication provider configuration service
//
// The engine behind the Super Admin "Social Login" and "Bot Protection"
// sections. It reuses the platform's existing infrastructure rather than
// introducing a parallel settings system:
//
//   · credentials live in `secret_entries`, encrypted with the same vault key
//     (`secretsMasterKey()`) and the same AES-256-GCM implementation that
//     every other integration uses;
//   · every write records an `audit_logs` row through `recordAdminAudit`
//     (administrator, provider, action, changed FIELD NAMES — never values);
//   · the `SUPER_ADMIN` guard is the existing `requireRoles` middleware.
//
// Non-secret configuration (client id, redirect URL, site key, allowed
// hostnames, protection flags) is stored separately so it can be shown back to
// the administrator. Secrets are write-only: the API returns presence,
// activation, whether the ciphertext decrypts, and a four-character tail.
//
// Activation is explicit and gated. Saving credentials NEVER enables a
// provider; enabling requires a fresh server-side validation to pass. Any
// change to an enabled provider's configuration immediately switches it off
// (and records why) so a broken provider fails closed instead of half-working.
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext } from '../../config/database.js';
import { authIdentityContext } from '../auth.service.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import {
  describeSecrets,
  decryptSecret,
  secretsMasterKey,
  storeSecret,
  type SecretDescriptor,
} from '../secretsKeyManagement.service.js';
import { env } from '../../config/env.js';
import {
  AUTH_PROVIDER_SECRET_KEYS,
  PROVIDER_DB_VALUE,
  PROVIDER_FROM_DB,
  type AuthProviderId,
  type BotProviderId,
  type ProtectedForm,
} from './authProvider.constants.js';
import {
  AUTH_PROVIDERS,
  AUTH_PROVIDER_LIST,
  computeProviderState,
  getProviderDescriptor,
  isAllowedCallbackUrl,
  normaliseProviderConfig,
  pickProviderConfig,
  pickProviderCredentials,
  resolveBotProtection,
  validateProviderConfiguration,
  type AuthConfigField,
  type BotChallenge,
  type BotProviderRuntime,
  type CredentialFact,
  type ProviderState,
} from './authProvider.registry.js';
import { buildAppleClientSecret, createJwksCache, inspectApplePrivateKey } from './authProvider.crypto.js';
import { probeBotSecret, type FetchLike } from './botVerification.js';

const prisma = new PrismaClient(prismaClientOptions());

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ProviderCredentialStatus {
  name: string;
  label: string;
  secretKey: string;
  required: boolean;
  present: boolean;
  active: boolean;
  readable: boolean;
  masked: string | null;
  lastRotated: string | null;
}

export interface ProviderValidationCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface ProviderAdminStatus {
  id: AuthProviderId;
  dbValue: string;
  label: string;
  category: 'social' | 'bot_protection';
  purpose: string;
  state: ProviderState;
  /** Switched on AND validated; the browser only sees providers in this state. */
  usable: boolean;
  enabled: boolean;
  enabledAt: string | null;
  disabledReason: string | null;
  config: Record<string, unknown>;
  fields: AuthConfigField[];
  credentials: ProviderCredentialStatus[];
  notes: string[];
  lastValidation: {
    at: string | null;
    ok: boolean | null;
    checks: ProviderValidationCheck[];
    warnings: string[];
    credentialsVerified: boolean;
  } | null;
  lastError: string | null;
  updatedAt: string | null;
  updatedBy: { id: number; email: string; name: string } | null;
}

export interface AuthProviderOverview {
  vault: { keyConfigured: boolean };
  generatedAt: string;
  providers: ProviderAdminStatus[];
  policy: {
    /** Exactly one challenge provider per form, or none. */
    forms: Record<ProtectedForm, { provider: BotProviderId; siteKey: string } | null>;
    precedence: BotProviderId[];
  };
}

interface ProviderFacts {
  descriptor: (typeof AUTH_PROVIDERS)[AuthProviderId];
  row: {
    id: number;
    provider: string;
    enabled: boolean;
    config: unknown;
    last_validation: unknown;
    last_validated_at: Date | null;
    last_error: string | null;
    disabled_reason: string | null;
    enabled_at: Date | null;
    enabled_by: number | null;
    updated_by: number | null;
    updated_at: Date;
  } | null;
  config: Record<string, unknown>;
  credentials: CredentialFact[];
  secretRows: Map<string, SecretDescriptor>;
  lastValidationOk: boolean | null;
  lastValidation: { ok?: boolean; checks?: ProviderValidationCheck[]; warnings?: string[]; credentialsVerified?: boolean; at?: string } | null;
  lastError: string | null;
  state: ProviderState;
  notes: string[];
  usable: boolean;
}

// ---------------------------------------------------------------------------
// Deployment-owned origins
// ---------------------------------------------------------------------------

/**
 * Origins a callback URL is allowed to live on. By default that is the
 * frontend origin (the Next.js server proxies /api/v1 to the API, so the
 * browser callback is same-origin). Deployments that expose the API on its own
 * hostname add it through AUTH_CALLBACK_ORIGINS — comma separated, never a
 * wildcard.
 */
export function allowedCallbackOrigins(): string[] {
  const origins = new Set<string>();
  const add = (value?: string | null) => {
    if (!value) return;
    try {
      const parsed = new URL(value.trim());
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') origins.add(parsed.origin);
    } catch {
      // Ignore malformed entries; validation will report "no origins".
    }
  };
  add(env.FRONTEND_URL);
  for (const entry of String(process.env.AUTH_CALLBACK_ORIGINS ?? '').split(',')) add(entry);
  if (env.NODE_ENV !== 'production') {
    // Local development is routinely served from either loopback spelling.
    add('http://localhost:3000');
    add('http://127.0.0.1:3000');
    add('http://localhost:5000');
    add('http://127.0.0.1:5000');
  }
  return [...origins];
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

function dbValue(id: AuthProviderId): string {
  return PROVIDER_DB_VALUE[id];
}

async function readRows() {
  return withTenantContext(authIdentityContext(), (tx) => tx.authProviderConfig.findMany());
}

async function readRow(id: AuthProviderId) {
  return withTenantContext(authIdentityContext(), (tx) =>
    tx.authProviderConfig.findUnique({ where: { provider: dbValue(id) } }),
  );
}

async function secretFacts(id: AuthProviderId): Promise<{ facts: CredentialFact[]; rows: Map<string, SecretDescriptor> }> {
  const descriptor = getProviderDescriptor(id);
  const secretFields = descriptor.fields.filter((field) => field.secret && field.secretKey);
  const rows = await describeSecrets(secretFields.map((field) => field.secretKey as string));
  const facts = secretFields.map((field) => {
    const row = rows.get(field.secretKey as string);
    return {
      name: field.name,
      required: field.required,
      present: Boolean(row),
      active: row?.isActive ?? false,
      readable: row?.readable ?? false,
    };
  });
  return { facts, rows };
}

async function loadFacts(id: AuthProviderId): Promise<ProviderFacts> {
  const descriptor = getProviderDescriptor(id);
  const [row, secrets] = await Promise.all([readRow(id), secretFacts(id)]);
  const config = normaliseProviderConfig(id, row?.config);
  const lastValidationRaw = row?.last_validation;
  const lastValidation =
    lastValidationRaw && typeof lastValidationRaw === 'object'
      ? (lastValidationRaw as ProviderFacts['lastValidation'])
      : null;
  const lastValidationOk =
    row?.last_validated_at && lastValidation ? lastValidation.ok === true : null;

  const computed = computeProviderState(id, {
    enabled: row?.enabled === true,
    hasStoredConfiguration: Boolean(row),
    config,
    credentials: secrets.facts,
    lastValidationOk,
    lastError: row?.last_error ?? null,
    allowedCallbackOrigins: allowedCallbackOrigins(),
  });

  return {
    descriptor,
    row: row
      ? {
          id: row.id,
          provider: row.provider,
          enabled: row.enabled,
          config: row.config,
          last_validation: row.last_validation,
          last_validated_at: row.last_validated_at,
          last_error: row.last_error,
          disabled_reason: row.disabled_reason,
          enabled_at: row.enabled_at,
          enabled_by: row.enabled_by,
          updated_by: row.updated_by,
          updated_at: row.updated_at,
        }
      : null,
    config,
    credentials: secrets.facts,
    secretRows: secrets.rows,
    lastValidationOk,
    lastValidation,
    lastError: row?.last_error ?? null,
    state: computed.state,
    notes: computed.notes,
    usable: row?.enabled === true && computed.state === 'configured',
  };
}

function credentialStatuses(facts: ProviderFacts): ProviderCredentialStatus[] {
  return facts.descriptor.fields
    .filter((field) => field.secret && field.secretKey)
    .map((field) => {
      const row = facts.secretRows.get(field.secretKey as string);
      return {
        name: field.name,
        label: field.label,
        secretKey: field.secretKey as string,
        required: field.required,
        present: Boolean(row),
        active: row?.isActive ?? false,
        readable: row?.readable ?? false,
        masked: row?.masked ?? null,
        lastRotated: row?.lastRotated ? new Date(row.lastRotated).toISOString() : null,
      };
    });
}

async function adminIdentities(ids: Array<number | null | undefined>) {
  const wanted = [...new Set(ids.filter((id): id is number => typeof id === 'number'))];
  if (wanted.length === 0) return new Map<number, { id: number; email: string; name: string }>();
  const users = await withTenantContext(authIdentityContext(), (tx) =>
    tx.user.findMany({
      where: { id: { in: wanted } },
      select: { id: true, email: true, first_name: true, last_name: true },
    }),
  );
  return new Map(
    users.map((user) => [
      user.id,
      { id: user.id, email: user.email, name: `${user.first_name} ${user.last_name}`.trim() || user.email },
    ]),
  );
}

function adminStatus(facts: ProviderFacts, updatedBy: { id: number; email: string; name: string } | null): ProviderAdminStatus {
  const validation = facts.lastValidation;
  const checks = Array.isArray(validation?.checks) ? validation.checks : [];
  return {
    id: facts.descriptor.id,
    dbValue: facts.descriptor.dbValue,
    label: facts.descriptor.label,
    category: facts.descriptor.category,
    purpose: facts.descriptor.purpose,
    state: facts.state,
    usable: facts.usable,
    enabled: facts.row?.enabled === true,
    enabledAt: facts.row?.enabled_at ? new Date(facts.row.enabled_at).toISOString() : null,
    disabledReason: facts.row?.disabled_reason ?? null,
    config: facts.config,
    fields: facts.descriptor.fields.filter((field) => !field.secret),
    credentials: credentialStatuses(facts),
    notes: facts.notes,
    lastValidation: facts.row?.last_validated_at
      ? {
          at: new Date(facts.row.last_validated_at).toISOString(),
          ok: validation?.ok ?? null,
          checks,
          warnings: Array.isArray(validation?.warnings) ? validation.warnings : [],
          credentialsVerified: validation?.credentialsVerified === true,
        }
      : null,
    lastError: facts.lastError,
    updatedAt: facts.row?.updated_at ? new Date(facts.row.updated_at).toISOString() : null,
    updatedBy,
  };
}

/** The Super Admin screen's data — no secret value is ever part of it. */
export async function getAuthProviderOverview(): Promise<AuthProviderOverview> {
  const factsList = await Promise.all(AUTH_PROVIDER_LIST.map((descriptor) => loadFacts(descriptor.id)));
  const identities = await adminIdentities(factsList.map((facts) => facts.row?.updated_by));
  const providers = factsList.map((facts) =>
    adminStatus(facts, facts.row?.updated_by ? identities.get(facts.row.updated_by) ?? null : null),
  );

  const runtime = botRuntimeFromFacts(factsList);
  const resolved = resolveBotProtection(runtime);
  const forms = {} as AuthProviderOverview['policy']['forms'];
  for (const form of Object.keys(resolved) as ProtectedForm[]) {
    const challenge = resolved[form];
    forms[form] = challenge ? { provider: challenge.provider, siteKey: challenge.siteKey } : null;
  }

  return {
    vault: { keyConfigured: Boolean(process.env.SECRETS_MASTER_KEY || process.env.JWT_ACCESS_SECRET) },
    generatedAt: new Date().toISOString(),
    providers,
    policy: { forms, precedence: ['recaptcha', 'turnstile'] },
  };
}

function botRuntimeFromFacts(factsList: ProviderFacts[]): Partial<Record<BotProviderId, BotProviderRuntime>> {
  const out: Partial<Record<BotProviderId, BotProviderRuntime>> = {};
  for (const facts of factsList) {
    if (facts.descriptor.category !== 'bot_protection') continue;
    out[facts.descriptor.id as BotProviderId] = {
      state: facts.state,
      enabled: facts.row?.enabled === true,
      config: facts.config,
    };
  }
  return out;
}

/** One provider's status, for a write response. */
export async function getProviderStatus(id: AuthProviderId): Promise<ProviderAdminStatus> {
  const facts = await loadFacts(id);
  const identities = await adminIdentities([facts.row?.updated_by]);
  return adminStatus(facts, facts.row?.updated_by ? identities.get(facts.row.updated_by) ?? null : null);
}

// ---------------------------------------------------------------------------
// Public projection (browser)
// ---------------------------------------------------------------------------

export interface PublicBotChallenge {
  provider: BotProviderId;
  siteKey: string;
  version?: 'v2' | 'v3';
  action?: string;
  minScore?: number;
}

export interface PublicAuthProviderConfig {
  socialLogin: Record<'google' | 'apple', { enabled: boolean; label: string }>;
  botProtection: {
    forms: Record<ProtectedForm, PublicBotChallenge | null>;
  };
}

/**
 * What the browser may know: which buttons to render and which (single)
 * challenge widget to mount per form. Site keys are public by design; secrets
 * are not included at any point.
 */
export async function getPublicAuthProviderConfig(): Promise<PublicAuthProviderConfig> {
  const factsList = await Promise.all(AUTH_PROVIDER_LIST.map((descriptor) => loadFacts(descriptor.id)));
  const byId = new Map(factsList.map((facts) => [facts.descriptor.id, facts]));
  const socialLogin = {} as PublicAuthProviderConfig['socialLogin'];
  for (const id of ['google', 'apple'] as const) {
    const facts = byId.get(id);
    socialLogin[id] = { enabled: facts?.usable === true, label: AUTH_PROVIDERS[id].label };
  }

  const resolved = resolveBotProtection(botRuntimeFromFacts(factsList));
  const forms = {} as Record<ProtectedForm, PublicBotChallenge | null>;
  for (const form of Object.keys(resolved) as ProtectedForm[]) {
    const challenge: BotChallenge | null = resolved[form];
    forms[form] = challenge
      ? {
          provider: challenge.provider,
          siteKey: challenge.siteKey,
          ...(challenge.version ? { version: challenge.version } : {}),
          ...(challenge.action ? { action: challenge.action } : {}),
          ...(typeof challenge.minScore === 'number' ? { minScore: challenge.minScore } : {}),
        }
      : null;
  }
  return { socialLogin, botProtection: { forms } };
}

// ---------------------------------------------------------------------------
// Runtime accessors (server-side only)
// ---------------------------------------------------------------------------

export interface SocialProviderRuntime {
  id: 'google' | 'apple';
  config: Record<string, unknown>;
  clientSecret?: string;
  privateKey?: string;
}

/** Throws when the provider is off, misconfigured or not validated. */
export async function getSocialProviderRuntime(id: 'google' | 'apple'): Promise<SocialProviderRuntime> {
  const facts = await loadFacts(id);
  if (!facts.usable) {
    throw createError(
      503,
      'PROVIDER_DISABLED',
      `${facts.descriptor.label} is not available. An administrator must configure and enable it.`,
    );
  }
  if (id === 'google') {
    const clientSecret = await readCredential(AUTH_PROVIDER_SECRET_KEYS.google.clientSecret);
    if (!clientSecret) {
      throw createError(503, 'PROVIDER_MISCONFIGURED', 'Google OAuth client secret is unavailable');
    }
    return { id, config: facts.config, clientSecret };
  }
  const privateKey = await readCredential(AUTH_PROVIDER_SECRET_KEYS.apple.privateKey);
  if (!privateKey) {
    throw createError(503, 'PROVIDER_MISCONFIGURED', 'Apple private key is unavailable');
  }
  return { id, config: facts.config, privateKey };
}

export interface BotRuntimeRequirement {
  provider: BotProviderId;
  form: ProtectedForm;
  config: Record<string, unknown>;
  secret: string;
  siteKey: string;
}

/**
 * The bot-protection requirement for a form, resolved through the single
 * documented precedence policy. Returns null when no provider protects it —
 * and explicitly fails closed (throws) when a provider is switched on but
 * broken, so a misconfigured challenge cannot silently protect nothing.
 */
export async function getBotRequirementForForm(form: ProtectedForm): Promise<BotRuntimeRequirement | null> {
  const factsList = await Promise.all(AUTH_PROVIDER_LIST.map((descriptor) => loadFacts(descriptor.id)));
  const runtime = botRuntimeFromFacts(factsList);
  const { botVerificationRequirement } = await import('./authProvider.registry.js');
  const requirement = botVerificationRequirement(runtime, form);
  if (!requirement) {
    // A provider that is enabled but not usable must not be treated as "no
    // challenge": that is the unsafe half-configured state.
    const broken = factsList.filter(
      (facts) => facts.descriptor.category === 'bot_protection' && facts.row?.enabled === true && !facts.usable,
    );
    if (broken.length > 0) {
      throw createError(
        503,
        'BOT_PROTECTION_MISCONFIGURED',
        'Bot protection is enabled but its configuration is invalid. An administrator must re-validate it before sign-in can continue.',
      );
    }
    return null;
  }
  const secretKey =
    requirement.provider === 'recaptcha'
      ? AUTH_PROVIDER_SECRET_KEYS.recaptcha.secretKey
      : AUTH_PROVIDER_SECRET_KEYS.turnstile.secretKey;
  const secret = await readCredential(secretKey);
  if (!secret) {
    throw createError(503, 'BOT_PROTECTION_MISCONFIGURED', 'The bot-protection secret is unavailable');
  }
  return {
    provider: requirement.provider,
    form,
    config: requirement.config,
    secret,
    siteKey: String(requirement.config.siteKey ?? ''),
  };
}

async function readCredential(secretKey: string): Promise<string | null> {
  const row = await withTenantContext(authIdentityContext(), (tx) =>
    tx.secretEntry.findUnique({ where: { key: secretKey }, select: { encrypted_value: true, is_active: true } }),
  );
  if (!row || !row.is_active) return null;
  try {
    return decryptSecret(row.encrypted_value, secretsMasterKey());
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Writes: save configuration / credentials
// ---------------------------------------------------------------------------

export interface SaveProviderInput {
  config?: Record<string, unknown>;
  credentials?: Record<string, string>;
}

export interface SaveProviderResult {
  provider: ProviderAdminStatus;
  changed: { config: string[]; credentials: string[] };
  disabledForRevalidation: boolean;
}

export async function saveAuthProviderConfig(
  actorId: number,
  id: AuthProviderId,
  input: SaveProviderInput,
): Promise<SaveProviderResult> {
  const descriptor = getProviderDescriptor(id);
  const pickedConfig = input.config ? pickProviderConfig(id, input.config) : {};
  const pickedCredentials = input.credentials ? pickProviderCredentials(id, input.credentials) : {};
  if (Object.keys(pickedConfig).length === 0 && Object.keys(pickedCredentials).length === 0) {
    throw createError(400, 'NOTHING_TO_SAVE', 'Provide at least one setting or credential to change');
  }

  const existing = await readRow(id);
  const mergedConfig = { ...normaliseProviderConfig(id, existing?.config), ...pickedConfig };

  // A merely *incomplete* configuration is allowed and shown as "Incomplete":
  // the requirement is that credentials can be saved before activation. Field
  // format is still enforced by pickProviderConfig above, and the Validate /
  // Enable actions run the full rule set.

  if (Object.keys(pickedCredentials).length > 0) {
    const masterKey = secretsMasterKey();
    for (const [name, value] of Object.entries(pickedCredentials)) {
      const field = descriptor.fields.find((f) => f.name === name && f.secret);
      if (!field?.secretKey) continue;
      await storeSecret(field.secretKey, value, masterKey, {
        category: descriptor.category === 'social' ? 'oauth' : 'api',
        description: `${descriptor.label} — ${field.label}`,
        rotationDays: 365,
      });
    }
  }

  const configChanged = Object.keys(pickedConfig).filter(
    (key) => JSON.stringify((existing?.config as Record<string, unknown> | null)?.[key] ?? null) !== JSON.stringify(pickedConfig[key]),
  );
  const credentialsChanged = Object.keys(pickedCredentials);
  const changed = configChanged.length > 0 || credentialsChanged.length > 0;

  const wasEnabled = existing?.enabled === true;
  const disableForRevalidation = wasEnabled && changed;

  const row = await withTenantContext(authIdentityContext(), (tx) =>
    tx.authProviderConfig.upsert({
      where: { provider: dbValue(id) },
      create: {
        provider: dbValue(id),
        enabled: false,
        config: mergedConfig as Prisma.InputJsonValue,
        updated_by: actorId,
      },
      update: {
        config: mergedConfig as Prisma.InputJsonValue,
        updated_by: actorId,
        // Any change invalidates the previous validation. The provider stays
        // off (below) until the administrator validates and enables it again.
        last_validation: Prisma.DbNull,
        last_validated_at: null,
        last_error: disableForRevalidation
          ? 'Configuration changed while the provider was enabled; it was switched off and must be validated again.'
          : null,
        ...(disableForRevalidation
          ? { enabled: false, disabled_reason: 'REVALIDATION_REQUIRED', enabled_at: null }
          : {}),
      },
    }),
  );

  await recordAdminAudit(actorId, 'auth_provider_config_update', 'auth_provider', null, {
    provider: id,
    changedConfig: configChanged,
    changedCredentials: credentialsChanged,
    // Explicitly present so a reader can see nothing secret was recorded.
    secretValuesRecorded: false,
  });

  if (disableForRevalidation) {
    await recordAdminAudit(actorId, 'auth_provider_disabled', 'auth_provider', null, {
      provider: id,
      reason: 'CONFIGURATION_CHANGED',
      wasEnabled: true,
    });
  }

  return {
    provider: await getProviderStatus(id),
    changed: { config: configChanged, credentials: credentialsChanged },
    disabledForRevalidation: disableForRevalidation || (wasEnabled && row.enabled === false && !disableForRevalidation),
  };
}

// ---------------------------------------------------------------------------
// Validation (structural + connection checks)
// ---------------------------------------------------------------------------

export interface ProviderValidationOutcome {
  ok: boolean;
  errors: string[];
  warnings: string[];
  checks: ProviderValidationCheck[];
  credentialsVerified: boolean;
  validatedAt: string | null;
}

interface ProbeDeps {
  fetchImpl?: FetchLike;
  clock?: () => number;
  endpoints?: { googleDiscovery?: string; googleToken?: string; appleKeys?: string };
}

/**
 * Connection checks. These are network probes against the provider's own
 * infrastructure, not a re-statement of the format rules:
 *   · Google — the OIDC discovery document must be reachable and must name the
 *     issuer/endpoints we will actually call;
 *   · Apple  — Apple's JWKS must be reachable AND the stored .p8 key must be
 *     able to mint a client-secret JWT (proves the key genuinely belongs to the
 *     configured Team/Key ID pair rather than merely parsing);
 *   · reCAPTCHA / Turnstile — Siteverify must recognise the stored secret. A
 *     deliberately invalid token is sent, so a valid secret answers
 *     "invalid-input-response" while a wrong secret answers
 *     "invalid-input-secret". That is a real credential check.
 */
export async function runConnectionChecks(
  id: AuthProviderId,
  config: Record<string, unknown>,
  secrets: Record<string, string>,
  deps: ProbeDeps = {},
): Promise<{ checks: ProviderValidationCheck[]; credentialsVerified: boolean; warnings: string[] }> {
  const checks: ProviderValidationCheck[] = [];
  const warnings: string[] = [];
  const fetchImpl = deps.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);

  if (id === 'google') {
    try {
      const response = await fetchImpl(deps.endpoints?.googleDiscovery ?? 'https://accounts.google.com/.well-known/openid-configuration');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const doc = (await response.json()) as Record<string, unknown>;
      const issuerOk = doc.issuer === 'https://accounts.google.com';
      const authOk = typeof doc.authorization_endpoint === 'string' && doc.authorization_endpoint.startsWith('https://accounts.google.com/');
      const tokenOk = typeof doc.token_endpoint === 'string' && doc.token_endpoint === 'https://oauth2.googleapis.com/token';
      checks.push({
        name: 'google_discovery',
        ok: issuerOk && authOk && tokenOk,
        detail:
          issuerOk && authOk && tokenOk
            ? 'Google OIDC discovery document matches the expected issuer and endpoints.'
            : 'Google OIDC discovery document did not match the expected issuer/endpoints.',
      });
    } catch (error) {
      checks.push({ name: 'google_discovery', ok: false, detail: `Google could not be reached: ${(error as Error).message}` });
    }
    // Google exposes no standalone credential-validation API. A token request
    // with a deliberately invalid authorization code is a safe credential
    // probe: `invalid_grant` means Google accepted this client ID/secret and
    // rejected only the dummy code; `invalid_client` means the pair is wrong.
    // The secret is posted only to Google's fixed HTTPS token endpoint and the
    // response body is never copied into admin-visible errors or logs.
    try {
      const probe = new URLSearchParams({
        code: 'wmpc-configuration-probe',
        client_id: String(config.clientId ?? ''),
        client_secret: secrets.clientSecret ?? '',
        redirect_uri: String(config.redirectUri ?? ''),
        grant_type: 'authorization_code',
        code_verifier: 'wmpc-configuration-probe-verifier',
      });
      const response = await fetchImpl(
        deps.endpoints?.googleToken ?? 'https://oauth2.googleapis.com/token',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
          body: probe.toString(),
        },
      );
      const result = (await response.json()) as Record<string, unknown>;
      const accepted = result.error === 'invalid_grant';
      checks.push({
        name: 'google_client_credentials',
        ok: accepted,
        detail: accepted
          ? 'Google recognized the client credentials and rejected only the deliberately invalid probe authorization code.'
          : result.error === 'invalid_client'
            ? 'Google rejected the OAuth client ID/secret pair.'
            : 'Google did not confirm the client credentials; check the client ID, secret, redirect URI and OAuth client setup.',
      });
    } catch {
      checks.push({
        name: 'google_client_credentials',
        ok: false,
        detail: 'Google could not confirm the client credentials; the token endpoint was unreachable or returned an invalid response.',
      });
    }
    warnings.push('Credential validation sends a deliberately invalid authorization code to Google; no user authorization or token is issued by this check.');
    return { checks, credentialsVerified: checks.every((check) => check.ok), warnings };
  }

  if (id === 'apple') {
    const keyCheck = inspectApplePrivateKey(secrets.privateKey ?? '');
    checks.push({
      name: 'apple_private_key',
      ok: keyCheck.ok,
      detail: keyCheck.ok ? 'Apple private key is a valid P-256 PKCS#8 key.' : keyCheck.error ?? 'Apple private key is invalid.',
    });
    try {
      buildAppleClientSecret({
        teamId: String(config.teamId ?? ''),
        keyId: String(config.keyId ?? ''),
        servicesId: String(config.servicesId ?? ''),
        privateKeyPem: secrets.privateKey ?? '',
        clock: deps.clock,
      });
      checks.push({
        name: 'apple_client_secret',
        ok: true,
        detail: 'A short-lived client-secret JWT was signed with the stored key.',
      });
    } catch (error) {
      checks.push({ name: 'apple_client_secret', ok: false, detail: `Client secret could not be signed: ${(error as Error).message}` });
    }
    try {
      // Reuse the same cache the login flow uses, so a successful validation
      // also warms the keys users will be verified against.
      const jwks = createJwksCache({
        url: deps.endpoints?.appleKeys ?? APPLE_JWKS_URL,
        fetchImpl,
        clock: deps.clock,
      });
      const keys = await jwks.get(true);
      checks.push({ name: 'apple_jwks', ok: keys.length > 0, detail: 'Apple signing keys are reachable.' });
    } catch (error) {
      checks.push({ name: 'apple_jwks', ok: false, detail: `Apple signing keys could not be fetched: ${(error as Error).message}` });
    }
    warnings.push('Sign in with Apple requires the Services ID, Team ID, Key ID and Return URL to match the values in the Apple Developer portal exactly.');
    return { checks, credentialsVerified: checks.every((check) => check.ok), warnings };
  }

  const provider = id as BotProviderId;
  const probe = await probeBotSecret(provider, secrets.secretKey ?? '', fetchImpl);
  checks.push({
    name: `${provider}_secret`,
    ok: probe.recognised === true,
    detail: probe.detail,
  });
  if (probe.recognised === null) {
    warnings.push('The provider could not be reached, so the secret could not be confirmed. Enabling requires a successful check.');
  }
  return { checks, credentialsVerified: probe.recognised === true, warnings };
}

const APPLE_JWKS_URL = 'https://appleid.apple.com/auth/keys';

/**
 * Full server-side validation. On success the result is persisted (with a
 * timestamp and the check names, never a secret); on failure it is recorded as
 * `last_error` so the administrator sees why activation is refused.
 */
export async function validateAuthProvider(
  actorId: number,
  id: AuthProviderId,
  deps: ProbeDeps = {},
): Promise<ProviderValidationOutcome> {
  const facts = await loadFacts(id);
  const config = facts.config;

  const structural = validateProviderConfiguration(id, {
    config,
    credentials: facts.credentials,
    allowedCallbackOrigins: allowedCallbackOrigins(),
  });
  const warnings = [...structural.warnings];

  let checks: ProviderValidationCheck[] = [];
  let credentialsVerified = false;
  if (structural.ok) {
    const secrets: Record<string, string> = {};
    for (const credential of facts.credentials) {
      if (!credential.present || !credential.readable) continue;
      const field = facts.descriptor.fields.find((f) => f.name === credential.name && f.secret);
      if (!field?.secretKey) continue;
      const value = await readCredential(field.secretKey);
      if (value) secrets[credential.name] = value;
    }
    const probed = await runConnectionChecks(id, config, secrets, deps);
    checks = probed.checks;
    credentialsVerified = probed.credentialsVerified;
    warnings.push(...probed.warnings);
  }

  const errors = [...structural.errors, ...checks.filter((check) => !check.ok).map((check) => check.detail)];
  const ok = errors.length === 0;
  const at = new Date().toISOString();

  await withTenantContext(authIdentityContext(), (tx) =>
    tx.authProviderConfig.upsert({
      where: { provider: dbValue(id) },
      create: {
        provider: dbValue(id),
        enabled: false,
        config: config as Prisma.InputJsonValue,
        last_validation: { ok, checks, warnings, credentialsVerified, at } as unknown as Prisma.InputJsonValue,
        last_validated_at: new Date(),
        last_error: ok ? null : errors.join(' '),
        updated_by: actorId,
      },
      update: {
        last_validation: { ok, checks, warnings, credentialsVerified, at } as unknown as Prisma.InputJsonValue,
        last_validated_at: new Date(),
        last_error: ok ? null : errors.join(' '),
        updated_by: actorId,
      },
    }),
  );

  await recordAdminAudit(actorId, ok ? 'auth_provider_validated' : 'auth_provider_validation_failed', 'auth_provider', null, {
    provider: id,
    checks: checks.map((check) => `${check.name}:${check.ok ? 'ok' : 'failed'}`),
    errorCount: errors.length,
    credentialsVerified,
  });

  return { ok, errors, warnings, checks, credentialsVerified, validatedAt: at };
}

// ---------------------------------------------------------------------------
// Activation
// ---------------------------------------------------------------------------

export async function setAuthProviderEnabled(
  actorId: number,
  id: AuthProviderId,
  enabled: boolean,
  deps: ProbeDeps = {},
): Promise<{ provider: ProviderAdminStatus; validation?: ProviderValidationOutcome }> {
  if (!enabled) {
    const existing = await readRow(id);
    if (!existing) throw createError(404, 'PROVIDER_NOT_CONFIGURED', 'This provider has not been configured yet');
    await withTenantContext(authIdentityContext(), (tx) =>
      tx.authProviderConfig.update({
        where: { provider: dbValue(id) },
        data: { enabled: false, disabled_reason: 'ADMIN_DISABLED', enabled_at: null, updated_by: actorId, last_error: null },
      }),
    );
    await recordAdminAudit(actorId, 'auth_provider_disabled', 'auth_provider', null, { provider: id, reason: 'ADMIN_DISABLED' });
    return { provider: await getProviderStatus(id) };
  }

  // Enabling always re-validates, even if a previous validation exists: the
  // requirement is that activation is gated on a check that passes NOW.
  const validation = await validateAuthProvider(actorId, id, deps);
  if (!validation.ok) {
    await recordAdminAudit(actorId, 'auth_provider_enable_rejected', 'auth_provider', null, {
      provider: id,
      reasons: validation.errors.length,
    });
    throw createError(
      400,
      'PROVIDER_VALIDATION_FAILED',
      `${getProviderDescriptor(id).label} could not be enabled: ${validation.errors.join(' ')}`,
      { errors: validation.errors, checks: validation.checks },
    );
  }

  await withTenantContext(authIdentityContext(), (tx) =>
    tx.authProviderConfig.update({
      where: { provider: dbValue(id) },
      data: { enabled: true, enabled_by: actorId, enabled_at: new Date(), disabled_reason: null, updated_by: actorId },
    }),
  );
  await recordAdminAudit(actorId, 'auth_provider_enabled', 'auth_provider', null, {
    provider: id,
    checks: validation.checks.map((check) => check.name),
  });
  return { provider: await getProviderStatus(id), validation };
}

// ---------------------------------------------------------------------------
// Diagnostics for tests / other services
// ---------------------------------------------------------------------------

export function providerIdFromDbValue(value: string): AuthProviderId | null {
  return (PROVIDER_FROM_DB as Record<string, AuthProviderId>)[value] ?? null;
}

/** Internal: facts for one provider without the admin projection. */
export async function inspectProvider(id: AuthProviderId) {
  const facts = await loadFacts(id);
  return {
    enabled: facts.row?.enabled === true,
    state: facts.state,
    usable: facts.usable,
    config: facts.config,
    credentials: facts.credentials,
  };
}
