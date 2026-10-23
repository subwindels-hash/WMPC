// ============================================================
// WMPC — Authentication provider constants
//
// One vocabulary for the four providers the Super Admin can configure:
// Google OAuth, Apple OAuth (Sign in with Apple), Google reCAPTCHA and
// Cloudflare Turnstile.
//
// Deliberately dependency-free so both the pure registry and the database
// service can import it without pulling Prisma (or a provider SDK) in.
// ============================================================

/** Public ids used in URLs, config rows and audit metadata. */
export type AuthProviderId = 'google' | 'apple' | 'recaptcha' | 'turnstile';

export type SocialProviderId = Extract<AuthProviderId, 'google' | 'apple'>;
export type BotProviderId = Extract<AuthProviderId, 'recaptcha' | 'turnstile'>;

/** Values stored in `auth_provider_configs.provider`. */
export type ProviderDbValue = 'GOOGLE_OAUTH' | 'APPLE_OAUTH' | 'RECAPTCHA' | 'TURNSTILE';

export const AUTH_PROVIDER_IDS: readonly AuthProviderId[] = ['google', 'apple', 'recaptcha', 'turnstile'];

export const SOCIAL_PROVIDER_IDS: readonly SocialProviderId[] = ['google', 'apple'];
export const BOT_PROVIDER_IDS: readonly BotProviderId[] = ['recaptcha', 'turnstile'];

export const PROVIDER_DB_VALUE: Record<AuthProviderId, ProviderDbValue> = {
  google: 'GOOGLE_OAUTH',
  apple: 'APPLE_OAUTH',
  recaptcha: 'RECAPTCHA',
  turnstile: 'TURNSTILE',
};

export const PROVIDER_FROM_DB: Record<ProviderDbValue, AuthProviderId> = {
  GOOGLE_OAUTH: 'google',
  APPLE_OAUTH: 'apple',
  RECAPTCHA: 'recaptcha',
  TURNSTILE: 'turnstile',
};

/**
 * Vault keys. Every credential is encrypted at rest by the platform's existing
 * `secret_entries` vault (AES-256-GCM under SECRETS_MASTER_KEY) and is
 * write-only through the API. Nothing here is ever read from the environment:
 * the whole point of this feature is that a Super Admin can change (and
 * disable) these without a redeploy.
 */
export const AUTH_PROVIDER_SECRET_KEYS = {
  google: { clientSecret: 'auth.google.oauth_client_secret' },
  apple: { privateKey: 'auth.apple.oauth_private_key' },
  recaptcha: { secretKey: 'auth.recaptcha.secret_key' },
  turnstile: { secretKey: 'auth.turnstile.secret_key' },
} as const;

/** Every vault key the feature manages — used for overviews and tests. */
export function allAuthProviderSecretKeys(): string[] {
  return Object.values(AUTH_PROVIDER_SECRET_KEYS).flatMap((entry) => Object.values(entry));
}

/** Public forms bot protection can apply to. */
export type ProtectedForm = 'login' | 'register' | 'password_reset';
export const PROTECTED_FORMS: readonly ProtectedForm[] = ['login', 'register', 'password_reset'];

export const PROTECTED_FORM_LABELS: Record<ProtectedForm, string> = {
  login: 'Sign in',
  register: 'Registration',
  password_reset: 'Password recovery',
};

/**
 * Explicit provider-selection policy.
 *
 * Requirements say the two bot-protection providers must never render on the
 * same form. Rather than let both clients decide, the backend resolves exactly
 * one provider per form and publishes that decision. Precedence is fixed and
 * deterministic: Google reCAPTCHA wins over Cloudflare Turnstile whenever both
 * are enabled *and* enabled for that form. The administrator can therefore
 * switch from one to the other by disabling reCAPTCHA for a form (or outright),
 * and the losing provider is never rendered.
 */
export const BOT_PROTECTION_PRECEDENCE: readonly BotProviderId[] = ['recaptcha', 'turnstile'];

/** Header/body locations a client may supply a challenge token in. */
export const BOT_TOKEN_HEADER = 'x-wmpc-captcha-token';
export const BOT_TOKEN_BODY_FIELD = 'captchaToken';

/** How long an OAuth authorization attempt stays valid. */
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
/** How long a one-time login code is valid before the client must restart. */
export const OAUTH_LOGIN_CODE_TTL_MS = 2 * 60 * 1000;
/** Challenge tokens are single-use; remember them for at least token lifetime. */
export const BOT_TOKEN_REPLAY_TTL_MS = 15 * 60 * 1000;
