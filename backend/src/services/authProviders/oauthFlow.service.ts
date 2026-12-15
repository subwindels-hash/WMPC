// ============================================================
// WMPC — Google / Apple OAuth authorization-code flow
//
// Production authorization-code flow with:
//   · server-side state (256-bit, hashed at rest, single-use, 10-minute TTL),
//   · PKCE S256 on both providers,
//   · a nonce whose hash is stored server-side and matched against the ID
//     token claim,
//   · token exchange performed server-side only; the client secret (Google) or
//     the .p8 key (Apple) never leaves this process, and the access/refresh
//     tokens returned by the provider are discarded after the ID token is read,
//   · full ID-token verification (RS256 signature against the provider JWKS,
//     issuer, audience, azp, exp/iat/nbf, nonce),
//   · one-time login code → SPA exchange, so no token ever appears in a URL or
//     browser history,
//   · explicit account linking only from an authenticated session. A verified
//     social email NEVER auto-links to an existing password account: that is
//     the classic pre-hijack/account-takeover bug.
// ============================================================

import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, getServiceContext, withTenantId } from '../../config/database.js';
import { env } from '../../config/env.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { hashPassword } from '../../utils/hash.js';
import { secretsMasterKey } from '../secretsKeyManagement.service.js';
import {
  authIdentityContext,
  issueSessionForUser,
  issueEmailVerification,
  resolveRegistrationTenantId,
  type LoginResult,
} from '../auth.service.js';
import {
  OAUTH_LOGIN_CODE_TTL_MS,
  OAUTH_STATE_TTL_MS,
  type ProviderDbValue,
  type SocialProviderId,
} from './authProvider.constants.js';
import {
  getSocialProviderRuntime,
  allowedCallbackOrigins,
} from './authProviderConfig.service.js';
import { isAllowedCallbackUrl } from './authProvider.registry.js';
import type { FetchLike } from './botVerification.js';
import {
  base64UrlEncode,
  buildAppleClientSecret,
  createJwksCache,
  createPkcePair,
  openFlowSecret,
  randomToken,
  sealFlowSecret,
  sha256Hex,
  verifyIdToken,
  type Jwk,
  type VerifiedIdToken,
} from './authProvider.crypto.js';

const prisma = new PrismaClient(prismaClientOptions());

// ---------------------------------------------------------------------------
// Provider endpoints
// ---------------------------------------------------------------------------

export const GOOGLE_ENDPOINTS = {
  issuer: 'https://accounts.google.com',
  authorization: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  jwks: 'https://www.googleapis.com/oauth2/v3/certs',
} as const;

export const APPLE_ENDPOINTS = {
  issuer: 'https://appleid.apple.com',
  authorization: 'https://appleid.apple.com/auth/authorize',
  token: 'https://appleid.apple.com/auth/token',
  jwks: 'https://appleid.apple.com/auth/keys',
} as const;

const googleJwks = createJwksCache({ url: GOOGLE_ENDPOINTS.jwks });
const appleJwks = createJwksCache({ url: APPLE_ENDPOINTS.jwks });

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/**
 * A failure that is safe to surface as a short query-string code on the login
 * page. The message/detail stays server-side: provider error bodies can contain
 * request metadata we do not want reflected into a URL.
 */
export class OAuthFlowError extends Error {
  code: string;
  provider: SocialProviderId;
  constructor(code: string, provider: SocialProviderId, message?: string) {
    super(message ?? code);
    this.name = 'OAuthFlowError';
    this.code = code;
    this.provider = provider;
  }
}

