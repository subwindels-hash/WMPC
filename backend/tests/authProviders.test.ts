import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import {
  AUTH_PROVIDERS,
  computeProviderState,
  defaultProviderConfig,
  pickProviderConfig,
  pickProviderCredentials,
  recaptchaActionFor,
  resolveBotProtection,
  validateProviderConfiguration,
  isAllowedCallbackUrl,
  isValidHostname,
  type BotProviderRuntime,
} from '../src/services/authProviders/authProvider.registry.js';
import {
  buildAuthorizationUrl,
  safeRelativePath,
  oauthErrorRedirect,
  OAuthFlowError,
  GOOGLE_ENDPOINTS,
} from '../src/services/authProviders/oauthFlow.service.js';
import {
  buildAppleClientSecret,
  createPkcePair,
  inspectApplePrivateKey,
  verifyIdToken,
  base64UrlEncode,
  type Jwk,
} from '../src/services/authProviders/authProvider.crypto.js';
import {
  verifyRecaptchaToken,
  verifyTurnstileToken,
  probeBotSecret,
  type FetchLike,
} from '../src/services/authProviders/botVerification.js';
import { AUTH_PROVIDER_SECRET_KEYS } from '../src/services/authProviders/authProvider.constants.js';
import { runConnectionChecks } from '../src/services/authProviders/authProviderConfig.service.js';

// ---------------------------------------------------------------------------
// Configurable authentication providers — offline suite.
//
// The security properties that can be decided without a database or network
// are decided here: default-disabled behaviour, activation rules, the single
// provider-per-form policy, PKCE/nonce/state material, ID-token verification
// (signature, issuer, audience, expiry, nonce) and the real shape of the
// reCAPTCHA / Turnstile verification decisions.
// ---------------------------------------------------------------------------

const ALL = ['google', 'apple', 'recaptcha', 'turnstile'] as const;

function missingCredentials(id: (typeof ALL)[number]) {
  return AUTH_PROVIDERS[id].fields
    .filter((field) => field.secret)
    .map((field) => ({ name: field.name, required: field.required, present: false, active: false, readable: false }));
}

const completeGoogleConfig = {
  clientId: '123456789012-abcdefghijklmnop.apps.googleusercontent.com',
  redirectUri: 'https://shop.example.com/api/v1/auth/oauth/google/callback',
};

const completeAppleConfig = {
  servicesId: 'com.example.wmpc.web',
  teamId: 'A1B2C3D4E5',
  keyId: 'F6G7H8I9J0',
  redirectUri: 'https://shop.example.com/api/v1/auth/oauth/apple/callback',
};

const completeRecaptchaConfig = {
  siteKey: '6LcExampleSiteKey123',
  version: 'v3',
  minScore: 0.5,
  expectedAction: 'wmpc_auth',
  allowedHostnames: ['shop.example.com'],
  protectLogin: true,
  protectRegistration: true,
  protectPasswordReset: true,
};

const completeTurnstileConfig = {
  siteKey: '0x4AAAAAAABkMYinukE8nzY',
  allowedHostnames: ['shop.example.com'],
  protectLogin: true,
  protectRegistration: true,
  protectPasswordReset: true,
};

function allPresent(id: (typeof ALL)[number], present = true) {
  return AUTH_PROVIDERS[id].fields
    .filter((field) => field.secret)
    .map((field) => ({ name: field.name, required: field.required, present, active: present, readable: present }));
}

describe('default-disabled behaviour (§6)', () => {
  it('reports all four providers as Disabled on a fresh installation', () => {
    for (const id of ALL) {
      const result = computeProviderState(id, {
        enabled: false,
        hasStoredConfiguration: false,
        config: {},
        credentials: missingCredentials(id),
        lastValidationOk: null,
      });
      expect(result.state, `${id} must start disabled`).toBe('disabled');
      expect(result.validation.ok).toBe(false); // …and it is honestly incomplete underneath.
    }
  });

  it('never reports a provider as usable without explicit activation', () => {
    for (const id of ALL) {
      const result = computeProviderState(id, {
        enabled: false,
        config:
          id === 'google'
            ? completeGoogleConfig
            : id === 'apple'
              ? completeAppleConfig
              : id === 'recaptcha'
                ? completeRecaptchaConfig
                : completeTurnstileConfig,
        credentials: allPresent(id),
        lastValidationOk: true,
        allowedCallbackOrigins: ['https://shop.example.com'],
      });
      expect(result.state).toBe('configured');
      // Configured is not enabled: the caller decides with `enabled`.
      expect(result.notes.join(' ')).toMatch(/stays off until an administrator enables it/i);
    }
  });

  it('does not seed any provider row, so nothing can be "accidentally on"', () => {
    // Configuration lives in auth_provider_configs, written only by
    // saveAuthProviderConfig. The schema defaults enabled=false, and the
    // service never creates a row on read.
    expect(defaultProviderConfig('google')).toEqual({});
    expect(defaultProviderConfig('apple')).toEqual({});
    expect(defaultProviderConfig('turnstile').protectLogin).toBe(true);
  });
});

