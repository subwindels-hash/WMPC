// ============================================================
// WMPC — Authentication provider registry (pure)
//
// Declarative description of the four configurable providers, their fields,
// the rules that decide whether they may be enabled, and the status an
// administrator sees.
//
// This module is deliberately PURE: no Prisma, no network, no process.env. It
// is the single place where "what does Google OAuth need" is written down, so
// the API, the runtime guard and the UI cannot disagree. The service layer
// supplies the facts (stored config, vault presence) and performs the network
// probes.
//
// Activation rules (requirement §6):
//   1. every required credential present,
//   2. server-side validation succeeded,
//   3. callback URLs / allowed hostnames configured,
//   4. connection checks passed (performed by the service).
// Saving credentials never enables a provider; only an explicit activation
// request does, and it refuses when any of the above is false.
// ============================================================

import {
  AUTH_PROVIDER_SECRET_KEYS,
  BOT_PROTECTION_PRECEDENCE,
  PROTECTED_FORMS,
  type AuthProviderId,
  type BotProviderId,
  type ProtectedForm,
  type ProviderDbValue,
  type SocialProviderId,
  PROVIDER_DB_VALUE,
} from './authProvider.constants.js';

export type AuthFieldKind = 'text' | 'url' | 'select' | 'number' | 'bool' | 'hosts' | 'password';

export interface AuthConfigField {
  /** Property name in the provider config object (secrets are not stored there). */
  name: string;
  label: string;
  kind: AuthFieldKind;
  required: boolean;
  /** Write-only credential: stored in the vault, never returned. */
  secret?: boolean;
  /** `secret_entries.key` for a credential. */
  secretKey?: string;
  options?: string[];
  min?: number;
  max?: number;
  help?: string;
  placeholder?: string;
}

export interface AuthProviderDescriptor {
  id: AuthProviderId;
  dbValue: ProviderDbValue;
  label: string;
  category: 'social' | 'bot_protection';
  purpose: string;
  /** Rendered by the Super Admin screen; secrets are write-only. */
  fields: AuthConfigField[];
  /** Where the browser is sent to start the flow (social only). */
  loginHref?: string;
}

const protectFields: AuthConfigField[] = [
  {
    name: 'protectLogin',
    label: 'Protect sign in',
    kind: 'bool',
    required: false,
    help: 'Challenge POST /auth/login. Applies to every portal that uses the shared login endpoint.',
  },
  {
    name: 'protectRegistration',
    label: 'Protect registration',
    kind: 'bool',
    required: false,
    help: 'Challenge POST /auth/register, including vendor registration.',
  },
  {
    name: 'protectPasswordReset',
    label: 'Protect password recovery',
    kind: 'bool',
    required: false,
    help: 'Challenge POST /auth/forgot-password.',
  },
];