export interface OAuthDeps {
  fetchImpl?: FetchLike;
  clock?: () => number;
  /** Explicit JWKS for tests; production uses the cached provider endpoint. */
  googleKeys?: Jwk[];
  appleKeys?: Jwk[];
  endpoints?: { googleAuthorization?: string; appleAuthorization?: string; googleToken?: string; appleToken?: string };
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/**
 * Only a site-relative path is accepted as a post-login destination. An
 * absolute URL here would turn the OAuth start endpoint into an open redirect.
 */
export function safeRelativePath(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null;
  if (trimmed.length > 512 || /[\r\n]/.test(trimmed)) return null;
  return trimmed;
}

function providerDbValue(provider: SocialProviderId): ProviderDbValue {
  return provider === 'google' ? 'GOOGLE_OAUTH' : 'APPLE_OAUTH';
}

function truthyClaim(value: unknown): boolean {
  return value === true || value === 'true' || value === 1 || value === '1';
}

function claimString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

// ---------------------------------------------------------------------------
// Authorization URL
// ---------------------------------------------------------------------------

export function buildAuthorizationUrl(input: {
  provider: SocialProviderId;
  config: Record<string, unknown>;
  state: string;
  nonce: string;
  codeChallenge: string;
  endpoints?: OAuthDeps['endpoints'];
}): string {
  const { provider, config, state, nonce, codeChallenge } = input;
  if (provider === 'google') {
    const url = new URL(input.endpoints?.googleAuthorization ?? GOOGLE_ENDPOINTS.authorization);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', String(config.clientId ?? ''));
    url.searchParams.set('redirect_uri', String(config.redirectUri ?? ''));
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);
    url.searchParams.set('nonce', nonce);
    url.searchParams.set('code_challenge', codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    url.searchParams.set('access_type', 'online');
    url.searchParams.set('prompt', 'select_account');
    return url.toString();
  }
  const url = new URL(input.endpoints?.appleAuthorization ?? APPLE_ENDPOINTS.authorization);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', String(config.servicesId ?? ''));
  url.searchParams.set('redirect_uri', String(config.redirectUri ?? ''));
  url.searchParams.set('scope', 'name email');
  // Apple returns the user's name/email once, on first authorization, and only
  // through a cross-site POST — hence form_post.
  url.searchParams.set('response_mode', 'form_post');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

export interface BeginOauthInput {
  redirectAfter?: string | null;
  linkUserId?: number | null;
  ipAddress?: string;
  userAgent?: string;
  deps?: OAuthDeps;
}

/** Create the server-side state row and return the provider's authorize URL. */
export async function beginOauth(provider: SocialProviderId, input: BeginOauthInput = {}): Promise<string> {
  // Throws when the provider is off or not validated (fail closed).
  const runtime = await getSocialProviderRuntime(provider);
  const redirectUri = String(runtime.config.redirectUri ?? '');
  if (!isAllowedCallbackUrl(redirectUri, allowedCallbackOrigins())) {
    throw createError(503, 'PROVIDER_MISCONFIGURED', 'The configured redirect URL is not on an allowed platform origin');
  }

  const state = randomToken(32);
  const nonce = randomToken(32);
  const pkce = createPkcePair();
  const masterKey = secretsMasterKey();
  const expiresAt = new Date(Date.now() + OAUTH_STATE_TTL_MS);

  await withTenantContext(authIdentityContext(), async (tx) => {
    // Opportunistic cleanup: expired rows are useless, and keeping them would
    // slowly turn the table into a log of login attempts.
    await tx.oauthAuthorizationRequest.deleteMany({
      where: { expires_at: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
    });
    await tx.oauthAuthorizationRequest.create({
      data: {
        state_hash: sha256Hex(state),
        provider: providerDbValue(provider),
        intent: input.linkUserId ? 'LINK' : 'LOGIN',
        code_verifier_encrypted: sealFlowSecret(pkce.verifier, masterKey),
        nonce_hash: sha256Hex(nonce),
        redirect_after: safeRelativePath(input.redirectAfter),
        link_user_id: input.linkUserId ?? null,
        ip_address: input.ipAddress ?? null,
        user_agent: input.userAgent?.slice(0, 300) ?? null,
        expires_at: expiresAt,
      },
    });
  });

  return buildAuthorizationUrl({
    provider,
    config: runtime.config,
    state,
    nonce,
    codeChallenge: pkce.challenge,
    endpoints: input.deps?.endpoints,
  });
}

// ---------------------------------------------------------------------------
// Token exchange
// ---------------------------------------------------------------------------

interface ExchangedTokens {
  idToken: string;
  /** Kept only long enough to read the ID token; never returned or stored. */
  raw: Record<string, unknown>;
}

async function exchangeAuthorizationCode(
  provider: SocialProviderId,
  input: {
    code: string;
    verifier: string;
    config: Record<string, unknown>;
    clientSecret?: string;
    privateKey?: string;
    deps?: OAuthDeps;
  },
): Promise<ExchangedTokens> {
  const { code, verifier, config, deps } = input;
  const fetchImpl = deps?.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
  const body = new URLSearchParams();
  if (provider === 'google') {
    body.set('code', code);
    body.set('client_id', String(config.clientId ?? ''));
    body.set('client_secret', input.clientSecret ?? '');
    body.set('redirect_uri', String(config.redirectUri ?? ''));
    body.set('grant_type', 'authorization_code');
    body.set('code_verifier', verifier);
  } else {
    const clientSecret = buildAppleClientSecret({
      teamId: String(config.teamId ?? ''),
      keyId: String(config.keyId ?? ''),
      servicesId: String(config.servicesId ?? ''),
      privateKeyPem: input.privateKey ?? '',
      clock: deps?.clock,
    });
    body.set('code', code);
    body.set('client_id', String(config.servicesId ?? ''));
    body.set('client_secret', clientSecret);
    body.set('redirect_uri', String(config.redirectUri ?? ''));
    body.set('grant_type', 'authorization_code');
    body.set('code_verifier', verifier);
  }

  const endpoint =
    provider === 'google'
      ? deps?.endpoints?.googleToken ?? GOOGLE_ENDPOINTS.token
      : deps?.endpoints?.appleToken ?? APPLE_ENDPOINTS.token;

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: body.toString(),
  });
  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }
  if (!response.ok) {
    // Provider error bodies can echo the request; never pass them through.
    throw new OAuthFlowError('TOKEN_EXCHANGE_FAILED', provider, `Token endpoint returned HTTP ${response.status}`);
  }
  const idToken = claimString(payload.id_token);
  if (!idToken) throw new OAuthFlowError('TOKEN_EXCHANGE_FAILED', provider, 'Token response contained no ID token');
  return { idToken, raw: payload };
}