describe('activation rules', () => {
  it('reports incomplete when a required credential is missing, and refuses to look configured', () => {
    const result = computeProviderState('google', {
      enabled: false,
      config: completeGoogleConfig,
      credentials: [{ name: 'clientSecret', required: true, present: false, active: false, readable: false }],
      lastValidationOk: null,
      allowedCallbackOrigins: ['https://shop.example.com'],
    });
    expect(result.state).toBe('incomplete');
    expect(result.validation.errors.join(' ')).toMatch(/client secret/i);
  });

  it('reports error when an enabled provider is no longer valid', () => {
    const result = computeProviderState('turnstile', {
      enabled: true,
      config: { ...completeTurnstileConfig, allowedHostnames: [] },
      credentials: allPresent('turnstile'),
      lastValidationOk: true,
    });
    expect(result.state).toBe('error');
    expect(result.notes.join(' ')).toMatch(/refusing traffic/i);
  });

  it('reports error when a validation was attempted and failed', () => {
    const result = computeProviderState('recaptcha', {
      enabled: false,
      config: completeRecaptchaConfig,
      credentials: allPresent('recaptcha'),
      lastValidationOk: false,
      lastError: 'The provider rejected the secret (invalid-input-secret).',
    });
    expect(result.state).toBe('error');
    expect(result.notes.join(' ')).toMatch(/rejected the secret/);
  });

  it('reports error when an enabled provider was never validated', () => {
    const result = computeProviderState('apple', {
      enabled: true,
      config: completeAppleConfig,
      credentials: allPresent('apple'),
      lastValidationOk: null,
      allowedCallbackOrigins: ['https://shop.example.com'],
    });
    expect(result.state).toBe('error');
  });

  it('never accepts a credential that cannot be decrypted', () => {
    const result = validateProviderConfiguration('apple', {
      config: completeAppleConfig,
      credentials: [{ name: 'privateKey', required: true, present: true, active: true, readable: false }],
      allowedCallbackOrigins: ['https://shop.example.com'],
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/cannot be decrypted/i);
  });

  it('requires a deactivated credential to be reactivated', () => {
    const result = validateProviderConfiguration('google', {
      config: completeGoogleConfig,
      credentials: [{ name: 'clientSecret', required: true, present: true, active: false, readable: true }],
      allowedCallbackOrigins: ['https://shop.example.com'],
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/deactivated/i);
  });
});

describe('configuration validation', () => {
  it('accepts a complete Google configuration on an allowed origin', () => {
    const result = validateProviderConfiguration('google', {
      config: completeGoogleConfig,
      credentials: allPresent('google'),
      allowedCallbackOrigins: ['https://shop.example.com'],
    });
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects a Google client id that is not a Google client id', () => {
    const result = validateProviderConfiguration('google', {
      config: { ...completeGoogleConfig, clientId: 'not-a-google-client-id' },
      credentials: allPresent('google'),
      allowedCallbackOrigins: ['https://shop.example.com'],
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/apps\.googleusercontent\.com/);
  });

  it('rejects a callback on someone else\'s origin (open-redirect / code interception)', () => {
    const result = validateProviderConfiguration('google', {
      config: { ...completeGoogleConfig, redirectUri: 'https://attacker.example/callback' },
      credentials: allPresent('google'),
      allowedCallbackOrigins: ['https://shop.example.com'],
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/allowed platform origin/);
  });

  it('requires the exact provider callback path on the allowed origin', () => {
    const wrongPath = validateProviderConfiguration('google', {
      config: { ...completeGoogleConfig, redirectUri: 'https://shop.example.com/login' },
      credentials: allPresent('google'),
      allowedCallbackOrigins: ['https://shop.example.com'],
    });
    expect(wrongPath.ok).toBe(false);
    expect(wrongPath.errors.join(' ')).toMatch(/WMPC google OAuth callback path/);

    const withQuery = validateProviderConfiguration('apple', {
      config: { ...completeAppleConfig, redirectUri: `${completeAppleConfig.redirectUri}?next=/login` },
      credentials: allPresent('apple'),
      allowedCallbackOrigins: ['https://shop.example.com'],
    });
    expect(withQuery.ok).toBe(false);
    expect(withQuery.errors.join(' ')).toMatch(/must not contain a query string/);
  });

  it('rejects plain-http callbacks except on loopback', () => {
    const blocked = validateProviderConfiguration('google', {
      config: { ...completeGoogleConfig, redirectUri: 'http://shop.example.com/cb' },
      credentials: allPresent('google'),
      allowedCallbackOrigins: ['http://shop.example.com'],
    });
    expect(blocked.ok).toBe(false);
    const loopback = validateProviderConfiguration('google', {
      config: { ...completeGoogleConfig, redirectUri: 'http://localhost:3000/api/v1/auth/oauth/google/callback' },
      credentials: allPresent('google'),
      allowedCallbackOrigins: ['http://localhost:3000'],
    });
    expect(loopback.errors.join(' ')).not.toMatch(/must use https/);
  });

  it('validates Apple identifiers and requires every one of them', () => {
    const missing = validateProviderConfiguration('apple', {
      config: { redirectUri: completeAppleConfig.redirectUri },
      credentials: [{ name: 'privateKey', required: true, present: false, active: false, readable: false }],
      allowedCallbackOrigins: ['https://shop.example.com'],
    });
    expect(missing.ok).toBe(false);
    const joined = missing.errors.join(' ');
    expect(joined).toMatch(/Services ID/);
    expect(joined).toMatch(/Team ID/);
    expect(joined).toMatch(/Key ID/);

    const malformed = validateProviderConfiguration('apple', {
      config: { ...completeAppleConfig, teamId: 'short', keyId: 'lowercase' },
      credentials: allPresent('apple'),
      allowedCallbackOrigins: ['https://shop.example.com'],
    });
    expect(malformed.ok).toBe(false);
  });

  it('requires a v3 score and warns about a permissive threshold', () => {
    const invalid = validateProviderConfiguration('recaptcha', {
      config: { ...completeRecaptchaConfig, minScore: 2 },
      credentials: allPresent('recaptcha'),
    });
    expect(invalid.ok).toBe(false);
    const permissive = validateProviderConfiguration('recaptcha', {
      config: { ...completeRecaptchaConfig, minScore: 0.1 },
      credentials: allPresent('recaptcha'),
    });
    expect(permissive.ok).toBe(true);
    expect(permissive.warnings.join(' ')).toMatch(/recommended/i);
  });

  it('requires allowed hostnames for both bot providers', () => {
    for (const id of ['recaptcha', 'turnstile'] as const) {
      const result = validateProviderConfiguration(id, {
        config: { ...(id === 'recaptcha' ? completeRecaptchaConfig : completeTurnstileConfig), allowedHostnames: [] },
        credentials: allPresent(id),
      });
      expect(result.ok).toBe(false);
      expect(result.errors.join(' ')).toMatch(/Allowed hostnames is required/);
    }
  });

  it('rejects a wildcard or malformed hostname instead of accepting a wide allowlist', () => {
    expect(isValidHostname('shop.example.com')).toBe(true);
    expect(isValidHostname('*.example.com')).toBe(false);
    expect(isValidHostname('example')).toBe(false);
    const result = validateProviderConfiguration('turnstile', {
      config: { ...completeTurnstileConfig, allowedHostnames: ['*.example.com'] },
      credentials: allPresent('turnstile'),
    });
    expect(result.ok).toBe(false);
  });

  it('only accepts callback URLs on configured origins', () => {
    expect(isAllowedCallbackUrl('https://shop.example.com/cb', ['https://shop.example.com'])).toBe(true);
    expect(isAllowedCallbackUrl('https://shop.example.com/cb', ['https://other.example'])).toBe(false);
    expect(isAllowedCallbackUrl('javascript:alert(1)', ['https://shop.example.com'])).toBe(false);
    expect(isAllowedCallbackUrl('https://shop.example.com@attacker.example/cb', ['https://shop.example.com'])).toBe(false);
  });
});

describe('Google credential connection validation', () => {
  const config = {
    ...completeGoogleConfig,
    clientId: '123456789012-abcdefghijklmnop.apps.googleusercontent.com',
  };

  it('accepts Google credentials only when the token endpoint recognizes the pair', async () => {
    const calls: Array<{ url: string; init?: { method?: string; body?: string } }> = [];
    const result = await runConnectionChecks(
      'google',
      config,
      { clientSecret: 'not-a-real-secret-for-this-mock-test' },
      {
        endpoints: { googleDiscovery: 'https://google.test/discovery', googleToken: 'https://google.test/token' },
        fetchImpl: async (url, init) => {
          calls.push({ url, init });
          if (url.endsWith('/discovery')) {
            return {
              ok: true,
              status: 200,
              json: async () => ({
                issuer: 'https://accounts.google.com',
                authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
                token_endpoint: 'https://oauth2.googleapis.com/token',
              }),
            };
          }
          return { ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }) };
        },
      },
    );
    expect(result.checks.every((check) => check.ok)).toBe(true);
    expect(result.credentialsVerified).toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[1].init?.method).toBe('POST');
    expect(calls[1].init?.body).toContain('client_secret=not-a-real-secret-for-this-mock-test');
    expect(result.checks.map((check) => check.name)).toContain('google_client_credentials');
  });

  it('refuses to validate a client pair that Google reports as invalid', async () => {
    const result = await runConnectionChecks(
      'google',
      config,
      { clientSecret: 'incorrect-secret' },
      {
        endpoints: { googleDiscovery: 'https://google.test/discovery', googleToken: 'https://google.test/token' },
        fetchImpl: async (url) =>
          url.endsWith('/discovery')
            ? {
                ok: true,
                status: 200,
                json: async () => ({
                  issuer: 'https://accounts.google.com',
                  authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
                  token_endpoint: 'https://oauth2.googleapis.com/token',
                }),
              }
            : { ok: false, status: 401, json: async () => ({ error: 'invalid_client' }) },
      },
    );
    expect(result.credentialsVerified).toBe(false);
    expect(result.checks.find((check) => check.name === 'google_client_credentials')?.ok).toBe(false);
  });
});

describe('write-side filtering', () => {
  it('accepts only declared settings and coerces host lists', () => {
    const picked = pickProviderConfig('turnstile', { siteKey: ' 0xABC123456 ', allowedHostnames: 'a.example.com, b.example.com' });
    expect(picked).toEqual({ siteKey: '0xABC123456', allowedHostnames: ['a.example.com', 'b.example.com'] });
    expect(() => pickProviderConfig('turnstile', { siteKey: 'x', arbitrary: 'y' })).toThrowError(/not a setting/);
  });

  it('refuses an http callback for a non-loopback host at save time', () => {
    expect(() => pickProviderConfig('google', { redirectUri: 'http://shop.example.com/cb' })).toThrowError(/https/);
  });

  it('accepts only declared credentials and never blanks a stored one', () => {
    expect(pickProviderCredentials('google', { clientSecret: '  abc  ', clientId: '' })).toEqual({ clientSecret: 'abc' });
    expect(pickProviderCredentials('google', { clientId: 'not-a-secret' })).toEqual({});
    expect(() => pickProviderCredentials('google', { apiKey: 'x' })).toThrowError(/no credential named apiKey/);
  });

  it('keeps PEM line breaks while trimming the edges', () => {
    const pem = '\n-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n';
    expect(pickProviderCredentials('apple', { privateKey: pem }).privateKey).toBe(
      '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----',
    );
  });
});

describe('bot protection provider-selection policy (§7)', () => {
  const runtime = (config: Record<string, unknown>, enabled = true, state: 'configured' | 'disabled' | 'incomplete' = 'configured'): BotProviderRuntime => ({
    enabled,
    state,
    config,
  });

  it('uses exactly one provider per form when both are enabled', () => {
    const resolved = resolveBotProtection({
      recaptcha: runtime(completeRecaptchaConfig),
      turnstile: runtime(completeTurnstileConfig),
    });
    for (const form of ['login', 'register', 'password_reset'] as const) {
      expect(resolved[form]?.provider).toBe('recaptcha');
    }
  });

  it('falls back to Turnstile when reCAPTCHA is off', () => {
    const resolved = resolveBotProtection({
      recaptcha: runtime(completeRecaptchaConfig, false),
      turnstile: runtime(completeTurnstileConfig),
    });
    expect(resolved.login?.provider).toBe('turnstile');
  });

  it('honours a per-form opt-out instead of rendering both widgets', () => {
    const resolved = resolveBotProtection({
      recaptcha: runtime({ ...completeRecaptchaConfig, protectLogin: false }),
      turnstile: runtime({ ...completeTurnstileConfig, protectRegistration: false }),
    });
    expect(resolved.login?.provider).toBe('turnstile');
    expect(resolved.register?.provider).toBe('recaptcha');
  });

  it('returns no challenge when nothing usable is enabled', () => {
    const resolved = resolveBotProtection({
      recaptcha: runtime(completeRecaptchaConfig, true, 'incomplete'),
      turnstile: runtime(completeTurnstileConfig, false),
    });
    expect(resolved.login).toBeNull();
    expect(resolved.register).toBeNull();
  });

  it('derives the v3 action per form so a token cannot be replayed on another form', () => {
    expect(recaptchaActionFor(completeRecaptchaConfig, 'login')).toBe('wmpc_auth_login');
    expect(recaptchaActionFor(completeRecaptchaConfig, 'password_reset')).toBe('wmpc_auth_password_reset');
  });
});

describe('OAuth request integrity', () => {
  it('builds a Google authorize URL with state, nonce and PKCE — never a secret', () => {
    const pkce = createPkcePair();
    const url = new URL(
      buildAuthorizationUrl({
        provider: 'google',
        config: completeGoogleConfig,
        state: 'state-value',
        nonce: 'nonce-value',
        codeChallenge: pkce.challenge,
      }),
    );
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toBe(pkce.challenge);
    expect(url.searchParams.get('state')).toBe('state-value');
    expect(url.searchParams.get('nonce')).toBe('nonce-value');
    expect(url.searchParams.get('client_secret')).toBeNull();
    expect(url.toString()).not.toContain('secret');
  });

  it('builds an Apple authorize URL with form_post (Apple returns name/email that way)', () => {
    const url = new URL(
      buildAuthorizationUrl({
        provider: 'apple',
        config: completeAppleConfig,
        state: 's',
        nonce: 'n',
        codeChallenge: 'c',
      }),
    );
    expect(url.origin + url.pathname).toBe('https://appleid.apple.com/auth/authorize');
    expect(url.searchParams.get('response_mode')).toBe('form_post');
    expect(url.searchParams.get('scope')).toContain('name');
  });

  it('creates an S256 PKCE challenge from the verifier', () => {
    const pkce = createPkcePair();
    expect(pkce.challenge).toBe(base64UrlEncode(crypto.createHash('sha256').update(pkce.verifier).digest()));
    expect(pkce.verifier.length).toBeGreaterThanOrEqual(43);
  });

  it('accepts only site-relative post-login destinations', () => {
    expect(safeRelativePath('/dashboard')).toBe('/dashboard');
    expect(safeRelativePath('//attacker.example')).toBeNull();
    expect(safeRelativePath('https://attacker.example')).toBeNull();
    expect(safeRelativePath('/\\attacker.example')).toBeNull();
    expect(safeRelativePath('javascript:alert(1)')).toBeNull();
  });

  it('maps failures to a safe login redirect without echoing provider details', () => {
    const redirect = new URL(oauthErrorRedirect('google', new OAuthFlowError('INVALID_STATE', 'google', 'state secret was xyz')));
    expect(redirect.pathname).toBe('/login');
    expect(redirect.searchParams.get('oauth_error')).toBe('INVALID_STATE');
    expect(redirect.toString()).not.toContain('xyz');
  });

  it('maps a disabled provider to a distinct code rather than a 500', () => {
    const redirect = new URL(
      oauthErrorRedirect('apple', Object.assign(new Error('off'), { code: 'PROVIDER_DISABLED' })),
    );
    expect(redirect.searchParams.get('oauth_error')).toBe('provider_disabled');
  });
});

// ---------------------------------------------------------------------------
// ID-token verification against a locally generated RSA key
// ---------------------------------------------------------------------------

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...(publicKey.export({ format: 'jwk' }) as Jwk), kid: 'test-key', use: 'sig', alg: 'RS256' };
const googleAudience = completeGoogleConfig.clientId;