export const AUTH_PROVIDERS: Record<AuthProviderId, AuthProviderDescriptor> = {
  google: {
    id: 'google',
    dbValue: PROVIDER_DB_VALUE.google,
    label: 'Google Login',
    category: 'social',
    purpose: 'Sign in / sign up with a Google account through the OAuth 2.0 authorization-code flow.',
    loginHref: '/api/v1/auth/oauth/google/start',
    fields: [
      {
        name: 'clientId',
        label: 'OAuth Client ID',
        kind: 'text',
        required: true,
        placeholder: '1234567890-abc.apps.googleusercontent.com',
        help: 'From Google Cloud Console → APIs & Services → Credentials.',
      },
      {
        name: 'redirectUri',
        label: 'Authorized redirect URL',
        kind: 'url',
        required: true,
        placeholder: 'https://your-domain.com/api/v1/auth/oauth/google/callback',
        help: 'Must be an absolute URL on an allowed platform origin and registered with Google exactly as written.',
      },
      {
        name: 'clientSecret',
        label: 'OAuth Client Secret',
        kind: 'password',
        required: true,
        secret: true,
        secretKey: AUTH_PROVIDER_SECRET_KEYS.google.clientSecret,
        help: 'Encrypted at rest and never returned by the API.',
      },
    ],
  },
  apple: {
    id: 'apple',
    dbValue: PROVIDER_DB_VALUE.apple,
    label: 'Apple Login',
    category: 'social',
    purpose: 'Sign in / sign up with Apple through Sign in with Apple (authorization code + signed ID token).',
    loginHref: '/api/v1/auth/oauth/apple/start',
    fields: [
      {
        name: 'servicesId',
        label: 'Apple Services ID (client identifier)',
        kind: 'text',
        required: true,
        placeholder: 'com.example.wmpc.web',
        help: 'The Services ID configured for Sign in with Apple — not your app bundle ID.',
      },
      {
        name: 'teamId',
        label: 'Apple Team ID',
        kind: 'text',
        required: true,
        placeholder: 'A1B2C3D4E5',
        help: '10-character Apple Developer team identifier.',
      },
      {
        name: 'keyId',
        label: 'Apple Key ID',
        kind: 'text',
        required: true,
        placeholder: 'F6G7H8I9J0',
        help: 'Identifier of the Sign in with Apple private key.',
      },
      {
        name: 'redirectUri',
        label: 'Authorized redirect URL',
        kind: 'url',
        required: true,
        placeholder: 'https://your-domain.com/api/v1/auth/oauth/apple/callback',
        help: 'Must match the Return URL registered for the Services ID exactly.',
      },
      {
        name: 'privateKey',
        label: 'Apple private key (.p8)',
        kind: 'password',
        required: true,
        secret: true,
        secretKey: AUTH_PROVIDER_SECRET_KEYS.apple.privateKey,
        help: 'Paste the PKCS#8 PEM contents. Encrypted at rest; never returned by the API.',
      },
    ],
  },
  recaptcha: {
    id: 'recaptcha',
    dbValue: PROVIDER_DB_VALUE.recaptcha,
    label: 'Google reCAPTCHA',
    category: 'bot_protection',
    purpose: 'Server-verified reCAPTCHA v2 or v3 challenge on public authentication endpoints.',
    fields: [
      {
        name: 'siteKey',
        label: 'reCAPTCHA site key',
        kind: 'text',
        required: true,
        placeholder: '6Lc…',
        help: 'Public key rendered in the browser.',
      },
      {
        name: 'version',
        label: 'reCAPTCHA mode',
        kind: 'select',
        required: true,
        options: ['v2', 'v3'],
        help: 'v2 checkbox shows a widget; v3 verifies a score in the background.',
      },
      {
        name: 'minScore',
        label: 'Minimum score (v3 only)',
        kind: 'number',
        required: false,
        min: 0,
        max: 1,
        help: 'Requests scoring below this are rejected. Defaults to 0.5.',
      },
      {
        name: 'expectedAction',
        label: 'Expected action prefix',
        kind: 'text',
        required: true,
        placeholder: 'wmpc_auth',
        help: 'Each form is verified as <prefix>_<form>, e.g. wmpc_auth_login.',
      },
      {
        name: 'allowedHostnames',
        label: 'Allowed hostnames',
        kind: 'hosts',
        required: true,
        placeholder: 'www.your-domain.com, your-domain.com',
        help: 'The hostname Google reports for the token must be on this list.',
      },
      {
        name: 'secretKey',
        label: 'reCAPTCHA secret key',
        kind: 'password',
        required: true,
        secret: true,
        secretKey: AUTH_PROVIDER_SECRET_KEYS.recaptcha.secretKey,
        help: 'Encrypted at rest and used only for server-side siteverify calls.',
      },
      ...protectFields,
    ],
  },
  turnstile: {
    id: 'turnstile',
    dbValue: PROVIDER_DB_VALUE.turnstile,
    label: 'Cloudflare Turnstile',
    category: 'bot_protection',
    purpose: 'Server-verified Cloudflare Turnstile challenge as an alternative to reCAPTCHA.',
    fields: [
      {
        name: 'siteKey',
        label: 'Turnstile site key',
        kind: 'text',
        required: true,
        placeholder: '0x4AAA…',
        help: 'Public key rendered in the browser.',
      },
      {
        name: 'allowedHostnames',
        label: 'Allowed hostnames',
        kind: 'hosts',
        required: true,
        placeholder: 'www.your-domain.com, your-domain.com',
        help: 'The hostname Cloudflare reports for the token must be on this list.',
      },
      {
        name: 'secretKey',
        label: 'Turnstile secret key',
        kind: 'password',
        required: true,
        secret: true,
        secretKey: AUTH_PROVIDER_SECRET_KEYS.turnstile.secretKey,
        help: 'Encrypted at rest and used only for server-side siteverify calls.',
      },
      ...protectFields,
    ],
  },
};