// ---------------------------------------------------------------------------
// ID-token verification and profile extraction
// ---------------------------------------------------------------------------

export interface OAuthProfile {
  provider: SocialProviderId;
  providerAccountId: string;
  email: string | null;
  emailVerified: boolean;
  firstName: string | null;
  lastName: string | null;
  picture: string | null;
  isPrivateRelay: boolean;
}

export interface VerifyProviderTokenInput {
  provider: SocialProviderId;
  idToken: string;
  config: Record<string, unknown>;
  nonceHash: string;
  deps?: OAuthDeps;
  /** Apple sends the name only on the first authorization, in a form field. */
  appleUserJson?: string | null;
}

export async function verifyProviderIdToken(input: VerifyProviderTokenInput): Promise<{ claims: VerifiedIdToken; profile: OAuthProfile }> {
  const { provider, idToken, config, deps } = input;
  let keys = provider === 'google' ? deps?.googleKeys : deps?.appleKeys;
  if (!keys) {
    const cache = provider === 'google' ? googleJwks : appleJwks;
    try {
      keys = await cache.get();
    } catch (error) {
      throw new OAuthFlowError('PROVIDER_UNAVAILABLE', provider, (error as Error).message);
    }
  }

  const audience = provider === 'google' ? String(config.clientId ?? '') : String(config.servicesId ?? '');
  let verified: VerifiedIdToken;
  try {
    verified = verifyIdToken(idToken, {
      jwks: keys,
      issuer: provider === 'google' ? GOOGLE_ENDPOINTS.issuer : APPLE_ENDPOINTS.issuer,
      audience,
      nonceHash: input.nonceHash,
      requireAuthorizedParty: true,
      clock: deps?.clock,
      maxAgeSeconds: 10 * 60,
    });
  } catch (error) {
    // A key rotation between the JWKS fetch and verification is handled by one
    // forced refresh — but never more, or an attacker could force a fetch loop.
    if ((error as { code?: string }).code === 'UNKNOWN_SIGNING_KEY' && !deps?.googleKeys && !deps?.appleKeys) {
      const cache = provider === 'google' ? googleJwks : appleJwks;
      const refreshed = await cache.get(true);
      try {
        verified = verifyIdToken(idToken, {
          jwks: refreshed,
          issuer: provider === 'google' ? GOOGLE_ENDPOINTS.issuer : APPLE_ENDPOINTS.issuer,
          audience,
          nonceHash: input.nonceHash,
          requireAuthorizedParty: true,
          clock: deps?.clock,
          maxAgeSeconds: 10 * 60,
        });
      } catch (retryError) {
        throw new OAuthFlowError('INVALID_ID_TOKEN', provider, (retryError as Error).message);
      }
    } else {
      throw new OAuthFlowError(
        (error as { code?: string }).code === 'TOKEN_EXPIRED' ? 'TOKEN_EXPIRED' : 'INVALID_ID_TOKEN',
        provider,
        (error as Error).message,
      );
    }
  }

  const claims = verified.payload;
  const providerAccountId = claimString(claims.sub);
  if (!providerAccountId) throw new OAuthFlowError('INVALID_ID_TOKEN', provider, 'ID token has no subject');

  const email = claimString(claims.email)?.toLowerCase() ?? null;
  const emailVerified = provider === 'google' ? truthyClaim(claims.email_verified) : truthyClaim(claims.email_verified);

  let firstName = claimString(claims.given_name);
  let lastName = claimString(claims.family_name);
  if (provider === 'google') {
    const fullName = claimString(claims.name);
    if ((!firstName || !lastName) && fullName) {
      const parts = fullName.split(/\s+/);
      firstName = firstName ?? parts[0] ?? null;
      lastName = lastName ?? (parts.length > 1 ? parts.slice(1).join(' ') : null);
    }
  } else if (provider === 'apple' && input.appleUserJson) {
    // Apple sends this ONLY on the first authorization. Treat it as user input:
    // parse defensively, cap lengths, and never let it override the verified
    // email from the ID token.
    try {
      const parsed = JSON.parse(input.appleUserJson) as { name?: { firstName?: unknown; lastName?: unknown } };
      const first = typeof parsed?.name?.firstName === 'string' ? parsed.name.firstName.trim().slice(0, 100) : '';
      const last = typeof parsed?.name?.lastName === 'string' ? parsed.name.lastName.trim().slice(0, 100) : '';
      if (first) firstName = first;
      if (last) lastName = last;
    } catch {
      // An unparseable `user` field is not fatal: name is optional.
    }
  }

  const isPrivateRelay =
    provider === 'apple' &&
    (truthyClaim(claims.is_private_email) || Boolean(email && email.endsWith('@privaterelay.appleid.com')));

  return {
    claims: verified,
    profile: {
      provider,
      providerAccountId,
      email,
      emailVerified,
      firstName: firstName ? firstName.slice(0, 100) : null,
      lastName: lastName ? lastName.slice(0, 100) : null,
      picture: claimString(claims.picture),
      isPrivateRelay,
    },
  };
}

