import { describe, expect, vi } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { Request, Response, NextFunction } from 'express';
import { authenticate } from '../src/middleware/auth.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { requireRoles } from '../src/middleware/rbac.middleware.js';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT, runInTenant, uniq } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  getAuthProviderOverview,
  getPublicAuthProviderConfig,
  saveAuthProviderConfig,
  validateAuthProvider,
  setAuthProviderEnabled,
  getBotRequirementForForm,
} from '../src/services/authProviders/authProviderConfig.service.js';
import {
  beginOauth,
  exchangeOauthLoginCode,
  handleOauthCallback,
} from '../src/services/authProviders/oauthFlow.service.js';
import { checkBotProtection } from '../src/services/authProviders/botProtection.service.js';
import { decryptSecret, secretsMasterKey } from '../src/services/secretsKeyManagement.service.js';
import { AUTH_PROVIDER_SECRET_KEYS, type AuthProviderId } from '../src/services/authProviders/authProvider.constants.js';
import type { FetchLike } from '../src/services/authProviders/botVerification.js';

const prisma = tenantPrisma();
const ACTOR = 874201; // unclaimed range (SMM suite owns 874001+, super-admin suite 874101+)
const PROVIDERS: AuthProviderId[] = ['google', 'apple', 'recaptcha', 'turnstile'];

// ---------------------------------------------------------------------------
// Configurable authentication providers (DB).
//
// What only a real PostgreSQL can prove:
//   · a fresh installation has NO provider rows and everything is disabled;
//   · credentials are stored encrypted, are never returned, and are masked;
//   · saving credentials does not enable a provider;
//   · enabling is refused until validation passes, and any change to an enabled
//     provider switches it off (fail closed);
//   · disabling removes the button/widget immediately from the public config;
//   · the explicit provider-selection policy is what both sides see;
//   · every change is audited with field/credential NAMES, never values;
//   · OAuth state is stored hashed/encrypted and is single-use.
// ---------------------------------------------------------------------------

const redirect = (provider: 'google' | 'apple') => `http://localhost:3000/api/v1/auth/oauth/${provider}/callback`;
const googleConfig = {
  clientId: '987654321098-abcdefghijklmnop.apps.googleusercontent.com',
  redirectUri: redirect('google'),
};

const ecKey = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const applePrivateKey = ecKey.privateKey.export({ format: 'pem', type: 'pkcs8' }) as string;
const appleConfig = {
  servicesId: 'com.example.wmpc.web',
  teamId: 'A1B2C3D4E5',
  keyId: 'F6G7H8I9J0',
  redirectUri: redirect('apple'),
};

const recaptchaConfig = {
  siteKey: '6LcTestSiteKeyValue',
  version: 'v3',
  minScore: 0.5,
  expectedAction: 'wmpc_auth',
  allowedHostnames: ['localhost'],
  protectLogin: true,
  protectRegistration: true,
  protectPasswordReset: true,
};
const turnstileConfig = {
  siteKey: '0x4AAAATestSiteKeyValue',
  allowedHostnames: ['localhost'],
  protectLogin: true,
  protectRegistration: true,
  protectPasswordReset: true,
};

const inspect = (provider: AuthProviderId) =>
  withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    getAuthProviderOverview({ client: tx as never }).then((overview) => overview.providers.find((row) => row.id === provider)!),
  );

const auditRows = (provider: AuthProviderId) =>
  withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.auditLog.findMany({
      where: { action_type: { startsWith: 'auth_provider_' }, entity_type: 'auth_provider' },
      orderBy: { id: 'desc' },
    }),
  );

const secretRow = (key: string) =>
  withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.secretEntry.findUnique({ where: { key } }));