function signIdToken(overrides: Record<string, unknown> = {}, options: jwt.SignOptions = {}) {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign(
    {
      iss: 'https://accounts.google.com',
      aud: googleAudience,
      sub: '1234567890',
      email: 'ada@example.com',
      email_verified: true,
      iat: now,
      exp: now + 600,
      ...overrides,
    },
    privateKey.export({ format: 'pem', type: 'pkcs8' }) as string,
    { algorithm: 'RS256', keyid: 'test-key', ...options },
  );
}

describe('ID token verification', () => {
  const verify = (token: string, extra: Record<string, unknown> = {}) =>
    verifyIdToken(token, {
      jwks: [jwk],
      issuer: GOOGLE_ENDPOINTS.issuer,
      audience: googleAudience,
      ...extra,
    });

  it('accepts a correctly signed token', () => {
    const token = signIdToken();
    expect(verify(token).payload.sub).toBe('1234567890');
  });

  it('rejects a token signed by another key', () => {
    const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const token = jwt.sign(
      { iss: 'https://accounts.google.com', aud: googleAudience, sub: 'x', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600 },
      other.privateKey.export({ format: 'pem', type: 'pkcs8' }) as string,
      { algorithm: 'RS256', keyid: 'test-key' },
    );
    expect(() => verify(token)).toThrowError(/signature/i);
  });

  it('rejects alg=none and algorithm substitution', () => {
    const unsigned = `${base64UrlEncode(JSON.stringify({ alg: 'none', typ: 'JWT' }))}.${base64UrlEncode(
      JSON.stringify({ iss: 'https://accounts.google.com', aud: googleAudience, sub: 'x', iat: 1, exp: 9_999_999_999 }),
    )}.`;
    expect(() => verify(unsigned)).toThrowError(/RS256/);
    const hs = jwt.sign({ sub: 'x', iss: 'https://accounts.google.com', aud: googleAudience }, 'shared-secret', { algorithm: 'HS256', keyid: 'test-key' });
    expect(() => verify(hs)).toThrowError(/RS256/);
  });

  it('rejects the wrong issuer, wrong audience and an expired token', () => {
    expect(() => verify(signIdToken({ iss: 'https://evil.example' }))).toThrowError(/issuer/i);
    expect(() => verify(signIdToken({ aud: 'someone-else' }))).toThrowError(/not issued for this application/i);
    const now = Math.floor(Date.now() / 1000);
    expect(() => verify(signIdToken({ iat: now - 1200, exp: now - 600 }))).toThrowError(/expired/i);
  });

  it('rejects a token from the future and one that is too old', () => {
    const now = Math.floor(Date.now() / 1000);
    expect(() => verify(signIdToken({ iat: now + 3600, exp: now + 7200 }))).toThrowError(/future/i);
    expect(() => verify(signIdToken(), { maxAgeSeconds: 60 })).not.toThrow();
    expect(() => verify(signIdToken({ iat: now - 3600, exp: now + 600 }), { maxAgeSeconds: 60 })).toThrowError(/too old/i);
  });

  it('rejects a mismatched nonce hash and accepts a matching one', () => {
    const token = signIdToken({ nonce: 'raw-nonce-value' });
    const hash = crypto.createHash('sha256').update('raw-nonce-value').digest('hex');
    expect(() => verify(token, { nonceHash: hash })).not.toThrow();
    const otherHash = crypto.createHash('sha256').update('different').digest('hex');
    expect(() => verify(token, { nonceHash: otherHash })).toThrowError(/nonce/i);
    expect(() => verify(signIdToken(), { nonceHash: hash })).toThrowError(/carries no nonce/i);
  });

  it('requires the authorized party when multiple audiences are present', () => {
    const token = signIdToken({ aud: [googleAudience, 'other-client'] });
    expect(() => verify(token)).toThrowError(/authorized party/i);
    const ok = signIdToken({ aud: [googleAudience, 'other-client'], azp: googleAudience });
    expect(() => verify(ok)).not.toThrow();
  });
});