// ---------------------------------------------------------------------------
// Account resolution / linking
// ---------------------------------------------------------------------------

type UserWithRole = {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
  /**
   * `loadUser` uses `findUnique({ include: { role: true } })`, which selects
   * every scalar column — `country_code` included. It was missing from this
   * alias, so an OAuth sign-in could not satisfy `SessionUser` (which the
   * shared session issuer reports as `countryCode`).
   */
  country_code: string | null;
  account_status: string;
  tenant_id: number | null;
  /** Same drift as `country_code`: `SessionUser` requires the token version, and `loadUser`'s `findUnique` selects every scalar column, so the alias must expose it too. */
  auth_token_version: number;
  email_verified: boolean;
  role_id: number;
  role: { name: string };
};

async function loadUser(userId: number): Promise<UserWithRole | null> {
  return withTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({ where: { id: userId }, include: { role: true } }),
  );
}

async function findIdentity(provider: SocialProviderId, providerAccountId: string) {
  return withTenantContext(authIdentityContext(), (tx) =>
    tx.oauthIdentity.findUnique({
      where: { provider_provider_account_id: { provider: providerDbValue(provider), provider_account_id: providerAccountId } },
    }),
  );
}

async function createSocialUser(
  profile: OAuthProfile,
  userAgent: string | undefined,
): Promise<UserWithRole & { created: boolean }> {
  // Social-only accounts still need a password_hash (the column is NOT NULL and
  // every existing code path assumes one). We store a bcrypt hash of 48 random
  // bytes whose plaintext is discarded, so password sign-in for this account is
  // computationally impossible until the user sets a password.
  if (!profile.email) {
    throw new OAuthFlowError('EMAIL_REQUIRED', profile.provider, 'The provider did not return an email address');
  }

  const existing = await withTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({ where: { email: profile.email as string }, include: { role: true } }),
  );
  if (existing) {
    // Deliberately NOT auto-linked. Verified-email auto-linking lets whoever
    // controls the provider account take over an existing password account.
    throw new OAuthFlowError('ACCOUNT_EXISTS', profile.provider, 'An account with this email already exists');
  }

  const tenantId = await resolveRegistrationTenantId();
  try {
    const created = await withTenantContext({ ...getServiceContext('auth.oauth'), tenantId }, async (tx) => {
      const role = await tx.role.findUnique({ where: { name: 'CUSTOMER' } });
      if (!role) throw createError(500, 'ROLE_MISSING', 'The CUSTOMER role is not configured');
      const randomPassword = randomToken(48);
      const passwordHash = await hashPassword(randomPassword);
      const firstName = profile.firstName ?? 'WMPC';
      const lastName = profile.lastName ?? 'Member';
      const user = await tx.user.create({
        data: withTenantId({
          email: profile.email as string,
          password_hash: passwordHash,
          first_name: firstName,
          last_name: lastName,
          avatar_url: profile.picture,
          role_id: role.id,
          account_status: 'ACTIVE',
          email_verified: profile.emailVerified,
        }),
        include: { role: true },
      });
      await tx.oauthIdentity.create({
        data: {
          tenant_id: tenantId,
          user_id: user.id,
          provider: providerDbValue(profile.provider),
          provider_account_id: profile.providerAccountId,
          email: profile.email,
          email_verified: profile.emailVerified,
          is_private_relay: profile.isPrivateRelay,
          first_name: profile.firstName,
          last_name: profile.lastName,
          name_captured_at: profile.firstName || profile.lastName ? new Date() : null,
          last_login_at: new Date(),
        },
      });
      await tx.$executeRaw`UPDATE users SET email_verified_at=${profile.emailVerified ? new Date() : null}, account_deletion_scheduled_at=${profile.emailVerified ? null : new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)} WHERE id=${user.id}`;
      return { ...user, created: true };
    });
    if (!profile.emailVerified) {
      await issueEmailVerification(created.id).catch((error) => console.warn('[oauth] verification email issue failed', (error as Error).message));
    }
    return created;
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') {
      // A simultaneous callback created the same account; resolve it as an
      // ordinary sign-in instead of failing with a 500.
      const identity = await findIdentity(profile.provider, profile.providerAccountId);
      if (identity) {
        const user = await loadUser(identity.user_id);
        if (user) return { ...user, created: false };
      }
      throw new OAuthFlowError('ACCOUNT_EXISTS', profile.provider, 'This account is already registered');
    }
    throw error;
  }
}