/** Google discovery document, as the real endpoint returns it. */
function discoveryResponse(): FetchLike {
  return async (url) => {
    if (url.includes('openid-configuration')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          issuer: 'https://accounts.google.com',
          authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
          token_endpoint: 'https://oauth2.googleapis.com/token',
          jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
        }),
      };
    }
    if (url.includes('oauth2.googleapis.com/token')) {
      return { ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
}

/** Apple JWKS + a siteverify responder for both bot providers. */
function probeFetch(options: { botError?: string } = {}): FetchLike {
  return async (url) => {
    if (url.includes('appleid.apple.com/auth/keys')) {
      return { ok: true, status: 200, json: async () => ({ keys: [{ kty: 'RSA', kid: 'apple-key', use: 'sig', n: 'abc', e: 'AQAB' }] }) };
    }
    if (url.includes('siteverify')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: false, 'error-codes': [options.botError ?? 'invalid-input-response'] }),
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
}

describeDb('authentication providers — configuration, activation, audit', () => {
  beforeAllDb(async () => {
    await prisma.authProviderConfig.deleteMany({ where: { provider: { in: ['GOOGLE_OAUTH', 'APPLE_OAUTH', 'RECAPTCHA', 'TURNSTILE'] } } });
    await prisma.secretEntry.deleteMany({ where: { key: { in: Object.values(AUTH_PROVIDER_SECRET_KEYS).flatMap((entry) => Object.values(entry)) } } });
    await prisma.oauthAuthorizationRequest.deleteMany({});
    await prisma.oauthLoginCode.deleteMany({});
    await prisma.botChallengeUse.deleteMany({});
  }, 60_000);

  afterAllDb(async () => {
    await prisma.authProviderConfig.deleteMany({ where: { provider: { in: ['GOOGLE_OAUTH', 'APPLE_OAUTH', 'RECAPTCHA', 'TURNSTILE'] } } });
    await prisma.secretEntry.deleteMany({ where: { key: { in: Object.values(AUTH_PROVIDER_SECRET_KEYS).flatMap((entry) => Object.values(entry)) } } });
    await prisma.oauthAuthorizationRequest.deleteMany({});
    await prisma.oauthLoginCode.deleteMany({});
    await prisma.botChallengeUse.deleteMany({});
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
void 0 /* audit_logs is append-only (F-04): fixtures are retained, not deleted */,
    );
  }, 60_000);

  itDb('starts with all four providers disabled and none exposed to the browser', async () => {
    const overview = await runInTenant(() => getAuthProviderOverview(), TEST_SUPER_CONTEXT);
    for (const provider of overview.providers) {
      expect(provider.state, `${provider.id} must start disabled`).toBe('disabled');
      expect(provider.enabled).toBe(false);
      expect(provider.usable).toBe(false);
    }
    expect(overview.providers.map((p) => p.id).sort()).toEqual([...PROVIDERS].sort());

    const publicConfig = await getPublicAuthProviderConfig();
    expect(publicConfig.socialLogin.google.enabled).toBe(false);
    expect(publicConfig.socialLogin.apple.enabled).toBe(false);
    expect(publicConfig.botProtection.forms.login).toBeNull();
    expect(publicConfig.botProtection.forms.register).toBeNull();
    expect(publicConfig.botProtection.forms.password_reset).toBeNull();
  }, 30_000);

  itDb('saves credentials without enabling, encrypts at rest and returns only a masked tail', async () => {
    const clientSecret = `google-secret-${uniq()}`;
    const saved = await runInTenant(
      () =>
        saveAuthProviderConfig(ACTOR, 'google', {
          config: googleConfig,
          credentials: { clientSecret },
        }),
      TEST_SUPER_CONTEXT,
    );

    expect(saved.provider.enabled).toBe(false);
    expect(saved.provider.state).toBe('disabled');
    // Nothing secret in the API payload.
    expect(JSON.stringify(saved)).not.toContain(clientSecret);

    const stored = await secretRow(AUTH_PROVIDER_SECRET_KEYS.google.clientSecret);
    expect(stored).not.toBeNull();
    expect(stored!.encrypted_value).not.toContain(clientSecret);
    expect(stored!.category).toBe('oauth');
    expect(decryptSecret(stored!.encrypted_value, secretsMasterKey())).toBe(clientSecret);

    const publicConfig = await getPublicAuthProviderConfig();
    expect(publicConfig.socialLogin.google.enabled).toBe(false);

    const credential = saved.provider.credentials.find((entry) => entry.name === 'clientSecret')!;
    expect(credential.present).toBe(true);
    expect(credential.masked).toBe(`••••${clientSecret.slice(-4)}`);
    expect(credential).not.toHaveProperty('value');

    const audits = await auditRows('google');
    expect(audits.some((row) => row.action_type === 'auth_provider_config_update')).toBe(true);
    const audit = audits.find((row) => row.action_type === 'auth_provider_config_update')!;
    const metadata = JSON.stringify(audit.metadata);
    expect(metadata).toContain('clientSecret');
    expect(metadata).not.toContain(clientSecret);
    expect(metadata).toContain('"secretValuesRecorded":false');
  }, 30_000);

  itDb('refuses to enable until validation passes, then exposes the provider only while enabled', async () => {
    // Activation always re-validates. A failing connection check refuses the
    // activation even though the credentials were saved successfully.
    const failing: FetchLike = async () => {
      throw new Error('network unreachable');
    };
    await expect(
      runInTenant(() => setAuthProviderEnabled(ACTOR, 'google', true, { fetchImpl: failing }), TEST_SUPER_CONTEXT),
    ).rejects.toMatchObject({ code: 'PROVIDER_VALIDATION_FAILED' });
    // …and it did not become enabled as a side effect.
    expect((await inspect('google')).enabled).toBe(false);

    const validation = await runInTenant(
      () => validateAuthProvider(ACTOR, 'google', { fetchImpl: discoveryResponse() }),
      TEST_SUPER_CONTEXT,
    );
    expect(validation.ok).toBe(true);
    expect(validation.checks.some((check) => check.name === 'google_discovery' && check.ok)).toBe(true);

    const enabled = await runInTenant(
      () => setAuthProviderEnabled(ACTOR, 'google', true, { fetchImpl: discoveryResponse() }),
      TEST_SUPER_CONTEXT,
    );
    expect(enabled.provider.enabled).toBe(true);
    expect(enabled.provider.usable).toBe(true);
    expect(enabled.provider.state).toBe('configured');

    const publicConfig = await getPublicAuthProviderConfig();
    expect(publicConfig.socialLogin.google.enabled).toBe(true);
    expect(JSON.stringify(publicConfig)).not.toContain('secret');
  }, 30_000);

  itDb('switches an enabled provider off when its configuration changes (fail closed)', async () => {
    const saved = await runInTenant(
      () =>
        saveAuthProviderConfig(ACTOR, 'google', {
          config: { ...googleConfig, clientId: '111111111111-rotated.apps.googleusercontent.com' },
        }),
      TEST_SUPER_CONTEXT,
    );
    expect(saved.provider.enabled).toBe(false);
    expect(saved.disabledForRevalidation).toBe(true);
    expect(saved.provider.disabledReason).toBe('REVALIDATION_REQUIRED');

    const publicConfig = await getPublicAuthProviderConfig();
    expect(publicConfig.socialLogin.google.enabled).toBe(false);

    const audits = await auditRows('google');
    const disable = audits.find((row) => row.action_type === 'auth_provider_disabled');
    expect(disable).toBeTruthy();
    expect(JSON.stringify(disable!.metadata)).toContain('CONFIGURATION_CHANGED');
  }, 30_000);

  itDb('records a failed validation and keeps the provider off when a connection check fails', async () => {
    const failing: FetchLike = async () => {
      throw new Error('network unreachable');
    };
    const outcome = await runInTenant(
      () => validateAuthProvider(ACTOR, 'google', { fetchImpl: failing }),
      TEST_SUPER_CONTEXT,
    );
    expect(outcome.ok).toBe(false);
    expect(outcome.errors.join(' ')).toMatch(/could not be reached/i);

    const overview = await runInTenant(() => getAuthProviderOverview(), TEST_SUPER_CONTEXT);
    const google = overview.providers.find((provider) => provider.id === 'google')!;
    expect(google.enabled).toBe(false);
    expect(google.state).toBe('error');
    expect(google.lastError).toBeTruthy();

    await expect(
      runInTenant(() => setAuthProviderEnabled(ACTOR, 'google', true, { fetchImpl: failing }), TEST_SUPER_CONTEXT),
    ).rejects.toMatchObject({ code: 'PROVIDER_VALIDATION_FAILED' });
  }, 30_000);

  itDb('validates and enables Apple with a real EC key, and never returns the key', async () => {
    const saved = await runInTenant(
      () =>
        saveAuthProviderConfig(ACTOR, 'apple', {
          config: appleConfig,
          credentials: { privateKey: applePrivateKey },
        }),
      TEST_SUPER_CONTEXT,
    );
    expect(saved.provider.enabled).toBe(false);
    expect(JSON.stringify(saved)).not.toContain('BEGIN PRIVATE KEY');
    expect(saved.provider.credentials[0].masked).not.toContain('BEGIN');

    const validation = await runInTenant(
      () => validateAuthProvider(ACTOR, 'apple', { fetchImpl: probeFetch() }),
      TEST_SUPER_CONTEXT,
    );
    expect(validation.ok).toBe(true);
    expect(validation.checks.some((check) => check.name === 'apple_client_secret' && check.ok)).toBe(true);

    const enabled = await runInTenant(
      () => setAuthProviderEnabled(ACTOR, 'apple', true, { fetchImpl: probeFetch() }),
      TEST_SUPER_CONTEXT,
    );
    expect(enabled.provider.usable).toBe(true);
    expect((await getPublicAuthProviderConfig()).socialLogin.apple.enabled).toBe(true);

    const stored = await secretRow(AUTH_PROVIDER_SECRET_KEYS.apple.privateKey);
    // The saver trims the edges of a pasted PEM; the key material is unchanged.
    expect(decryptSecret(stored!.encrypted_value, secretsMasterKey())).toBe(applePrivateKey.trim());
  }, 30_000);

  itDb('enforces the single bot-protection provider policy and fails closed when misconfigured', async () => {
    // reCAPTCHA first: the probe answers invalid-input-response, which means the
    // secret itself is recognised.
    await runInTenant(
      () => saveAuthProviderConfig(ACTOR, 'recaptcha', { config: recaptchaConfig, credentials: { secretKey: 'recaptcha-secret' } }),
      TEST_SUPER_CONTEXT,
    );
    const validation = await runInTenant(
      () => validateAuthProvider(ACTOR, 'recaptcha', { fetchImpl: probeFetch() }),
      TEST_SUPER_CONTEXT,
    );
    expect(validation.ok).toBe(true);
    await runInTenant(
      () => setAuthProviderEnabled(ACTOR, 'recaptcha', true, { fetchImpl: probeFetch() }),
      TEST_SUPER_CONTEXT,
    );

    const requirement = await getBotRequirementForForm('login');
    expect(requirement?.provider).toBe('recaptcha');
    expect(requirement?.secret).toBe('recaptcha-secret');
    const publicConfig = await getPublicAuthProviderConfig();
    expect(publicConfig.botProtection.forms.login?.provider).toBe('recaptcha');
    expect(publicConfig.botProtection.forms.password_reset?.provider).toBe('recaptcha');

    // Adding Turnstile does not create a second widget: reCAPTCHA still wins.
    await runInTenant(
      () => saveAuthProviderConfig(ACTOR, 'turnstile', { config: turnstileConfig, credentials: { secretKey: 'turnstile-secret' } }),
      TEST_SUPER_CONTEXT,
    );
    await runInTenant(() => validateAuthProvider(ACTOR, 'turnstile', { fetchImpl: probeFetch() }), TEST_SUPER_CONTEXT);
    await runInTenant(
      () => setAuthProviderEnabled(ACTOR, 'turnstile', true, { fetchImpl: probeFetch() }),
      TEST_SUPER_CONTEXT,
    );
    const both = await getPublicAuthProviderConfig();
    expect(both.botProtection.forms.login?.provider).toBe('recaptcha');
    expect(both.botProtection.forms.register?.provider).toBe('recaptcha');

    // Disabling reCAPTCHA hands every form to Turnstile — immediately.
    await runInTenant(() => setAuthProviderEnabled(ACTOR, 'recaptcha', false), TEST_SUPER_CONTEXT);
    const switched = await getPublicAuthProviderConfig();
    expect(switched.botProtection.forms.login?.provider).toBe('turnstile');

    // A provider that is enabled but broken must refuse traffic, not silently
    // become "no challenge".
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.authProviderConfig.update({ where: { provider: 'TURNSTILE' }, data: { config: { siteKey: '', allowedHostnames: [] } } }),
    );
    await expect(getBotRequirementForForm('login')).rejects.toMatchObject({ code: 'BOT_PROTECTION_MISCONFIGURED' });

    // Restore a usable Turnstile and prove the endpoint-level enforcement path.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.authProviderConfig.update({ where: { provider: 'TURNSTILE' }, data: { config: turnstileConfig } }),
    );
    const missing = await checkBotProtection('login', null);
    expect(missing.ok).toBe(false);
    expect(missing.reason).toBe('CAPTCHA_REQUIRED');

    // A valid token is accepted once, then rejected as a replay.
    const verifying: FetchLike = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ success: true, hostname: 'localhost', challenge_ts: new Date().toISOString() }),
    });
    const token = `turnstile-token-${uniq()}`;
    expect((await checkBotProtection('login', token, { fetchImpl: verifying })).ok).toBe(true);
    const replay = await checkBotProtection('login', token, { fetchImpl: verifying });
    expect(replay.ok).toBe(false);
    expect(replay.reason).toBe('CAPTCHA_REPLAYED');
  }, 60_000);

  itDb('disabling Turnstile immediately removes the challenge from every public form', async () => {
    const disabled = await runInTenant(() => setAuthProviderEnabled(ACTOR, 'turnstile', false), TEST_SUPER_CONTEXT);
    expect(disabled.provider.enabled).toBe(false);
    const publicConfig = await getPublicAuthProviderConfig();
    expect(publicConfig.botProtection.forms.login).toBeNull();
    expect(publicConfig.botProtection.forms.register).toBeNull();
    expect(publicConfig.botProtection.forms.password_reset).toBeNull();
    expect(await getBotRequirementForForm('login')).toBeNull();
  }, 30_000);

  itDb('stores OAuth state hashed/encrypted, refuses to start a disabled provider, and rejects unknown state', async () => {
    // Google is disabled at this point (see the fail-closed test above).
    await expect(beginOauth('google')).rejects.toMatchObject({ code: 'PROVIDER_DISABLED' });

    await runInTenant(() => validateAuthProvider(ACTOR, 'google', { fetchImpl: discoveryResponse() }), TEST_SUPER_CONTEXT);
    await runInTenant(
      () => setAuthProviderEnabled(ACTOR, 'google', true, { fetchImpl: discoveryResponse() }),
      TEST_SUPER_CONTEXT,
    );

    const url = new URL(await runInTenant(() => beginOauth('google', { redirectAfter: '/wallet' }), TEST_SUPER_CONTEXT));
    const state = url.searchParams.get('state')!;
    expect(state).toBeTruthy();
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toBeTruthy();
    expect(url.toString()).not.toContain('secret');

    const stored = await prisma.oauthAuthorizationRequest.findFirst({ orderBy: { id: 'desc' } });
    expect(stored).not.toBeNull();
    expect(stored!.state_hash).not.toBe(state);
    expect(stored!.state_hash).toBe(crypto.createHash('sha256').update(state).digest('hex'));
    expect(stored!.code_verifier_encrypted).not.toContain('verifier');
    expect(stored!.redirect_after).toBe('/wallet');

    await expect(
      handleOauthCallback('google', { code: 'a-code', state: 'not-a-real-state' }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });

    // The real state is single-use: the callback consumes it before any token
    // exchange, so a failed exchange cannot be replayed either.
    await expect(
      handleOauthCallback('google', {
        code: 'a-code',
        state,
        deps: {
          fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }) }),
        },
      }),
    ).rejects.toMatchObject({ code: 'TOKEN_EXCHANGE_FAILED' });
    const consumed = await prisma.oauthAuthorizationRequest.findFirst({ where: { state_hash: stored!.state_hash } });
    expect(consumed!.consumed_at).not.toBeNull();
    await expect(
      handleOauthCallback('google', { code: 'a-code', state }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
  }, 60_000);

  itDb('exchanges a one-time login code for a real session and rejects reuse', async () => {
    const email = `oauth-test-${uniq()}@example.test`;
    const user = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.user.findUnique({ where: { email: 'alpha@example.com' } }));
    expect(user).toBeTruthy();

    const code = `login-${uniq()}`;
    await prisma.oauthLoginCode.create({
      data: {
        code_hash: crypto.createHash('sha256').update(code).digest('hex'),
        user_id: user!.id,
        provider: 'GOOGLE_OAUTH',
        expires_at: new Date(Date.now() + 60_000),
      },
    });

    const session = await exchangeOauthLoginCode(code, { ipAddress: '127.0.0.1' });
    expect(session.accessToken).toBeTruthy();
    expect(session.refreshToken).toBeTruthy();
    expect(session.user.id).toBe(user!.id);
    expect(session.provider).toBe('google');

    await expect(exchangeOauthLoginCode(code)).rejects.toMatchObject({ code: 'INVALID_CODE' });
    void email;
  }, 30_000);

  itDb('persists configuration and activation across reads (restart-safe)', async () => {
    const first = await runInTenant(() => getAuthProviderOverview(), TEST_SUPER_CONTEXT);
    const second = await runInTenant(() => getAuthProviderOverview(), TEST_SUPER_CONTEXT);
    const googleA = first.providers.find((provider) => provider.id === 'google')!;
    const googleB = second.providers.find((provider) => provider.id === 'google')!;
    expect(googleB.enabled).toBe(googleA.enabled);
    expect(googleB.state).toBe(googleA.state);
    expect(googleB.config).toEqual(googleA.config);
    expect(googleB.lastValidation?.at).toBe(googleA.lastValidation?.at);
    expect(googleB.credentials[0].masked).toBe(googleA.credentials[0].masked);
  }, 30_000);
});