export const AUTH_PROVIDER_LIST: AuthProviderDescriptor[] = Object.values(AUTH_PROVIDERS);

export function isAuthProviderId(value: string): value is AuthProviderId {
  return Object.prototype.hasOwnProperty.call(AUTH_PROVIDERS, value);
}

export function getProviderDescriptor(id: string): AuthProviderDescriptor {
  const descriptor = (AUTH_PROVIDERS as Record<string, AuthProviderDescriptor>)[id];
  if (!descriptor) throw new Error(`Unknown authentication provider: ${id}`);
  return descriptor;
}

// ---------------------------------------------------------------------------
// Defaults and normalisation
// ---------------------------------------------------------------------------

/**
 * Effective defaults. They are applied on read rather than written at
 * installation time so a fresh install has NO rows and all four providers are
 * off (requirement §6) — there is nothing to "forget to disable".
 */
export function defaultProviderConfig(id: AuthProviderId): Record<string, unknown> {
  if (id === 'recaptcha') {
    return {
      siteKey: '',
      version: 'v3',
      minScore: 0.5,
      expectedAction: 'wmpc_auth',
      allowedHostnames: [],
      protectLogin: true,
      protectRegistration: true,
      protectPasswordReset: true,
    };
  }
  if (id === 'turnstile') {
    return {
      siteKey: '',
      allowedHostnames: [],
      protectLogin: true,
      protectRegistration: true,
      protectPasswordReset: true,
    };
  }
  return {};
}

/** Merge stored config over defaults, keeping only declared field names. */
export function normaliseProviderConfig(id: AuthProviderId, stored: unknown): Record<string, unknown> {
  const descriptor = AUTH_PROVIDERS[id];
  const defaults = defaultProviderConfig(id);
  const result: Record<string, unknown> = { ...defaults };
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return result;
  const allowed = new Set(descriptor.fields.filter((f) => !f.secret).map((f) => f.name));
  for (const [key, value] of Object.entries(stored as Record<string, unknown>)) {
    if (allowed.has(key)) result[key] = value;
  }
  return result;
}

function coerceField(field: AuthConfigField, raw: unknown): unknown {
  switch (field.kind) {
    case 'bool':
      if (typeof raw === 'boolean') return raw;
      if (raw === 'true' || raw === 1 || raw === '1') return true;
      if (raw === 'false' || raw === 0 || raw === '0') return false;
      throw new Error(`${field.label} must be true or false`);
    case 'number': {
      const value = typeof raw === 'number' ? raw : Number(String(raw).trim());
      if (!Number.isFinite(value)) throw new Error(`${field.label} must be a number`);
      if (field.min != null && value < field.min) throw new Error(`${field.label} must be at least ${field.min}`);
      if (field.max != null && value > field.max) throw new Error(`${field.label} must be at most ${field.max}`);
      return value;
    }
    case 'select': {
      const value = String(raw).trim();
      if (field.options && !field.options.includes(value)) {
        throw new Error(`${field.label} must be one of ${field.options.join(', ')}`);
      }
      return value;
    }
    case 'hosts': {
      const list = Array.isArray(raw)
        ? raw
        : String(raw)
            .split(/[\s,]+/)
            .filter(Boolean);
      const hosts = list.map((entry) => String(entry).trim().toLowerCase()).filter(Boolean);
      for (const host of hosts) {
        if (!isValidHostname(host)) throw new Error(`${field.label}: "${host}" is not a valid hostname`);
      }
      return [...new Set(hosts)];
    }
    case 'url': {
      const value = String(raw).trim();
      let parsed: URL;
      try {
        parsed = new URL(value);
      } catch {
        throw new Error(`${field.label} must be a valid absolute URL`);
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error(`${field.label} must use http(s)`);
      }
      if (parsed.hash) throw new Error(`${field.label} must not contain a fragment`);
      if (parsed.username || parsed.password) throw new Error(`${field.label} must not contain credentials`);
      if (parsed.protocol === 'http:' && !isLoopbackHostname(parsed.hostname)) {
        throw new Error(`${field.label} must use https (http is only allowed for localhost)`);
      }
      return parsed.toString();
    }
    case 'password':
      throw new Error(`${field.label} must be sent as a credential, not a config value`);
    case 'text':
    default: {
      const value = String(raw).trim();
      if (value.length > 512) throw new Error(`${field.label} is too long`);
      return value;
    }
  }
}