async function resolveLoginUser(
  profile: OAuthProfile,
  context: { userAgent?: string },
): Promise<{ user: UserWithRole; identityId: number | null }> {
  const identity = await findIdentity(profile.provider, profile.providerAccountId);
  if (identity) {
    let user = await loadUser(identity.user_id);
    if (!user) throw new OAuthFlowError('ACCOUNT_UNAVAILABLE', profile.provider, 'Linked account no longer exists');
    if (user.account_status !== 'ACTIVE') {
      throw new OAuthFlowError('ACCOUNT_INACTIVE', profile.provider, 'This account is not active');
    }
    // A fresh, validated provider claim may prove ownership for an existing
    // linked OAuth account; an unverified claim never changes local status.
    if (profile.emailVerified && !user.email_verified && profile.email?.trim().toLowerCase() === user.email.toLowerCase()) {
      await withTenantContext(authIdentityContext(), async (tx) => {
        await tx.user.update({ where: { id: user!.id }, data: { email_verified: true, auth_token_version: { increment: 1 } } });
        await tx.$executeRaw`UPDATE users SET email_verified_at=${new Date()}, account_deletion_scheduled_at=NULL WHERE id=${user!.id}`;
        await tx.auditLog.create({ data: withTenantId({ user_id: user!.id, role: 'USER', action_type: 'EMAIL_ADDRESS_VERIFIED', entity_type: 'user', entity_id: user!.id, metadata: { provider: profile.provider, verifiedAt: new Date().toISOString() } }) });
      });
      user = await loadUser(identity.user_id);
      if (!user) throw new OAuthFlowError('ACCOUNT_UNAVAILABLE', profile.provider, 'Linked account no longer exists');
    }
    // Keep the linked identity current without overwriting a stored name.
    await withTenantContext(authIdentityContext(), (tx) =>
      tx.oauthIdentity.update({
        where: { id: identity.id },
        data: {
          last_login_at: new Date(),
          email: profile.email ?? identity.email,
          is_private_relay: identity.is_private_relay || profile.isPrivateRelay,
          ...(identity.first_name || !profile.firstName ? {} : { first_name: profile.firstName, name_captured_at: new Date() }),
          ...(identity.last_name || !profile.lastName ? {} : { last_name: profile.lastName, name_captured_at: new Date() }),
        },
      }),
    );
    return { user, identityId: identity.id };
  }

  const created = await createSocialUser(profile, context.userAgent);
  const newIdentity = await findIdentity(profile.provider, profile.providerAccountId);
  return { user: created, identityId: newIdentity?.id ?? null };
}