describe('Apple client secret and private key handling', () => {
  const { privateKey: ecPrivate, publicKey: ecPublic } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = ecPrivate.export({ format: 'pem', type: 'pkcs8' }) as string;

  it('accepts a P-256 PKCS#8 key and rejects everything else', () => {
    expect(inspectApplePrivateKey(pem).ok).toBe(true);
    expect(inspectApplePrivateKey('not a key').ok).toBe(false);
    const rsaPem = privateKey.export({ format: 'pem', type: 'pkcs8' }) as string;
    expect(inspectApplePrivateKey(rsaPem).ok).toBe(false);
  });

  it('mints a short-lived ES256 client secret Apple can verify', () => {
    const secret = buildAppleClientSecret({
      teamId: 'A1B2C3D4E5',
      keyId: 'F6G7H8I9J0',
      servicesId: 'com.example.wmpc.web',
      privateKeyPem: pem,
      clock: () => 1_800_000_000_000,
    });
    const [headerPart, payloadPart, signaturePart] = secret.split('.');
    const header = JSON.parse(Buffer.from(headerPart.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());
    const payload = JSON.parse(Buffer.from(payloadPart.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());
    expect(header).toMatchObject({ alg: 'ES256', kid: 'F6G7H8I9J0' });
    expect(payload).toMatchObject({
      iss: 'A1B2C3D4E5',
      aud: 'https://appleid.apple.com',
      sub: 'com.example.wmpc.web',
      iat: 1_800_000_000,
    });
    expect(payload.exp - payload.iat).toBeLessThanOrEqual(15_777_000);
    const verifier = crypto.createVerify('SHA256');
    verifier.update(`${headerPart}.${payloadPart}`);
    expect(
      verifier.verify(
        { key: ecPublic.export({ format: 'pem', type: 'spki' }) as string, dsaEncoding: 'ieee-p1363' },
        Buffer.from(signaturePart.replace(/-/g, '+').replace(/_/g, '/'), 'base64'),
      ),
    ).toBe(true);
  });

  it('refuses to sign with an invalid key instead of sending an empty secret', () => {
    expect(() =>
      buildAppleClientSecret({ teamId: 'A1B2C3D4E5', keyId: 'F6G7H8I9J0', servicesId: 'com.example.wmpc.web', privateKeyPem: 'nope' }),
    ).toThrowError(/PKCS#8/i);
  });
});

// ---------------------------------------------------------------------------
// reCAPTCHA / Turnstile verification decisions
// ---------------------------------------------------------------------------

function fakeFetch(body: unknown, status = 200): FetchLike {
  return async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
}

describe('reCAPTCHA server verification', () => {
  const base = {
    secret: 'test-secret',
    token: 'token-value',
    expectedHostnames: ['shop.example.com'],
    expectedAction: 'wmpc_auth_login',
    minScore: 0.5,
  };

  it('accepts a matching v3 token', async () => {
    const result = await verifyRecaptchaToken({
      ...base,
      fetchImpl: fakeFetch({ success: true, score: 0.9, action: 'wmpc_auth_login', hostname: 'shop.example.com', challenge_ts: new Date().toISOString() }),
    });
    expect(result.success).toBe(true);
    expect(result.score).toBe(0.9);
  });

  it('rejects a low score', async () => {
    const result = await verifyRecaptchaToken({
      ...base,
      fetchImpl: fakeFetch({ success: true, score: 0.1, action: 'wmpc_auth_login', hostname: 'shop.example.com' }),
    });
    expect(result.success).toBe(false);
    expect(result.reason).toMatch(/below the configured minimum/);
  });

  it('rejects a token minted for a different action', async () => {
    const result = await verifyRecaptchaToken({
      ...base,
      fetchImpl: fakeFetch({ success: true, score: 0.9, action: 'wmpc_auth_register', hostname: 'shop.example.com' }),
    });
    expect(result.success).toBe(false);
    expect(result.errorCodes).toContain('action-mismatch');
  });

  it('rejects a token minted on another hostname', async () => {
    const result = await verifyRecaptchaToken({
      ...base,
      fetchImpl: fakeFetch({ success: true, score: 0.9, action: 'wmpc_auth_login', hostname: 'attacker.example' }),
    });
    expect(result.success).toBe(false);
    expect(result.errorCodes).toContain('invalid-hostname');
  });

  it('rejects provider-level failures, missing tokens and stale challenges', async () => {
    const failed = await verifyRecaptchaToken({
      ...base,
      fetchImpl: fakeFetch({ success: false, 'error-codes': ['invalid-input-response'] }),
    });
    expect(failed.success).toBe(false);
    const missing = await verifyRecaptchaToken({ ...base, token: '', fetchImpl: fakeFetch({ success: true }) });
    expect(missing.success).toBe(false);
    const stale = await verifyRecaptchaToken({
      ...base,
      fetchImpl: fakeFetch({
        success: true,
        score: 0.9,
        action: 'wmpc_auth_login',
        hostname: 'shop.example.com',
        challenge_ts: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      }),
    });
    expect(stale.success).toBe(false);
    expect(stale.errorCodes).toContain('stale-challenge');

    const future = await verifyRecaptchaToken({
      ...base,
      clock: () => Date.now(),
      fetchImpl: fakeFetch({
        success: true,
        score: 0.9,
        action: 'wmpc_auth_login',
        hostname: 'shop.example.com',
        challenge_ts: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      }),
    });
    expect(future.success).toBe(false);
    expect(future.errorCodes).toContain('stale-challenge');
  });

  it('fails closed when the provider is unreachable', async () => {
    const result = await verifyRecaptchaToken({
      ...base,
      fetchImpl: async () => {
        throw new Error('network down');
      },
    });
    expect(result.success).toBe(false);
    expect(result.errorCodes).toContain('verification-unavailable');
  });
});

describe('Turnstile server verification', () => {
  const base = { secret: 'test-secret', token: 'token-value', expectedHostnames: ['shop.example.com'] };

  it('accepts a token for an allowed hostname', async () => {
    const result = await verifyTurnstileToken({
      ...base,
      fetchImpl: fakeFetch({ success: true, hostname: 'shop.example.com' }),
    });
    expect(result.success).toBe(true);
  });

  it('rejects a token issued for another hostname and a failed verification', async () => {
    const wrongHost = await verifyTurnstileToken({ ...base, fetchImpl: fakeFetch({ success: true, hostname: 'attacker.example' }) });
    expect(wrongHost.success).toBe(false);
    const failed = await verifyTurnstileToken({ ...base, fetchImpl: fakeFetch({ success: false, 'error-codes': ['timeout-or-duplicate'] }) });
    expect(failed.success).toBe(false);
  });

  it('sends the secret only in the POST body, never in a URL', async () => {
    let seenUrl = '';
    let seenBody = '';
    await verifyTurnstileToken({
      ...base,
      fetchImpl: async (url, init) => {
        seenUrl = url;
        seenBody = init?.body ?? '';
        return { ok: true, status: 200, json: async () => ({ success: true, hostname: 'shop.example.com' }) };
      },
    });
    expect(seenUrl).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    expect(seenUrl).not.toContain('test-secret');
    expect(seenBody).toContain('secret=test-secret');
  });
});

describe('credential probe for the Validate action', () => {
  it('reports a rejected secret as not recognised', async () => {
    const result = await probeBotSecret('recaptcha', 'wrong', fakeFetch({ success: false, 'error-codes': ['invalid-input-secret'] }));
    expect(result.recognised).toBe(false);
  });

  it('treats a rejected dummy token as proof the secret is recognised', async () => {
    const result = await probeBotSecret('turnstile', 'right', fakeFetch({ success: false, 'error-codes': ['invalid-input-response'] }));
    expect(result.recognised).toBe(true);
  });

  it('stays inconclusive when the provider cannot be reached', async () => {
    const result = await probeBotSecret('recaptcha', 'x', async () => {
      throw new Error('offline');
    });
    expect(result.recognised).toBeNull();
  });
});

describe('secret key naming', () => {
  it('namespaces every credential under auth.* so the overview can list them', () => {
    for (const key of Object.values(AUTH_PROVIDER_SECRET_KEYS).flatMap((entry) => Object.values(entry))) {
      expect(key).toMatch(/^auth\.[a-z0-9_.]+$/);
    }
    expect(AUTH_PROVIDER_SECRET_KEYS.google.clientSecret).not.toBe(AUTH_PROVIDER_SECRET_KEYS.apple.privateKey);
  });
});