/**
 * Keep only declared, non-secret fields; coerced and validated. Blank values are
 * dropped so a partial save cannot erase the rest of a configuration.
 */
export function pickProviderConfig(id: AuthProviderId, body: Record<string, unknown>): Record<string, unknown> {
  const descriptor = AUTH_PROVIDERS[id];
  const byName = new Map(descriptor.fields.filter((f) => !f.secret).map((f) => [f.name, f]));
  const out: Record<string, unknown> = {};
  for (const [name, raw] of Object.entries(body ?? {})) {
    const field = byName.get(name);
    if (!field) {
      // Never silently accept an unknown field: a typo'd allowed host list is
      // an unprotected form that looks protected.
      throw Object.assign(new Error(`${name} is not a setting ${descriptor.label} accepts here`), {
        statusCode: 400,
        code: 'UNKNOWN_CONFIG_FIELD',
      });
    }
    if (raw === null || raw === '') continue;
    if (Array.isArray(raw) && raw.length === 0) continue;
    try {
      out[name] = coerceField(field, raw);
    } catch (error) {
      throw Object.assign(new Error((error as Error).message), { statusCode: 400, code: 'INVALID_CONFIG_FIELD' });
    }
  }
  return out;
}

/** Credentials: trimmed non-empty strings only. Blank means "leave as is". */
export function pickProviderCredentials(id: AuthProviderId, body: Record<string, unknown>): Record<string, string> {
  const descriptor = AUTH_PROVIDERS[id];
  const secrets = new Map(descriptor.fields.filter((f) => f.secret).map((f) => [f.name, f]));
  const out: Record<string, string> = {};
  const configNames = new Set(descriptor.fields.filter((f) => !f.secret).map((f) => f.name));
  for (const [name, raw] of Object.entries(body ?? {})) {
    const field = secrets.get(name);
    if (!field) {
      // A client that posts the whole form may include public settings here;
      // those are ignored rather than rejected. An entirely unknown name is a
      // bug (or probing) and is refused loudly.
      if (configNames.has(name)) continue;
      throw Object.assign(new Error(`${descriptor.label} has no credential named ${name}`), {
        statusCode: 400,
        code: 'UNKNOWN_CREDENTIAL',
      });
    }
    if (typeof raw !== 'string' || !raw.trim()) continue;
    // A pasted PEM often carries surrounding whitespace/newlines; trim only the
    // edges so the internal line breaks survive.
    out[name] = raw.trim();
  }
  return out;
}

// ---------------------------------------------------------------------------
// Hostname / URI helpers (pure)
// ---------------------------------------------------------------------------

export function isValidHostname(host: string): boolean {
  if (!host || host.length > 253) return false;
  // Optional leading wildcard is intentionally NOT accepted: the value is
  // matched against the hostname a provider reports, and a wildcard there would
  // turn an allowlist into "any subdomain of anyone's domain".
  return /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host) || host === 'localhost';
}

export function isLoopbackHostname(host: string): boolean {
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
}