async function linkIdentity(
  profile: OAuthProfile,
  linkUserId: number,
): Promise<{ user: UserWithRole }> {
  const user = await loadUser(linkUserId);
  if (!user) throw new OAuthFlowError('LINK_FAILED', profile.provider, 'The account to link no longer exists');
  if (user.account_status !== 'ACTIVE') throw new OAuthFlowError('LINK_FAILED', profile.provider, 'This account is not active');

  const existing = await findIdentity(profile.provider, profile.providerAccountId);
  if (existing) {
    if (existing.user_id !== linkUserId) {
      throw new OAuthFlowError('IDENTITY_ALREADY_LINKED', profile.provider, 'This provider account is already linked to another user');
    }
    return { user };
  }

  const existingForUser = await withTenantContext(authIdentityContext(), (tx) =>
    tx.oauthIdentity.findUnique({
      where: { user_id_provider: { user_id: linkUserId, provider: providerDbValue(profile.provider) } },
    }),
  );
  if (existingForUser) {
    throw new OAuthFlowError('IDENTITY_ALREADY_LINKED', profile.provider, 'A different account is already linked to this user');
  }

  await withTenantContext(authIdentityContext(), (tx) =>
    tx.oauthIdentity.create({
      data: {
        tenant_id: user.tenant_id,
        user_id: linkUserId,
        provider: providerDbValue(profile.provider),
        provider_account_id: profile.providerAccountId,
        email: profile.email,
        email_verified: profile.emailVerified,
        is_private_relay: profile.isPrivateRelay,
        first_name: profile.firstName,
        last_name: profile.lastName,
        name_captured_at: profile.firstName || profile.lastName ? new Date() : null,
      },
    }),
  );
  await recordAdminAudit(user.id, 'auth_provider_identity_linked', 'auth_provider', null, {
    provider: profile.provider,
    emailVerified: profile.emailVerified,
  });
  return { user };
}

// ---------------------------------------------------------------------------
// Callback
// ---------------------------------------------------------------------------

