import api from './api';

// ---------------------------------------------------------------------------
// Configurable authentication providers — browser client
//
// The server decides what exists: buttons render only for providers that are
// enabled AND validated, and exactly one bot-protection challenge is returned
// per form. Nothing here can turn a provider on, and no secret is ever part of
// this payload (only public site keys).
// ---------------------------------------------------------------------------

export type SocialProviderId = 'google' | 'apple';
export type BotProviderId = 'recaptcha' | 'turnstile';
export type ProtectedForm = 'login' | 'register' | 'password_reset';

export interface BotChallenge {
  provider: BotProviderId;
  siteKey: string;
  version?: 'v2' | 'v3';
  action?: string;
  minScore?: number;
}

export interface PublicAuthProviders {
  socialLogin: Record<SocialProviderId, { enabled: boolean; label: string }>;
  botProtection: {
    forms: Record<ProtectedForm, BotChallenge | null>;
  };
}

const EMPTY: PublicAuthProviders = {
  socialLogin: {
    google: { enabled: false, label: 'Google Login' },
    apple: { enabled: false, label: 'Apple Login' },
  },
  botProtection: { forms: { login: null, register: null, password_reset: null } },
};

/**
 * Trust nothing about the payload's shape.
 *
 * The endpoint decides which providers are enabled, but a missing, empty or
 * unexpected body must degrade to "no social buttons, no widget" rather than
 * crash the page. It used to be passed straight through, so a response of `[]`
 * (or any object without `socialLogin`) made `config.socialLogin[id]` throw
 * inside `Array.prototype.filter` and took the whole sign-in page down with
 * "a client-side exception has occurred". The email/password form must keep
 * working regardless; the backend still enforces its own configuration.
 */
function normaliseProviders(raw: unknown): PublicAuthProviders {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return EMPTY;
  const value = raw as Partial<PublicAuthProviders>;
  const social = (value.socialLogin && typeof value.socialLogin === 'object' && !Array.isArray(value.socialLogin))
    ? value.socialLogin as Partial<PublicAuthProviders['socialLogin']>
    : {};
  const forms = (value.botProtection && typeof value.botProtection === 'object' && value.botProtection.forms && typeof value.botProtection.forms === 'object')
    ? value.botProtection.forms
    : {};
  return {
    socialLogin: {
      google: { ...EMPTY.socialLogin.google, ...(social.google ?? {}) },
      apple: { ...EMPTY.socialLogin.apple, ...(social.apple ?? {}) },
    },
    botProtection: { forms: { ...EMPTY.botProtection.forms, ...forms } },
  };
}

let cache: Promise<PublicAuthProviders> | null = null;

/**
 * Fetched once per page load. A failure is deliberately non-fatal: no button
 * and no widget render, and the email/password form continues to work — the
 * backend still enforces whatever it has configured.
 */
export function getPublicAuthProviders(options: { refresh?: boolean } = {}): Promise<PublicAuthProviders> {
  if (options.refresh) cache = null;
  if (!cache) {
    cache = api
      .get('/auth/providers')
      .then((response) => normaliseProviders(response.data?.data))
      .catch(() => EMPTY);
  }
  return cache;
}

/** Test helper: drop the memoised config. */
export function resetPublicAuthProvidersCache(): void {
  cache = null;
}

/** Only a site-relative path is carried through the OAuth round trip. */
export function safeRelativePath(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null;
  return value;
}

/**
 * Absolute URL that starts the flow. It is a full-page navigation so the
 * provider's authorization code never passes through JavaScript.
 */
export function oauthStartUrl(provider: SocialProviderId, redirectTo?: string | null): string {
  const base = `/api/v1/auth/oauth/${provider}/start`;
  const next = safeRelativePath(redirectTo);
  return next ? `${base}?redirect=${encodeURIComponent(next)}` : base;
}

/**
 * Short, user-facing explanations for the safe error codes the backend places
 * on the login redirect. Provider error bodies are never surfaced.
 */
const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  access_denied: 'Sign-in was cancelled before it completed.',
  invalid_state: 'That sign-in attempt expired or was already used. Please start again.',
  provider_disabled: 'This sign-in method is not enabled on this platform.',
  provider_error: 'The sign-in provider reported a problem. Please try again.',
  account_exists: 'An account with this email already exists. Sign in with your password, then link this provider from your account settings.',
  account_inactive: 'This account is not active. Please contact support.',
  identity_already_linked: 'That provider account is already linked to a different user.',
  email_required: 'The provider did not share an email address, so an account could not be created.',
  oauth_failed: 'We could not complete sign-in with that provider. Please try again or use your password.',
};

export function oauthErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return OAUTH_ERROR_MESSAGES[code] ?? OAUTH_ERROR_MESSAGES.oauth_failed;
}