/** Origin of a configured callback URL, or null when it is not a valid URL. */
export function callbackOrigin(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * A callback URL is only usable when its origin is one the deployment owns.
 * Without this an administrator (or an attacker with a stolen Super Admin
 * session) could point the flow — and the code exchange — at a domain that
 * receives our client secret's authorization codes.
 */
export function isAllowedCallbackUrl(value: unknown, allowedOrigins: string[]): boolean {
  const origin = callbackOrigin(value);
  if (!origin) return false;
  const allowed = new Set(allowedOrigins.map((entry) => normaliseOrigin(entry)).filter(Boolean));
  return allowed.has(normaliseOrigin(origin) as string);
}

function normaliseOrigin(value: string): string | null {
  try {
    const parsed = new URL(value.trim());
    const port = parsed.port && !isDefaultPort(parsed.protocol, parsed.port) ? `:${parsed.port}` : '';
    return `${parsed.protocol}//${parsed.hostname.toLowerCase()}${port}`;
  } catch {
    return null;
  }
}

function isDefaultPort(protocol: string, port: string): boolean {
  return (protocol === 'https:' && port === '443') || (protocol === 'http:' && port === '80');
}

// ---------------------------------------------------------------------------
// Validation / activation rules
// ---------------------------------------------------------------------------

export interface CredentialFact {
  name: string;
  required: boolean;
  present: boolean;
  active: boolean;
  readable: boolean;
}

export interface ProviderValidationInput {
  enabled?: boolean;
  config: Record<string, unknown>;
  credentials: CredentialFact[];
  /** Origins the deployment owns (FRONTEND_URL and loopback in development). */
  allowedCallbackOrigins?: string[];
}

export interface ProviderValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Structural validation — the half of "configuration validation" that can be
 * decided without a network call. The service follows with connection probes
 * and merges any failures in.
 */
export function validateProviderConfiguration(id: AuthProviderId, input: ProviderValidationInput): ProviderValidationResult {
  const descriptor = AUTH_PROVIDERS[id];
  const errors: string[] = [];
  const warnings: string[] = [];
  const config = normaliseProviderConfig(id, input.config);

  for (const field of descriptor.fields) {
    if (field.secret) {
      const fact = input.credentials.find((c) => c.name === field.name);
      if (field.required && (!fact || !fact.present)) {
        errors.push(`${field.label} is not configured.`);
      } else if (fact && fact.present && !fact.readable) {
        errors.push(`${field.label} is stored but cannot be decrypted with the current vault key. Re-save it.`);
      } else if (fact && fact.present && !fact.active) {
        errors.push(`${field.label} is deactivated.`);
      }
      continue;
    }
    if (field.required) {
      const value = config[field.name];
      const empty = value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
      if (empty) errors.push(`${field.label} is required.`);
    }
  }

  if (id === 'google') {
    const clientId = String(config.clientId ?? '');
    if (clientId && !/^[0-9]{6,}-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i.test(clientId)) {
      errors.push('Google OAuth Client ID does not look like a Google client ID (expected …apps.googleusercontent.com).');
    }
  }

  if (id === 'apple') {
    const servicesId = String(config.servicesId ?? '');
    const teamId = String(config.teamId ?? '');
    const keyId = String(config.keyId ?? '');
    if (servicesId && !/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(servicesId)) {
      errors.push('Apple Services ID must be a reverse-DNS identifier, e.g. com.example.wmpc.web.');
    }
    if (teamId && !/^[A-Z0-9]{10}$/.test(teamId)) errors.push('Apple Team ID must be 10 uppercase letters/digits.');
    if (keyId && !/^[A-Z0-9]{10}$/.test(keyId)) errors.push('Apple Key ID must be 10 uppercase letters/digits.');
  }

  if (id === 'recaptcha') {
    const version = String(config.version ?? '');
    if (version && !['v2', 'v3'].includes(version)) errors.push('reCAPTCHA mode must be v2 or v3.');
    if (version === 'v3') {
      const score = Number(config.minScore);
      if (!Number.isFinite(score) || score < 0 || score > 1) {
        errors.push('reCAPTCHA v3 requires a minimum score between 0 and 1.');
      } else if (score < 0.5) {
        warnings.push('A minimum score below 0.5 accepts most automated traffic; 0.5 or higher is recommended.');
      }
    }
    const action = String(config.expectedAction ?? '');
    if (action && !/^[A-Za-z0-9_/-]{1,100}$/.test(action)) {
      errors.push('Expected action prefix may only contain letters, digits, underscore and slash.');
    }
    checkSiteKey(String(config.siteKey ?? ''), errors);
    checkHostnames(config.allowedHostnames, 'Allowed hostnames', errors);
  }

  if (id === 'turnstile') {
    checkSiteKey(String(config.siteKey ?? ''), errors);
    checkHostnames(config.allowedHostnames, 'Allowed hostnames', errors);
  }

  if (descriptor.category === 'social') {
    const redirect = config.redirectUri;
    if (typeof redirect === 'string' && redirect) {
      try {
        const parsed = new URL(redirect);
        if (parsed.protocol === 'http:' && !isLoopbackHostname(parsed.hostname)) {
          errors.push('The redirect URL must use https (http is only allowed for localhost).');
        }
      } catch {
        errors.push('The redirect URL must be a valid absolute URL.');
      }
      if (!isAllowedCallbackUrl(redirect, input.allowedCallbackOrigins ?? [])) {
        errors.push(
          `The redirect URL must be an absolute URL on an allowed platform origin (${(input.allowedCallbackOrigins ?? []).join(', ') || 'no origins configured'}).`,
        );
      }
      // The OAuth provider must return to the callback handler itself, not
      // merely any URL on a deployment-owned origin. Otherwise a typo such as
      // /login can strand an authorization code at an unrelated route, and
      // broad origin-only validation weakens the callback allowlist contract.
      try {
        const parsed = new URL(redirect);
        const expectedPath = `/api/v1/auth/oauth/${id}/callback`;
        if (parsed.pathname.replace(/\/$/, '') !== expectedPath || parsed.search) {
          errors.push(`The redirect URL must use the WMPC ${id} OAuth callback path (${expectedPath}) and must not contain a query string.`);
        }
      } catch {
        // The absolute URL error above is the more useful message.
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

function checkSiteKey(siteKey: string, errors: string[]): void {
  if (!siteKey) return;
  if (siteKey.length < 10 || !/^[A-Za-z0-9_-]+$/.test(siteKey)) {
    errors.push('The site key is not a valid public provider key.');
  }
}

function checkHostnames(value: unknown, label: string, errors: string[]): void {
  const list = Array.isArray(value) ? value : [];
  if (list.length === 0) return; // required-ness is handled by the generic check
  for (const host of list) {
    if (!isValidHostname(String(host))) errors.push(`${label}: "${String(host)}" is not a valid hostname.`);
  }
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

export type ProviderState = 'disabled' | 'incomplete' | 'configured' | 'error';

export interface ProviderStateInput extends ProviderValidationInput {
  enabled: boolean;
  /**
   * False when no configuration row exists at all — a fresh installation.
   * Requirement §6: every provider starts `disabled`, not "incomplete", until
   * an administrator saves something.
   */
  hasStoredConfiguration?: boolean;
  /** Result of the last successful validation, or null when never validated. */
  lastValidationOk: boolean | null;
  lastError?: string | null;
  /**
   * True when config/credentials changed after the last validation. An enabled
   * provider in this state is reported as `error` and fails closed at runtime
   * until the administrator validates again.
   */
  validationStale?: boolean;
}

export interface ProviderStateResult {
  state: ProviderState;
  notes: string[];
  validation: ProviderValidationResult;
}

/**
 * Fold stored facts into one honest state.
 * Precedence: error > incomplete > disabled > configured.
 *  · error       — enabled but unusable, validation failed, or credentials changed.
 *  · incomplete  — a required field/credential is missing.
 *  · disabled    — switched off and not yet fully validated.
 *  · configured  — complete and validated (enabled says whether it is live).
 */
export function computeProviderState(id: AuthProviderId, input: ProviderStateInput): ProviderStateResult {
  const validation = validateProviderConfiguration(id, input);
  const notes: string[] = [];
  const unreadable = input.credentials.some((c) => c.present && c.required && !c.readable);
  const missing = !validation.ok;

  let state: ProviderState;
  if (input.hasStoredConfiguration === false) {
    state = 'disabled';
    notes.push('Disabled by default. Configure credentials, validate, then enable it.');
  } else if (input.enabled && input.validationStale) {
    state = 'error';
    notes.push('Configuration changed after the last validation. Validation must pass again before the provider can be used.');
  } else if (input.enabled && missing) {
    state = 'error';
    notes.push('This provider is enabled but is no longer correctly configured, so it is refusing traffic.');
  } else if (input.enabled && input.lastValidationOk !== true) {
    state = 'error';
    notes.push('This provider is enabled but has not passed validation, so it is refusing traffic until it does.');
  } else if (missing) {
    state = 'incomplete';
  } else if (input.lastValidationOk === false) {
    // A validation was attempted and failed (e.g. the provider rejected the
    // secret, or could not be reached). That is an error to fix, not "off".
    state = 'error';
    if (input.lastError) notes.push(input.lastError);
  } else if (input.lastError && input.enabled) {
    state = 'error';
    notes.push(input.lastError);
  } else if (!input.enabled && input.lastValidationOk !== true) {
    state = 'disabled';
  } else {
    state = 'configured';
  }

  if (unreadable) notes.push('A stored credential cannot be decrypted under the current vault key; re-save it.');
  if (input.lastValidationOk === true && !input.enabled && state === 'configured') {
    notes.push('Configuration is valid and the provider is ready; it stays off until an administrator enables it.');
  }
  if (input.lastValidationOk !== true && state !== 'configured' && !notes.length) {
    notes.push('Not validated yet.');
  }
  return { state, notes, validation };
}

// ---------------------------------------------------------------------------
// Runtime: bot protection provider resolution
// ---------------------------------------------------------------------------

export interface BotProviderRuntime {
  state: ProviderState;
  enabled: boolean;
  config: Record<string, unknown>;
}

export interface BotChallenge {
  provider: BotProviderId;
  siteKey: string;
  version?: 'v2' | 'v3';
  action?: string;
  minScore?: number;
  allowedHostnames: string[];
  form: ProtectedForm;
}

export interface BotVerificationRequirement {
  provider: BotProviderId;
  secretKeyRef: string;
  config: Record<string, unknown>;
  form: ProtectedForm;
}

function providerProtectsForm(id: BotProviderId, config: Record<string, unknown>, form: ProtectedForm): boolean {
  const flag =
    form === 'login' ? 'protectLogin' : form === 'register' ? 'protectRegistration' : 'protectPasswordReset';
  // Defaults are `true`; only an explicit false exempts the form.
  return config[flag] !== false;
}

/** The action a reCAPTCHA v3 token must carry for a form. */
export function recaptchaActionFor(config: Record<string, unknown>, form: ProtectedForm): string {
  const prefix = String(config.expectedAction ?? 'wmpc_auth').trim() || 'wmpc_auth';
  return `${prefix}_${form}`;
}

/**
 * Resolve exactly one challenge provider per protected form.
 *
 * This is the explicit provider-selection policy required by §7: reCAPTCHA and
 * Turnstile are evaluated in a fixed order, so two widgets can never be
 * rendered for the same form, and the client never decides which provider to
 * use. The backend endpoint verifies against the same resolution.
 */
export function resolveBotProtection(
  providers: Partial<Record<BotProviderId, BotProviderRuntime>>,
): Record<ProtectedForm, BotChallenge | null> {
  const result = {} as Record<ProtectedForm, BotChallenge | null>;
  for (const form of PROTECTED_FORMS) {
    result[form] = null;
    for (const id of BOT_PROTECTION_PRECEDENCE) {
      const runtime = providers[id];
      if (!runtime || !runtime.enabled || runtime.state !== 'configured') continue;
      if (!providerProtectsForm(id, runtime.config, form)) continue;
      const siteKey = String(runtime.config.siteKey ?? '');
      if (!siteKey) continue;
      const allowedHostnames = Array.isArray(runtime.config.allowedHostnames)
        ? runtime.config.allowedHostnames.map(String)
        : [];
      result[form] =
        id === 'recaptcha'
          ? {
              provider: 'recaptcha',
              form,
              siteKey,
              version: (String(runtime.config.version ?? 'v3') as 'v2' | 'v3'),
              action: recaptchaActionFor(runtime.config, form),
              minScore: Number(runtime.config.minScore ?? 0.5),
              allowedHostnames,
            }
          : { provider: 'turnstile', form, siteKey, allowedHostnames };
      break;
    }
  }
  return result;
}

/** The verification requirement for one form, or null when it is unprotected. */
export function botVerificationRequirement(
  providers: Partial<Record<BotProviderId, BotProviderRuntime>>,
  form: ProtectedForm,
): BotVerificationRequirement | null {
  const challenge = resolveBotProtection(providers)[form];
  if (!challenge) return null;
  const runtime = providers[challenge.provider];
  if (!runtime) return null;
  return {
    provider: challenge.provider,
    secretKeyRef:
      challenge.provider === 'recaptcha'
        ? AUTH_PROVIDER_SECRET_KEYS.recaptcha.secretKey
        : AUTH_PROVIDER_SECRET_KEYS.turnstile.secretKey,
    config: runtime.config,
    form,
  };
}

export type { SocialProviderId, BotProviderId, ProtectedForm };