export interface OAuthCallbackInput {
  code?: string | null;
  state?: string | null;
  error?: string | null;
  /** Apple form_post: JSON with name/email on first authorization. */
  user?: string | null;
  ipAddress?: string;
  userAgent?: string;
  deps?: OAuthDeps;
}

export interface OAuthCallbackResult {
  redirectUrl: string;
}

function frontendErrorUrl(provider: SocialProviderId, code: string): string {
  const base = env.FRONTEND_URL.replace(/\/+$/, '');
  const url = new URL(`${base}/login`);
  url.searchParams.set('oauth_error', code);
  url.searchParams.set('provider', provider);
  return url.toString();
}

function frontendSuccessUrl(provider: SocialProviderId, code: string, next: string | null): string {
  const base = env.FRONTEND_URL.replace(/\/+$/, '');
  const url = new URL(`${base}/auth/oauth/callback`);
  url.searchParams.set('provider', provider);
  url.searchParams.set('code', code);
  if (next) url.searchParams.set('next', next);
  return url.toString();
}

/** The provider redirected back with an error (user cancelled, etc.). */
export async function handleOauthCallback(provider: SocialProviderId, input: OAuthCallbackInput): Promise<OAuthCallbackResult> {
  const state = typeof input.state === 'string' ? input.state : '';
  if (!state) throw new OAuthFlowError('INVALID_STATE', provider, 'Missing OAuth state');

  const row = await withTenantContext(authIdentityContext(), (tx) =>
    tx.oauthAuthorizationRequest.findUnique({ where: { state_hash: sha256Hex(state) } }),
  );
  if (!row || row.provider !== providerDbValue(provider)) {
    throw new OAuthFlowError('INVALID_STATE', provider, 'Unknown or mismatched OAuth state');
  }
  if (row.expires_at.getTime() <= Date.now()) {
    throw new OAuthFlowError('INVALID_STATE', provider, 'OAuth state expired');
  }

  // Consume atomically: two concurrent callbacks with the same state must not
  // both succeed.
  const consumed = await withTenantContext(authIdentityContext(), (tx) =>
    tx.oauthAuthorizationRequest.updateMany({
      where: { id: row.id, consumed_at: null },
      data: { consumed_at: new Date() },
    }),
  );
  if (consumed.count !== 1) throw new OAuthFlowError('INVALID_STATE', provider, 'OAuth state was already used');

  if (input.error) {
    // The provider's `error_description` is not reflected: it is attacker-
    // influenced and would end up in a URL.
    throw new OAuthFlowError(input.error === 'access_denied' ? 'ACCESS_DENIED' : 'PROVIDER_ERROR', provider);
  }
  const code = typeof input.code === 'string' ? input.code.trim() : '';
  if (!code) throw new OAuthFlowError('INVALID_REQUEST', provider, 'Missing authorization code');

  const runtime = await getSocialProviderRuntime(provider);
  const masterKey = secretsMasterKey();
  let verifier: string;
  try {
    verifier = openFlowSecret(row.code_verifier_encrypted, masterKey);
  } catch {
    throw new OAuthFlowError('INVALID_STATE', provider, 'Stored PKCE verifier cannot be read');
  }

  const exchanged = await exchangeAuthorizationCode(provider, {
    code,
    verifier,
    config: runtime.config,
    clientSecret: runtime.clientSecret,
    privateKey: runtime.privateKey,
    deps: input.deps,
  });

  const { profile } = await verifyProviderIdToken({
    provider,
    idToken: exchanged.idToken,
    config: runtime.config,
    nonceHash: row.nonce_hash,
    appleUserJson: input.user,
    deps: input.deps,
  });

  if (row.intent === 'LINK') {
    const linkUserId = row.link_user_id;
    if (!linkUserId) throw new OAuthFlowError('LINK_FAILED', provider, 'Link request has no user');
    await linkIdentity(profile, linkUserId);
    const base = env.FRONTEND_URL.replace(/\/+$/, '');
    return { redirectUrl: `${base}/account?oauth_link=success&provider=${provider}` };
  }

  const { user } = await resolveLoginUser(profile, { userAgent: input.userAgent });

  await recordAdminAudit(user.id, 'auth_provider_login', 'auth_provider', null, {
    provider,
    accountCreated: false,
    isPrivateRelay: profile.isPrivateRelay,
  });

  // One-time code, hashed at rest, 2-minute TTL. The SPA exchanges it over
  // POST for real tokens; nothing credential-like appears in the redirect URL.
  const loginCode = randomToken(32);
  await withTenantContext(authIdentityContext(), (tx) => {
    tx.oauthLoginCode.deleteMany({ where: { expires_at: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } });
    return tx.oauthLoginCode.create({
      data: {
        code_hash: sha256Hex(loginCode),
        user_id: user.id,
        provider: providerDbValue(provider),
        expires_at: new Date(Date.now() + OAUTH_LOGIN_CODE_TTL_MS),
      },
    });
  });

  return { redirectUrl: frontendSuccessUrl(provider, loginCode, safeRelativePath(row.redirect_after)) };
}