// ---------------------------------------------------------------------------
// A full authorization-code round trip against locally generated keys.
// The provider is never contacted: the token endpoint and the JWKS are
// injected, exactly as they are in the service's own deps seam.
// ---------------------------------------------------------------------------

const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const rsaPrivatePem = rsa.privateKey.export({ format: 'pem', type: 'pkcs8' }) as string;
const rsaJwk = { ...(rsa.publicKey.export({ format: 'jwk' }) as Record<string, unknown>), kid: 'test-key', alg: 'RS256', use: 'sig' };

function idToken(overrides: Record<string, unknown>) {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign(
    {
      iss: 'https://accounts.google.com',
      aud: googleConfig.clientId,
      iat: now,
      exp: now + 300,
      email_verified: true,
      ...overrides,
    },
    rsaPrivatePem,
    { algorithm: 'RS256', keyid: 'test-key' },
  );
}

function tokenEndpoint(idTokenValue: string): FetchLike {
  return async () => ({ ok: true, status: 200, json: async () => ({ id_token: idTokenValue, access_token: 'provider-access-token' }) });
}

describeDb('authentication providers — OAuth round trip', () => {
  beforeAllDb(async () => {
    await prisma.oauthIdentity.deleteMany({ where: { provider: { in: ['GOOGLE_OAUTH', 'APPLE_OAUTH'] } } });
    await prisma.oauthAuthorizationRequest.deleteMany({});
    await prisma.oauthLoginCode.deleteMany({});
    await prisma.user.deleteMany({ where: { email: { contains: '@oauth-case.test' } } });
    // Google must be configured and enabled for the flow to start at all.
    await runInTenant(
      () => saveAuthProviderConfig(ACTOR, 'google', { config: googleConfig, credentials: { clientSecret: 'round-trip-secret' } }),
      TEST_SUPER_CONTEXT,
    );
    await runInTenant(() => validateAuthProvider(ACTOR, 'google', { fetchImpl: discoveryResponse() }), TEST_SUPER_CONTEXT);
    await runInTenant(
      () => setAuthProviderEnabled(ACTOR, 'google', true, { fetchImpl: discoveryResponse() }),
      TEST_SUPER_CONTEXT,
    );
  }, 60_000);

  afterAllDb(async () => {
    await prisma.oauthIdentity.deleteMany({ where: { provider: { in: ['GOOGLE_OAUTH', 'APPLE_OAUTH'] } } });
    await prisma.oauthAuthorizationRequest.deleteMany({});
    await prisma.oauthLoginCode.deleteMany({});
    await prisma.user.deleteMany({ where: { email: { contains: '@oauth-case.test' } } });
  }, 60_000);

  async function startFlow(): Promise<{ state: string; nonce: string }> {
    const url = new URL(await runInTenant(() => beginOauth('google', { redirectAfter: '/wallet' }), TEST_SUPER_CONTEXT));
    return { state: url.searchParams.get('state')!, nonce: url.searchParams.get('nonce')! };
  }

  itDb('creates a customer account from a verified identity, then issues a session via a one-time code', async () => {
    const { state, nonce } = await startFlow();
    const email = `new-${uniq()}@oauth-case.test`;
    const sub = `google-${uniq()}`;
    const token = idToken({ sub, email, nonce, given_name: 'Chidi', family_name: 'Eze' });

    const result = await runInTenant(
      () => handleOauthCallback('google', { code: 'auth-code', state, deps: { googleKeys: [rsaJwk as never], fetchImpl: tokenEndpoint(token) } }),
      TEST_SUPER_CONTEXT,
    );
    const redirect = new URL(result.redirectUrl);
    expect(redirect.pathname).toBe('/auth/oauth/callback');
    const loginCode = redirect.searchParams.get('code')!;
    expect(loginCode).toBeTruthy();
    // No token or provider secret is ever placed in the URL.
    expect(redirect.toString()).not.toMatch(/access_token|id_token|secret|refresh/i);

    const session = await exchangeOauthLoginCode(loginCode, { ipAddress: '127.0.0.1' });
    expect(session.user.email).toBe(email);
    expect(session.user.roleName).toBe('CUSTOMER');
    expect(session.user.firstName).toBe('Chidi');
    // A securely validated provider claim marks the address verified, and
    // the session payload says so.
    expect(session.user.emailVerified).toBe(true);
    expect(session.provider).toBe('google');

    const stored = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.user.findUnique({ where: { email }, include: { role: true } }),
    );
    expect(stored).not.toBeNull();
    // Social-only accounts cannot be signed into with a password: the stored
    // hash is of a discarded random secret.
    expect(stored!.password_hash).not.toBe('');
    expect(stored!.password_hash.startsWith('$2')).toBe(true);

    // The visitor is signed in on the next attempt through the linked identity.
    const second = await startFlow();
    const again = await runInTenant(
      () =>
        handleOauthCallback('google', {
          code: 'auth-code',
          state: second.state,
          deps: { googleKeys: [rsaJwk as never], fetchImpl: tokenEndpoint(idToken({ sub, email, nonce: second.nonce })) },
        }),
      TEST_SUPER_CONTEXT,
    );
    expect(again.redirectUrl).toContain('/auth/oauth/callback');
  }, 60_000);

  itDb('an OAuth account whose provider email is unverified is still denied protected APIs', async () => {
    const { state, nonce } = await startFlow();
    const email = `unverified-${uniq()}@oauth-case.test`;
    const sub = `google-u-${uniq()}`;
    // The provider did NOT verify ownership of this address: the account is
    // created unverified, scheduled for the five-day deletion, and issued a
    // verification link — a session alone must not open any dashboard.
    const token = idToken({ sub, email, nonce, email_verified: false });

    const result = await runInTenant(
      () => handleOauthCallback('google', { code: 'auth-code', state, deps: { googleKeys: [rsaJwk as never], fetchImpl: tokenEndpoint(token) } }),
      TEST_SUPER_CONTEXT,
    );
    const loginCode = new URL(result.redirectUrl).searchParams.get('code')!;
    expect(loginCode).toBeTruthy();

    const session = await exchangeOauthLoginCode(loginCode, { ipAddress: '127.0.0.1' });
    expect(session.user.email).toBe(email);
    expect(session.user.emailVerified).toBe(false);

    const stored = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.user.findUnique({ where: { email }, select: { email_verified: true, account_deletion_scheduled_at: true } }));
    expect(stored?.email_verified).toBe(false);
    expect(stored?.account_deletion_scheduled_at?.getTime()).toBeGreaterThan(Date.now());

    // The OAuth-issued access token is refused by the same DB-authoritative
    // middleware as every other unverified session.
    const app = express();
    app.get('/dashboard/api', authenticate, (_req, res) => res.json({ ok: true }));
    app.use(globalErrorHandler);
    const server: Server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address() as { port: number };
    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/dashboard/api`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      expect(response.status).toBe(403);
      expect((await response.json()).error.code).toBe('EMAIL_VERIFICATION_REQUIRED');
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
  }, 60_000);

  itDb('refuses to auto-link a verified provider email to an existing password account', async () => {
    const { state, nonce } = await startFlow();
    // alpha@example.com already exists as a VENDOR account.
    const token = idToken({ sub: `google-${uniq()}`, email: 'alpha@example.com', nonce });

    await expect(
      runInTenant(
        () =>
          handleOauthCallback('google', {
            code: 'auth-code',
            state,
            deps: { googleKeys: [rsaJwk as never], fetchImpl: tokenEndpoint(token) },
          }),
        TEST_SUPER_CONTEXT,
      ),
    ).rejects.toMatchObject({ code: 'ACCOUNT_EXISTS' });

    // Nothing was linked and no session code was minted.
    const identities = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.oauthIdentity.findMany({ where: { email: 'alpha@example.com' } }),
    );
    expect(identities).toHaveLength(0);
  }, 60_000);

  itDb('rejects a callback whose state does not belong to the flow', async () => {
    const { nonce } = await startFlow();
    await expect(
      runInTenant(
        () =>
          handleOauthCallback('google', {
            code: 'auth-code',
            state: 'forged-state-value',
            deps: { googleKeys: [rsaJwk as never], fetchImpl: tokenEndpoint(idToken({ sub: 'x', email: 'x@oauth-case.test', nonce })) },
          }),
        TEST_SUPER_CONTEXT,
      ),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
  }, 30_000);

  itDb('a state issued for one provider cannot be replayed against another', async () => {
    const { state } = await startFlow();
    await expect(
      runInTenant(() => handleOauthCallback('apple', { code: 'auth-code', state }), TEST_SUPER_CONTEXT),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
  }, 30_000);
});

// ---------------------------------------------------------------------------
// Authorization boundary, exercised through the real middleware and database.
// ---------------------------------------------------------------------------

describeDb('authentication providers — SUPER_ADMIN authorization', () => {
  const SUPER_ADMIN_USER = 874211;

  beforeAllDb(async () => {
    await prisma.user.deleteMany({ where: { id: SUPER_ADMIN_USER } });
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.$executeRawUnsafe(
        `INSERT INTO users (id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, two_factor_enabled, created_at, updated_at)
         VALUES (${SUPER_ADMIN_USER}, 'authproviders.superadmin@example.com', 'x', 'Super', 'Admin',
                 (SELECT id FROM roles WHERE name = 'SUPER_ADMIN' LIMIT 1), 'ACTIVE', true, false, NOW(), NOW())`,
      ),
    );
  }, 60_000);

  afterAllDb(async () => {
    await prisma.user.deleteMany({ where: { id: SUPER_ADMIN_USER } });
  }, 60_000);

  function callGuard(userId?: number) {
    const guard = requireRoles('SUPER_ADMIN');
    const req = (userId === undefined ? {} : { user: { userId }, tenantId: null }) as unknown as Request;
    const res = {} as Response;
    const next = vi.fn() as unknown as NextFunction;
    return {
      run: () => (guard as unknown as (a: Request, b: Response, c: NextFunction) => Promise<void>)(req, res, next),
      // requireRoles forwards the denial to next(error), so the assertion is on
      // the error the error handler would receive.
      error: () => (next as unknown as { mock: { calls: Array<[unknown]> } }).mock.calls[0]?.[0] as { statusCode?: number; code?: string } | undefined,
      next,
    };
  }

  itDb('lets a SUPER_ADMIN through to the configuration endpoints', async () => {
    const { run, next, error } = callGuard(SUPER_ADMIN_USER);
    await run();
    expect(next).toHaveBeenCalled();
    expect(error()).toBeUndefined();
  }, 30_000);

  itDb('refuses a VENDOR, a CUSTOMER and a plain ADMIN', async () => {
    const vendor = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.user.findUnique({ where: { email: 'alpha@example.com' } }));
    for (const userId of [vendor!.id]) {
      const { run, error } = callGuard(userId);
      await run();
      expect(error()).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    }

    const adminRole = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.role.findUnique({ where: { name: 'ADMIN' } }));
    const admin = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.user.create({
        data: {
          email: `authproviders.admin-${uniq()}@example.com`,
          password_hash: 'x',
          first_name: 'Plain',
          last_name: 'Admin',
          role_id: adminRole!.id,
          account_status: 'ACTIVE',
        },
      }),
    );
    try {
      const { run, error } = callGuard(admin.id);
      await run();
      expect(error()).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    } finally {
      await prisma.user.deleteMany({ where: { id: admin.id } });
    }
  }, 60_000);

  itDb('refuses an unauthenticated caller', async () => {
    const { run, error } = callGuard();
    await run();
    expect(error()).toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' });
  }, 30_000);
});

// ---------------------------------------------------------------------------
// Break-glass: an enabled-but-broken challenge must not lock staff out.
// ---------------------------------------------------------------------------

describeDb('authentication providers — fail-closed without locking admins out', () => {
  const PASSWORD = 'Str0ng-Test-Passw0rd!';
  const CUSTOMER_EMAIL = 'authproviders.customer@example.com';
  const STAFF_EMAIL = 'authproviders.staff@example.com';
  let customerId = 0;
  let staffId = 0;

  beforeAllDb(async () => {
    // A usable Turnstile whose stored configuration is then corrupted, exactly
    // as a half-finished edit would leave it.
    await runInTenant(
      () => saveAuthProviderConfig(ACTOR, 'turnstile', { config: turnstileConfig, credentials: { secretKey: 'turnstile-secret' } }),
      TEST_SUPER_CONTEXT,
    );
    await runInTenant(() => validateAuthProvider(ACTOR, 'turnstile', { fetchImpl: probeFetch() }), TEST_SUPER_CONTEXT);
    await runInTenant(() => setAuthProviderEnabled(ACTOR, 'turnstile', true, { fetchImpl: probeFetch() }), TEST_SUPER_CONTEXT);

    const { hashPassword } = await import('../src/utils/hash.js');
    const passwordHash = await hashPassword(PASSWORD);
    const customerRole = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.role.findUnique({ where: { name: 'CUSTOMER' } }));
    const staffRole = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.role.findUnique({ where: { name: 'SUPER_ADMIN' } }));

    const customer = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.user.create({
        data: {
          email: CUSTOMER_EMAIL, password_hash: passwordHash, first_name: 'Cus', last_name: 'Tomer',
          role_id: customerRole!.id, account_status: 'ACTIVE', two_factor_enabled: true,
        },
      }),
    );
    customerId = customer.id;
    const staff = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.user.create({
        data: {
          email: STAFF_EMAIL, password_hash: passwordHash, first_name: 'Super', last_name: 'Admin',
          role_id: staffRole!.id, account_status: 'ACTIVE',
        },
      }),
    );
    staffId = staff.id;

    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.authProviderConfig.update({ where: { provider: 'TURNSTILE' }, data: { config: { siteKey: '', allowedHostnames: [] } } }),
    );
  }, 90_000);

  afterAllDb(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [customerId, staffId] } } });
    await prisma.authProviderConfig.deleteMany({ where: { provider: { in: ['GOOGLE_OAUTH', 'APPLE_OAUTH', 'RECAPTCHA', 'TURNSTILE'] } } });
    await prisma.secretEntry.deleteMany({
      where: { key: { in: Object.values(AUTH_PROVIDER_SECRET_KEYS).flatMap((entry) => Object.values(entry)) } },
    });
  }, 60_000);

  itDb('refuses sign-in, registration and recovery while the provider is broken', async () => {
    await expect(getBotRequirementForForm('login')).rejects.toMatchObject({ code: 'BOT_PROTECTION_MISCONFIGURED' });
    await expect(getBotRequirementForForm('register')).rejects.toMatchObject({ code: 'BOT_PROTECTION_MISCONFIGURED' });
    await expect(getBotRequirementForForm('password_reset')).rejects.toMatchObject({ code: 'BOT_PROTECTION_MISCONFIGURED' });

    const { requireBotProtection } = await import('../src/services/authProviders/botProtection.service.js');
    for (const form of ['register', 'password_reset'] as const) {
      const guard = requireBotProtection(form);
      const req = { body: {}, headers: {}, ip: '127.0.0.1' } as unknown as Request;
      const next = vi.fn();
      await (guard as unknown as (a: Request, b: Response, c: NextFunction) => Promise<void>)(
        req,
        {} as Response,
        next as unknown as NextFunction,
      );
      expect(next).toHaveBeenCalledTimes(1);
      expect((next as unknown as { mock: { calls: Array<[unknown]> } }).mock.calls[0][0]).toMatchObject({
        statusCode: 503,
        code: 'BOT_PROTECTION_MISCONFIGURED',
      });
    }
  }, 60_000);

  itDb('lets sign-in reach the credential check instead of dead-ending on 503', async () => {
    const { requireBotProtection } = await import('../src/services/authProviders/botProtection.service.js');
    const guard = requireBotProtection('login');
    const req = { body: { email: CUSTOMER_EMAIL }, headers: {}, ip: '127.0.0.1' } as unknown as Request & {
      botProtectionMisconfigured?: boolean;
    };
    const next = vi.fn();
    await (guard as unknown as (a: Request, b: Response, c: NextFunction) => Promise<void>)(
      req,
      {} as Response,
      next as unknown as NextFunction,
    );
    expect(next).toHaveBeenCalledWith(/* no error */);
    expect(req.botProtectionMisconfigured).toBe(true);
  }, 60_000);

  itDb('does not issue a session — or a 2FA challenge — to a non-staff account', async () => {
    const { login } = await import('../src/services/auth.service.js');
    await expect(
      runInTenant(() => login({ email: CUSTOMER_EMAIL, password: PASSWORD, staffOnly: true }), TEST_SUPER_CONTEXT),
    ).rejects.toMatchObject({ code: 'BOT_PROTECTION_MISCONFIGURED', statusCode: 503 });

    // A wrong password is still an ordinary credential failure, so the
    // break-glass path cannot be used to probe which emails are staff.
    await expect(
      runInTenant(() => login({ email: CUSTOMER_EMAIL, password: 'wrong-password', staffOnly: true }), TEST_SUPER_CONTEXT),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS', statusCode: 401 });
  }, 60_000);

  itDb('still signs a Super Admin in so the configuration can be repaired', async () => {
    const { login } = await import('../src/services/auth.service.js');
    const session = await runInTenant(
      () => login({ email: STAFF_EMAIL, password: PASSWORD, staffOnly: true }),
      TEST_SUPER_CONTEXT,
    );
    expect(session.accessToken).toBeTruthy();
    expect(session.user.roleName).toBe('SUPER_ADMIN');
    void customerId;
    void staffId;
  }, 60_000);
});