/** Used by the route layer: turn any thrown error into a safe login-page redirect. */
export function oauthErrorRedirect(provider: SocialProviderId, error: unknown): string {
  if (error instanceof OAuthFlowError) return frontendErrorUrl(provider, error.code);
  const code = (error as { code?: string })?.code;
  const mapped: Record<string, string> = {
    PROVIDER_DISABLED: 'provider_disabled',
    PROVIDER_MISCONFIGURED: 'provider_disabled',
    ACCOUNT_INACTIVE: 'account_inactive',
  };
  if (code && mapped[code]) return frontendErrorUrl(provider, mapped[code]);
  return frontendErrorUrl(provider, 'oauth_failed');
}

// ---------------------------------------------------------------------------
// One-time code exchange (SPA)
// ---------------------------------------------------------------------------

export interface OAuthLoginResult extends LoginResult {
  provider: SocialProviderId;
}

export async function exchangeOauthLoginCode(
  code: string,
  context: { deviceInfo?: string; ipAddress?: string } = {},
): Promise<OAuthLoginResult> {
  const trimmed = (code ?? '').trim();
  if (!trimmed) throw createError(400, 'INVALID_CODE', 'A login code is required');
  const hash = sha256Hex(trimmed);

  const row = await withTenantContext(authIdentityContext(), (tx) =>
    tx.oauthLoginCode.findUnique({ where: { code_hash: hash } }),
  );
  if (!row) throw createError(400, 'INVALID_CODE', 'This sign-in link is invalid or has already been used');
  if (row.expires_at.getTime() <= Date.now()) {
    throw createError(400, 'CODE_EXPIRED', 'This sign-in link has expired. Please sign in again.');
  }

  // Atomic single-use consumption.
  const consumed = await withTenantContext(authIdentityContext(), (tx) =>
    tx.oauthLoginCode.updateMany({ where: { id: row.id, consumed_at: null }, data: { consumed_at: new Date() } }),
  );
  if (consumed.count !== 1) {
    throw createError(400, 'INVALID_CODE', 'This sign-in link is invalid or has already been used');
  }

  const user = await loadUser(row.user_id);
  if (!user) throw createError(401, 'ACCOUNT_UNAVAILABLE', 'The account for this sign-in no longer exists');
  if (user.account_status !== 'ACTIVE') throw createError(403, 'ACCOUNT_INACTIVE', 'This account is not active');

  const provider = row.provider === 'GOOGLE_OAUTH' ? 'google' : 'apple';
  const session = await issueSessionForUser(user, {
    deviceInfo: context.deviceInfo,
    ipAddress: context.ipAddress,
    loginAction: 'oauth_login',
  });
  return { ...session, provider };
}

/** Best-effort cleanup used by tests and the callback path. */
export async function purgeExpiredOauthState(): Promise<number> {
  const result = await withTenantContext(authIdentityContext(), (tx) =>
    tx.oauthAuthorizationRequest.deleteMany({ where: { expires_at: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } }),
  );
  return result.count;
}

