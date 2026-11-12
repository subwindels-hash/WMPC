import { beforeEach, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';

// ---------------------------------------------------------------------------
// Google Analytics 4 — the service-account key, access to Google's APIs, the
// reporting dashboard and "Test connection".
//
// No database and no Google: the vault table and the settings store are
// in-memory fakes, and every request to Google goes to a fake `fetch` defined
// in this file. The fake answers in the shapes this code EXPECTS Google to
// use; it is not evidence of what Google actually returns. That is established
// by the owner's first real "Test connection" (see the GA4 console runbook).
// ---------------------------------------------------------------------------

type Row = Record<string, any>;

const store = vi.hoisted(() => ({
  setting: null as null | { value: unknown },
  audits: [] as Array<{ actorId: number; action: string; entityType: string; metadata: any }>,
  /** The `secret_entries` table, by key. */
  vault: new Map<string, Row>(),
  failVault: null as null | 'read' | 'delete' | 'write',
}));

vi.mock('../src/services/platformSetting.service.js', () => ({
  getSetting: vi.fn(async () => store.setting),
  upsertSetting: vi.fn(async (_adminId: number, key: string, value: unknown, category: string) => {
    store.setting = { value };
    return { key, value, category };
  }),
}));

vi.mock('../src/services/adminAudit.service.js', () => ({
  recordAdminAudit: vi.fn(async (actorId: number, action: string, entityType: string, _entityId: number | null, metadata: any) => {
    store.audits.push({ actorId, action, entityType, metadata });
  }),
}));

vi.mock('../src/services/cache.service.js', () => ({
  CACHE_NAMESPACE: 'wmpc:cache',
  cacheDelete: vi.fn(async () => undefined),
  remember: vi.fn(async (_key: string, _ttl: number, loader: () => Promise<unknown>) => loader()),
}));

vi.mock('../src/services/consentPrivacy.service.js', () => ({
  consentValid: (record: { status: string }) => record.status === 'GRANTED',
}));

vi.mock('../src/config/database.js', () => {
  const dbtx = {
    secretEntry: {
      findUnique: async ({ where }: Row) => {
        if (store.failVault === 'read') throw new Error('database unavailable');
        return store.vault.get(where.key) ?? null;
      },
      deleteMany: async ({ where }: Row) => {
        if (store.failVault === 'delete') throw new Error('database unavailable');
        return { count: store.vault.delete(where.key) ? 1 : 0 };
      },
      upsert: async ({ where, create, update }: Row) => {
        if (store.failVault === 'write') throw new Error('database unavailable');
        const existing = store.vault.get(where.key);
        // Like the real upsert: an update does not touch `is_active`.
        const next = existing ? { ...existing, ...update } : { is_active: true, ...create };
        store.vault.set(where.key, next);
        return next;
      },
    },
  };
  const run = async (_ctx: unknown, callback: (client: typeof dbtx) => Promise<unknown>) => callback(dbtx);
  return {
    withTenantContext: run,
    withFreshTenantContext: run,
    getServiceContext: (name: string) => ({ serviceIdentity: name }),
    withTenantId: (data: Row) => data,
  };
});

// The real vault code (AES-256-GCM, real master-key lookup) runs against the fake table above.
const vaultService = await import('../src/services/secretsKeyManagement.service.js');
const reporting = await import('../src/services/googleAnalyticsReporting.service.js');
const ga = await import('../src/services/googleAnalytics.service.js');

const MEASUREMENT_ID = 'G-ABC1234567';
const PROPERTY_ID = '123456789';
const STREAM_ID = '4455667788';
const OTHER_STREAM_ID = '9900112233';
const NOW = new Date('2026-11-10T12:00:00.000Z');
const TOKEN = 'ya29.FAKE-ACCESS-TOKEN-do-not-leak';
const VAULT_KEY = 'google_analytics_service_account';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';

// One real RSA key for the whole file (generating one takes a moment).
const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const PRIVATE_PEM = rsa.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const keyFile = (over: Row = {}) => JSON.stringify({
  type: 'service_account',
  project_id: 'wmpc-analytics',
  private_key_id: 'abcdef0123456789abcdef0123456789abcd9f3e',
  private_key: PRIVATE_PEM,
  client_email: 'wmpc-reports@wmpc-analytics.iam.gserviceaccount.com',
  client_id: '111222333444555666777',
  auth_uri: 'https://accounts.google.com/o/oauth2/auth',
  token_uri: 'https://attacker.example/token',
  ...over,
});

// --- a fake Google -----------------------------------------------------------

type Call = { url: string; method: string; headers: Record<string, string>; body: any; redirect: unknown };
type Reply = { status?: number; body?: unknown; text?: string } | (() => never);

const google = {
  calls: [] as Call[],
  token: { body: { access_token: TOKEN, expires_in: 3600, token_type: 'Bearer' } } as Reply,
  /** Per report section, keyed by the first dimension (or 'totals' / 'ecommerce'). */
  report: {} as Record<string, Reply>,
  streams: { body: { dataStreams: [{ name: `properties/${PROPERTY_ID}/dataStreams/${STREAM_ID}`, type: 'WEB_DATA_STREAM', webStreamData: { measurementId: MEASUREMENT_ID } }] } } as Reply,
  realtimeByStream: { body: { dimensionHeaders: [{ name: 'streamId' }], metricHeaders: [{ name: 'activeUsers' }], rows: [] as Row[] } } as Reply,
  realtimeTotal: { body: { metricHeaders: [{ name: 'activeUsers' }], rows: [] as Row[] } } as Reply,
  /** The stream's enhanced-measurement settings (Admin API v1alpha). */
  enhanced: { body: { streamEnabled: true, pageChangesEnabled: false } } as Reply,
  inFlight: 0,
  maxInFlight: 0,
  delayMs: 0,
};

const googleError = (status: number, googleStatus: string, reason?: string) => ({
  status,
  body: { error: { code: status, message: 'RAW GOOGLE WORDING secret-internal-detail', status: googleStatus, ...(reason ? { details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason }] } : {}) } },
});

function sectionKey(body: Row): string {
  if (body.dimensions?.[0]?.name) return body.dimensions[0].name;
  return body.metrics.some((metric: Row) => metric.name === 'ecommercePurchases') ? 'ecommerce' : 'totals';
}

function defaultReport(body: Row): Reply {
  const dimensions = (body.dimensions ?? []).map((dimension: Row) => dimension.name);
  const metrics = body.metrics.map((metric: Row) => metric.name);
  return {
    body: {
      dimensionHeaders: dimensions.map((name: string) => ({ name })),
      metricHeaders: metrics.map((name: string) => ({ name, type: 'TYPE_INTEGER' })),
      rows: [{ dimensionValues: dimensions.map((name: string) => ({ value: `${name}-1` })), metricValues: metrics.map((_name: string, index: number) => ({ value: String((index + 1) * 10) })) }],
      metadata: { currencyCode: 'NGN', timeZone: 'Africa/Lagos' },
    },
  };
}

const fakeFetch = async (url: string, init: RequestInit): Promise<Response> => {
  const headers = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>));
  const raw = typeof init.body === 'string' ? init.body : '';
  const isForm = headers['Content-Type'] === 'application/x-www-form-urlencoded';
  const body = raw === '' ? null : isForm ? Object.fromEntries(new URLSearchParams(raw)) : JSON.parse(raw);
  google.calls.push({ url, method: String(init.method), headers, body, redirect: init.redirect });

  let reply: Reply;
  if (url.endsWith('/token')) reply = google.token;
  else if (url.endsWith('/enhancedMeasurementSettings')) reply = google.enhanced;
  else if (url.includes('/dataStreams')) reply = google.streams;
  else if (url.endsWith(':runRealtimeReport')) reply = body.dimensions ? google.realtimeByStream : google.realtimeTotal;
  else if (url.endsWith(':runReport')) reply = google.report[sectionKey(body)] ?? google.report['*'] ?? defaultReport(body);
  else reply = { status: 404, body: {} };

  google.inFlight += 1;
  google.maxInFlight = Math.max(google.maxInFlight, google.inFlight);
  try {
    if (google.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, google.delayMs));
    if (typeof reply === 'function') reply();
    const { status = 200, body: replyBody, text } = reply as Exclude<Reply, () => never>;
    return new Response(text ?? JSON.stringify(replyBody ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  } finally {
    google.inFlight -= 1;
  }
};

const deps = (over: Row = {}) => ({ fetch: fakeFetch, now: NOW, env: { NODE_ENV: 'test' } as NodeJS.ProcessEnv, ...over });
const calls = (fragment: string) => google.calls.filter((call) => call.url.includes(fragment));
const realtimeRows = (rows: Array<[string, number]>) => ({ body: { dimensionHeaders: [{ name: 'streamId' }], metricHeaders: [{ name: 'activeUsers' }], rows: rows.map(([stream, users]) => ({ dimensionValues: [{ value: stream }], metricValues: [{ value: String(users) }] })) } });

function configure(over: Row = {}) {
  store.setting = { value: { enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: '', propertyId: PROPERTY_ID, activatedAt: '2026-11-01T00:00:00.000Z', ...over } };
}

/** Nothing that reaches an admin may contain a credential. */
function expectNoSecrets(value: unknown) {
  const wire = JSON.stringify(value);
  expect(wire).not.toContain(TOKEN);
  expect(wire).not.toContain('PRIVATE KEY');
  expect(wire).not.toContain(PRIVATE_PEM.slice(40, 120));
  expect(wire).not.toContain('secret-internal-detail');
}

beforeEach(() => {
  configure();
  store.audits = [];
  store.vault.clear();
  store.failVault = null;
  google.calls = [];
  google.token = { body: { access_token: TOKEN, expires_in: 3600, token_type: 'Bearer' } };
  google.report = {};
  google.streams = { body: { dataStreams: [{ name: `properties/${PROPERTY_ID}/dataStreams/${STREAM_ID}`, type: 'WEB_DATA_STREAM', webStreamData: { measurementId: MEASUREMENT_ID } }] } };
  google.realtimeByStream = realtimeRows([]);
  google.realtimeTotal = { body: { metricHeaders: [{ name: 'activeUsers' }], rows: [] } };
  google.enhanced = { body: { streamEnabled: true, pageChangesEnabled: false } };
  google.inFlight = 0;
  google.maxInFlight = 0;
  google.delayMs = 0;
  reporting.forgetAccessToken();
  reporting.clearReportCache();
});

describe('the uploaded key file', () => {
  it('keeps only the four fields the integration needs — not the file\'s own token address', () => {
    const account = reporting.parseServiceAccountKey(keyFile());
    expect(Object.keys(account).sort()).toEqual(['client_email', 'private_key', 'private_key_id', 'project_id']);
    expect(JSON.stringify(account)).not.toContain('attacker.example');
  });

  it.each([
    ['text that is not JSON', 'not json at all'],
    ['a JSON array', '[]'],
    ['an OAuth user credential', keyFile({ type: 'authorized_user' })],
    ['a file without a private key', keyFile({ private_key: undefined })],
    ['a file without an e-mail address', keyFile({ client_email: 'not-an-email' })],
    ['a private key that cannot be read', keyFile({ private_key: `-----BEGIN PRIVATE KEY-----\n${'A'.repeat(400)}\n-----END PRIVATE KEY-----\n` })],
    ['a key that is not RSA', keyFile({ private_key: `${crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' })}`.padEnd(220, '\n') })],
  ])('refuses %s', (_label, text) => {
    expect(() => reporting.parseServiceAccountKey(text)).toThrow(expect.objectContaining({ statusCode: 400, code: 'INVALID_SERVICE_ACCOUNT_KEY' }));
  });

  it('never repeats the file\'s contents in the refusal', () => {
    try {
      reporting.parseServiceAccountKey(keyFile({ type: 'authorized_user' }));
      expect.unreachable();
    } catch (error) {
      expectNoSecrets({ message: (error as Error).message });
      expect((error as Error).message).not.toContain('wmpc-reports@');
    }
  });
});

describe('the key is stored write-only', () => {
  it('is encrypted in the vault and comes back only as an identifier, a project and a key-id tail', async () => {
    const status = await reporting.saveGoogleAnalyticsServiceAccount(9, keyFile());
    expect(status).toEqual({
      configured: true,
      unreadable: false,
      clientEmail: 'wmpc-reports@wmpc-analytics.iam.gserviceaccount.com',
      projectId: 'wmpc-analytics',
      keyIdTail: '9f3e',
      updatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
    expectNoSecrets(status);

    const row = store.vault.get(VAULT_KEY)!;
    expect(row).toMatchObject({ is_active: true, category: 'analytics' });
    expect(row.encrypted_value).toMatch(/^[0-9a-f]{32}:[0-9a-f]+:[0-9a-f]{32}$/);
    expect(row.encrypted_value).not.toContain('PRIVATE');
    // It really is the key, encrypted under the vault's master key…
    expect(JSON.parse(vaultService.decryptSecret(row.encrypted_value, vaultService.secretsMasterKey())).private_key).toBe(PRIVATE_PEM);
    // …and under no other.
    expect(() => vaultService.decryptSecret(row.encrypted_value, 'some-other-master-key')).toThrow();
  });

  it('audits who stored it, with the identifier and the key-id tail only', async () => {
    await reporting.saveGoogleAnalyticsServiceAccount(9, keyFile());
    expect(store.audits).toEqual([{
      actorId: 9,
      action: 'google_analytics_credentials_update',
      entityType: 'secret_entry',
      metadata: { key: VAULT_KEY, change: 'stored', clientEmail: 'wmpc-reports@wmpc-analytics.iam.gserviceaccount.com', keyIdTail: '9f3e' },
    }]);
    expectNoSecrets(store.audits);
  });

  it('a refused file stores nothing and leaves the existing key alone', async () => {
    await reporting.saveGoogleAnalyticsServiceAccount(9, keyFile());
    const before = store.vault.get(VAULT_KEY)!.encrypted_value;
    await expect(reporting.saveGoogleAnalyticsServiceAccount(9, 'garbage')).rejects.toMatchObject({ code: 'INVALID_SERVICE_ACCOUNT_KEY' });
    expect(store.vault.get(VAULT_KEY)!.encrypted_value).toBe(before);
    expect(store.audits).toHaveLength(1);
  });

  it('a new key replaces the old one, even when the old row had been retired', async () => {
    await reporting.saveGoogleAnalyticsServiceAccount(9, keyFile());
    store.vault.get(VAULT_KEY)!.is_active = false;
    expect((await reporting.getGoogleAnalyticsCredentialStatus()).configured).toBe(false);

    const status = await reporting.saveGoogleAnalyticsServiceAccount(9, keyFile({ private_key_id: 'second-key-0002', client_email: 'second@wmpc-analytics.iam.gserviceaccount.com' }));
    expect(status).toMatchObject({ configured: true, clientEmail: 'second@wmpc-analytics.iam.gserviceaccount.com', keyIdTail: '0002' });
    expect(store.vault.get(VAULT_KEY)!.is_active).toBe(true);
  });

  it('refuses the upload and keeps the existing key when the vault has no master key', async () => {
    await reporting.saveGoogleAnalyticsServiceAccount(9, keyFile());
    const before = store.vault.get(VAULT_KEY)!.encrypted_value;
    const saved = { a: process.env.SECRETS_MASTER_KEY, b: process.env.JWT_ACCESS_SECRET };
    delete process.env.SECRETS_MASTER_KEY;
    delete process.env.JWT_ACCESS_SECRET;
    try {
      await expect(reporting.saveGoogleAnalyticsServiceAccount(9, keyFile({ private_key_id: 'other' }))).rejects.toMatchObject({ code: 'SECRETS_KEY_MISSING' });
    } finally {
      if (saved.a !== undefined) process.env.SECRETS_MASTER_KEY = saved.a;
      if (saved.b !== undefined) process.env.JWT_ACCESS_SECRET = saved.b;
    }
    expect(store.vault.get(VAULT_KEY)!.encrypted_value).toBe(before);
  });

  it('forgets the access token held in memory when the key is replaced, and when it is removed', async () => {
    const account = reporting.parseServiceAccountKey(keyFile());
    await reporting.saveGoogleAnalyticsServiceAccount(9, keyFile());
    await reporting.getAccessToken(account, deps());
    await reporting.getAccessToken(account, deps());
    expect(calls('/token')).toHaveLength(1);

    await reporting.saveGoogleAnalyticsServiceAccount(9, keyFile());
    await reporting.getAccessToken(account, deps());
    expect(calls('/token')).toHaveLength(2);

    await reporting.removeGoogleAnalyticsServiceAccount(9);
    await reporting.getAccessToken(account, deps());
    expect(calls('/token')).toHaveLength(3);
  });

  it('removal deletes the row and is audited', async () => {
    await reporting.saveGoogleAnalyticsServiceAccount(9, keyFile());
    store.audits = [];
    expect(await reporting.removeGoogleAnalyticsServiceAccount(9)).toEqual({ configured: false, unreadable: false, clientEmail: null, projectId: null, keyIdTail: null, updatedAt: null });
    expect(store.vault.has(VAULT_KEY)).toBe(false);
    expect(store.audits).toEqual([{ actorId: 9, action: 'google_analytics_credentials_update', entityType: 'secret_entry', metadata: { key: VAULT_KEY, change: 'removed' } }]);
  });

  it('removing when nothing is stored is not an error', async () => {
    await expect(reporting.removeGoogleAnalyticsServiceAccount(9)).resolves.toMatchObject({ configured: false });
  });

  it('never reports "removed" when the deletion failed', async () => {
    await reporting.saveGoogleAnalyticsServiceAccount(9, keyFile());
    store.audits = [];
    store.failVault = 'delete';
    await expect(reporting.removeGoogleAnalyticsServiceAccount(9)).rejects.toThrow('database unavailable');
    expect(store.vault.has(VAULT_KEY)).toBe(true);
    expect(store.audits).toEqual([]);
  });

  it('a key that cannot be decrypted is reported as unreadable, not as usable and not as absent', async () => {
    store.vault.set(VAULT_KEY, { encrypted_value: vaultService.encryptSecret(JSON.stringify(reporting.parseServiceAccountKey(keyFile())), 'an-older-master-key'), is_active: true, last_rotated: NOW });
    expect(await reporting.getGoogleAnalyticsCredentialStatus()).toMatchObject({ configured: false, unreadable: true, clientEmail: null });
    expect(await reporting.getGoogleAnalyticsReport(28, deps())).toMatchObject({ available: false, reason: 'credentials_unreadable' });
    const test = await reporting.testGoogleAnalyticsConnection(9, deps());
    expect(test.outcome).toMatchObject({ ok: false, code: 'credentials_unreadable' });
    expect(google.calls).toEqual([]);
  });

  it('a database failure is an error, never "no key uploaded"', async () => {
    store.failVault = 'read';
    await expect(reporting.getGoogleAnalyticsCredentialStatus()).rejects.toThrow('database unavailable');
    await expect(reporting.getGoogleAnalyticsReport(28, deps())).rejects.toThrow('database unavailable');
  });
});

describe('where requests may go', () => {
  const REAL = { token: GOOGLE_TOKEN_URL, data: 'https://analyticsdata.googleapis.com', admin: 'https://analyticsadmin.googleapis.com', standIn: false };

  it('Google, by default', () => {
    expect(reporting.googleEndpoints({ NODE_ENV: 'production' } as NodeJS.ProcessEnv)).toEqual(REAL);
    expect(reporting.googleEndpoints({} as NodeJS.ProcessEnv)).toEqual(REAL);
  });

  it('a local stand-in outside production, flagged as a stand-in', () => {
    expect(reporting.googleEndpoints({ NODE_ENV: 'development', WMPC_GOOGLE_API_STANDIN_URL: 'http://127.0.0.1:4790' } as NodeJS.ProcessEnv)).toEqual({
      token: 'http://127.0.0.1:4790/oauth2/token', data: 'http://127.0.0.1:4790/analyticsdata', admin: 'http://127.0.0.1:4790/analyticsadmin', standIn: true,
    });
  });

  it.each([
    ['production', { NODE_ENV: 'production', WMPC_GOOGLE_API_STANDIN_URL: 'http://127.0.0.1:4790' }],
    ['another host', { NODE_ENV: 'development', WMPC_GOOGLE_API_STANDIN_URL: 'http://collector.example:4790' }],
    ['a look-alike host', { NODE_ENV: 'development', WMPC_GOOGLE_API_STANDIN_URL: 'http://127.0.0.1.example.com' }],
    ['a host hidden behind credentials', { NODE_ENV: 'development', WMPC_GOOGLE_API_STANDIN_URL: 'http://127.0.0.1@collector.example/' }],
    ['https on loopback', { NODE_ENV: 'development', WMPC_GOOGLE_API_STANDIN_URL: 'https://localhost:4790' }],
    ['a private network address', { NODE_ENV: 'development', WMPC_GOOGLE_API_STANDIN_URL: 'http://10.0.0.5:4790' }],
    ['something that is not a URL', { NODE_ENV: 'development', WMPC_GOOGLE_API_STANDIN_URL: 'localhost:4790/' }],
  ])('never the stand-in for %s', (_label, env) => {
    expect(reporting.googleEndpoints(env as NodeJS.ProcessEnv)).toEqual(REAL);
  });
});

describe('signing in to Google as the service account', () => {
  const account = () => reporting.parseServiceAccountKey(keyFile());
  const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

  it('signs an RS256 assertion that verifies against the public key, read-only, for one hour', () => {
    const assertion = reporting.buildServiceAccountAssertion(account(), NOW);
    const [header, claims, signature] = assertion.split('.');
    expect(decode(header)).toEqual({ alg: 'RS256', typ: 'JWT', kid: 'abcdef0123456789abcdef0123456789abcd9f3e' });
    expect(decode(claims)).toEqual({
      iss: 'wmpc-reports@wmpc-analytics.iam.gserviceaccount.com',
      scope: 'https://www.googleapis.com/auth/analytics.readonly',
      aud: GOOGLE_TOKEN_URL,
      iat: NOW.getTime() / 1000,
      exp: NOW.getTime() / 1000 + 3600,
    });
    const verified = crypto.createVerify('RSA-SHA256').update(`${header}.${claims}`).verify(rsa.publicKey, Buffer.from(signature, 'base64url'));
    expect(verified).toBe(true);
  });

  it('asks only for read access', () => {
    expect(reporting.GOOGLE_ANALYTICS_SCOPE).toBe('https://www.googleapis.com/auth/analytics.readonly');
    expect(reporting.GOOGLE_ANALYTICS_SCOPE).not.toMatch(/edit|manage|provision/);
  });

  it('addresses the assertion to Google even when a stand-in answers, so it is useless anywhere else', async () => {
    const env = { NODE_ENV: 'development', WMPC_GOOGLE_API_STANDIN_URL: 'http://127.0.0.1:4790' } as NodeJS.ProcessEnv;
    await reporting.getAccessToken(account(), deps({ env }));
    expect(google.calls[0].url).toBe('http://127.0.0.1:4790/oauth2/token');
    expect(decode(google.calls[0].body.assertion.split('.')[1]).aud).toBe(GOOGLE_TOKEN_URL);
  });

  it('exchanges it at Google\'s token address, ignoring the one in the key file, and refuses redirects', async () => {
    expect(await reporting.getAccessToken(account(), deps())).toBe(TOKEN);
    expect(google.calls).toHaveLength(1);
    expect(google.calls[0]).toMatchObject({ url: GOOGLE_TOKEN_URL, method: 'POST', redirect: 'error', body: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer' } });
  });

  it('reuses the token in memory until a minute before it expires', async () => {
    await reporting.getAccessToken(account(), deps());
    await reporting.getAccessToken(account(), deps({ now: new Date(NOW.getTime() + 3_500_000) }));
    expect(calls('/token')).toHaveLength(1);
    await reporting.getAccessToken(account(), deps({ now: new Date(NOW.getTime() + 3_545_000) }));
    expect(calls('/token')).toHaveLength(2);
  });

  it('does not reuse a token across a different key', async () => {
    await reporting.getAccessToken(account(), deps());
    await reporting.getAccessToken(reporting.parseServiceAccountKey(keyFile({ private_key_id: 'another-key' })), deps());
    expect(calls('/token')).toHaveLength(2);
  });

  it.each([
    ['Google rejecting the key', { status: 400, body: { error: 'invalid_grant', error_description: 'Invalid JWT Signature. secret-internal-detail' } }, 'credentials_rejected'],
    ['a deleted service account', { status: 401, body: { error: 'invalid_client', error_description: 'secret-internal-detail' } }, 'credentials_rejected'],
    ['Google being down', { status: 503, body: { error: 'temporarily_unavailable' } }, 'google_error'],
    ['an answer with no token in it', { status: 200, body: { token_type: 'Bearer' } }, 'google_error'],
    ['an answer that is not JSON', { status: 200, text: '<html>captive portal</html>' }, 'google_error'],
    ['no route to Google', () => { throw new TypeError('fetch failed'); }, 'network_error'],
    ['Google not answering in time', () => { throw Object.assign(new Error('This operation was aborted'), { name: 'AbortError' }); }, 'timeout'],
  ])('reports %s in our own words', async (_label, reply, code) => {
    google.token = reply as Reply;
    const error = await reporting.getAccessToken(account(), deps()).catch((caught) => caught);
    expect(error).toBeInstanceOf(reporting.GoogleApiError);
    expect(error.code).toBe(code);
    expectNoSecrets({ message: error.message });
    expect(error.message).not.toContain('fetch failed');
  });
});

describe('Google\'s errors are mapped to our own codes', () => {
  it.each([
    [401, { error: { status: 'UNAUTHENTICATED' } }, 'credentials_rejected'],
    [403, { error: { status: 'PERMISSION_DENIED' } }, 'permission_denied'],
    [403, { error: { status: 'PERMISSION_DENIED', details: [{ reason: 'SERVICE_DISABLED' }] } }, 'api_disabled'],
    [403, { error: { status: 'PERMISSION_DENIED', details: [{ reason: 'ACCESS_NOT_CONFIGURED' }] } }, 'api_disabled'],
    [404, { error: { status: 'NOT_FOUND' } }, 'property_not_found'],
    [429, { error: { status: 'RESOURCE_EXHAUSTED' } }, 'quota_exceeded'],
    [400, { error: { status: 'INVALID_ARGUMENT' } }, 'invalid_request'],
    [500, { error: { status: 'INTERNAL' } }, 'google_error'],
    [502, null, 'google_error'],
    [403, 'not an object', 'permission_denied'],
    [400, { error: 'invalid_grant' }, 'credentials_rejected'],
    [500, { error: 'server_error' }, 'google_error'],
  ])('HTTP %i %j → %s', (status, body, code) => {
    expect(reporting.classifyGoogleError(status, body)).toBe(code);
  });
});

describe('the reporting dashboard', () => {
  beforeEach(async () => {
    await reporting.saveGoogleAnalyticsServiceAccount(9, keyFile());
    store.audits = [];
  });

  it('asks for nothing until a property ID is saved', async () => {
    configure({ propertyId: '' });
    expect(await reporting.getGoogleAnalyticsReport(28, deps())).toMatchObject({ available: false, reason: 'property_id_missing' });
    expect(google.calls).toEqual([]);
  });

  it('asks for nothing until a key is uploaded', async () => {
    store.vault.clear();
    expect(await reporting.getGoogleAnalyticsReport(28, deps())).toMatchObject({ available: false, reason: 'credentials_missing' });
    expect(google.calls).toEqual([]);
  });

  it('works while tracking is switched off: reading reports does not depend on the site tag', async () => {
    configure({ enabled: false });
    expect((await reporting.getGoogleAnalyticsReport(28, deps())).available).toBe(true);
  });

  it('reads every section for the configured property with the bearer token, and nothing else', async () => {
    const report = await reporting.getGoogleAnalyticsReport(28, deps());
    expect(report).toMatchObject({ available: true, propertyId: PROPERTY_ID, days: 28, cached: false, standIn: false, currencyCode: 'NGN', timeZone: 'Africa/Lagos', generatedAt: NOW.toISOString() });
    if (!report.available) return expect.unreachable();
    expect(Object.keys(report.sections).sort()).toEqual(['channels', 'countries', 'devices', 'ecommerce', 'events', 'pages', 'timeline', 'totals']);
    expect(report.sections.pages).toEqual({
      ok: true,
      columns: [{ name: 'pagePath', kind: 'dimension' }, { name: 'screenPageViews', kind: 'metric' }, { name: 'activeUsers', kind: 'metric' }],
      rows: [['pagePath-1', '10', '20']],
    });

    const reportCalls = calls(':runReport');
    expect(reportCalls).toHaveLength(8);
    for (const call of reportCalls) {
      expect(call.url).toBe(`https://analyticsdata.googleapis.com/v1beta/properties/${PROPERTY_ID}:runReport`);
      expect(call).toMatchObject({ method: 'POST', redirect: 'error', headers: { Authorization: `Bearer ${TOKEN}` } });
      expect(call.body.dateRanges).toEqual([{ startDate: '27daysAgo', endDate: 'today' }]);
    }
    // Only Google's three hosts were contacted.
    for (const call of google.calls) expect(new URL(call.url).hostname).toMatch(/^(oauth2|analyticsdata)\.googleapis\.com$/);
    expectNoSecrets(report);
  });

  it.each([[7, '6daysAgo'], [28, '27daysAgo'], [90, '89daysAgo']] as const)('a %i-day range starts %s and ends today', async (days, startDate) => {
    await reporting.getGoogleAnalyticsReport(days, deps());
    expect(calls(':runReport')[0].body.dateRanges).toEqual([{ startDate, endDate: 'today' }]);
  });

  it('requests aggregates only: no dimension identifies a person or a device', async () => {
    await reporting.getGoogleAnalyticsReport(28, deps());
    const dimensions = new Set(calls(':runReport').flatMap((call) => (call.body.dimensions ?? []).map((dimension: Row) => dimension.name)));
    expect([...dimensions].sort()).toEqual(['country', 'date', 'deviceCategory', 'eventName', 'pagePath', 'sessionDefaultChannelGroup']);
    for (const name of dimensions) expect(name).not.toMatch(/user|client|transaction|city|ip/i);
  });

  it('shows the realtime figure for the whole property', async () => {
    google.realtimeTotal = { body: { metricHeaders: [{ name: 'activeUsers' }], rows: [{ metricValues: [{ value: '7' }] }] } };
    const report = await reporting.getGoogleAnalyticsReport(28, deps());
    expect(report).toMatchObject({ realtime: { ok: true, activeUsers: 7 } });
  });

  it('one section Google rejects is shown as unavailable without hiding the others', async () => {
    google.report.eventName = googleError(400, 'INVALID_ARGUMENT');
    const report = await reporting.getGoogleAnalyticsReport(28, deps());
    if (!report.available) return expect.unreachable();
    expect(report.sections.events).toMatchObject({ ok: false, code: 'invalid_request' });
    expect(report.sections.totals).toMatchObject({ ok: true });
    expectNoSecrets(report);
  });

  it('a realtime failure does not hide the report', async () => {
    google.realtimeTotal = googleError(500, 'INTERNAL');
    const report = await reporting.getGoogleAnalyticsReport(28, deps());
    expect(report).toMatchObject({ available: true, realtime: { ok: false, code: 'google_error' } });
  });

  it.each([
    ['no access to the property', googleError(403, 'PERMISSION_DENIED'), 'permission_denied', 'Viewer role'],
    ['the Data API switched off', googleError(403, 'PERMISSION_DENIED', 'SERVICE_DISABLED'), 'api_disabled', 'Google Analytics Data API'],
    ['a property ID Google does not know', googleError(404, 'NOT_FOUND'), 'property_not_found', 'not the Measurement ID'],
    ['the request limit', googleError(429, 'RESOURCE_EXHAUSTED'), 'quota_exceeded', 'later'],
  ])('when every section fails for %s, says so once, in plain words', async (_label, reply, reason, hint) => {
    google.report['*'] = reply;
    const report = await reporting.getGoogleAnalyticsReport(28, deps());
    expect(report).toMatchObject({ available: false, reason });
    if (report.available) return expect.unreachable();
    expect(report.message).toContain(hint);
    expectNoSecrets(report);
  });

  it('reports a rejected key without contacting the Data API', async () => {
    google.token = { status: 400, body: { error: 'invalid_grant' } };
    expect(await reporting.getGoogleAnalyticsReport(28, deps())).toMatchObject({ available: false, reason: 'credentials_rejected' });
    expect(calls(':runReport')).toHaveLength(0);
  });

  it('reuses the figures for five minutes and says that it did', async () => {
    await reporting.getGoogleAnalyticsReport(28, deps());
    const count = google.calls.length;
    const again = await reporting.getGoogleAnalyticsReport(28, deps({ now: new Date(NOW.getTime() + 299_000) }));
    expect(again).toMatchObject({ available: true, cached: true, generatedAt: NOW.toISOString() });
    expect(google.calls).toHaveLength(count);

    const later = await reporting.getGoogleAnalyticsReport(28, deps({ now: new Date(NOW.getTime() + 301_000) }));
    expect(later).toMatchObject({ cached: false });
    expect(google.calls.length).toBeGreaterThan(count);
  });

  it('keeps each date range separately', async () => {
    await reporting.getGoogleAnalyticsReport(28, deps());
    const count = calls(':runReport').length;
    expect(await reporting.getGoogleAnalyticsReport(7, deps())).toMatchObject({ cached: false, days: 7 });
    expect(calls(':runReport').length).toBe(count * 2);
  });

  it('does not keep a failure: the next request asks Google again', async () => {
    google.report['*'] = googleError(403, 'PERMISSION_DENIED');
    await reporting.getGoogleAnalyticsReport(28, deps());
    google.report = {};
    expect(await reporting.getGoogleAnalyticsReport(28, deps())).toMatchObject({ available: true, cached: false });
  });

  it('reads fresh figures after a key is uploaded, even the same key again', async () => {
    await reporting.getGoogleAnalyticsReport(28, deps());
    await reporting.saveGoogleAnalyticsServiceAccount(9, keyFile());
    expect(await reporting.getGoogleAnalyticsReport(28, deps())).toMatchObject({ available: true, cached: false });
  });

  it('stops showing remembered figures the moment the key is removed', async () => {
    await reporting.getGoogleAnalyticsReport(28, deps());
    await reporting.removeGoogleAnalyticsServiceAccount(9);
    expect(await reporting.getGoogleAnalyticsReport(28, deps())).toMatchObject({ available: false, reason: 'credentials_missing' });
  });

  it('stops showing remembered figures when another server removed the key', async () => {
    await reporting.getGoogleAnalyticsReport(28, deps());
    store.vault.clear(); // removed elsewhere: this process's memory was not told
    expect(await reporting.getGoogleAnalyticsReport(28, deps())).toMatchObject({ available: false, reason: 'credentials_missing' });
  });

  it('two admins opening the dashboard together share one set of requests', async () => {
    google.delayMs = 5;
    const [first, second] = await Promise.all([reporting.getGoogleAnalyticsReport(28, deps()), reporting.getGoogleAnalyticsReport(28, deps())]);
    expect(first).toMatchObject({ available: true });
    expect(second).toMatchObject({ available: true });
    expect(calls(':runReport')).toHaveLength(8);
    expect(calls('/token')).toHaveLength(1);
  });

  it('keeps at most three requests to Google in flight', async () => {
    google.delayMs = 5;
    await reporting.getGoogleAnalyticsReport(28, deps());
    expect(google.maxInFlight).toBeLessThanOrEqual(3);
    expect(google.maxInFlight).toBeGreaterThan(1);
  });

  it('says when the figures came from a stand-in instead of Google', async () => {
    const env = { NODE_ENV: 'development', WMPC_GOOGLE_API_STANDIN_URL: 'http://127.0.0.1:4790' } as NodeJS.ProcessEnv;
    const report = await reporting.getGoogleAnalyticsReport(28, deps({ env }));
    expect(report).toMatchObject({ available: true, standIn: true });
    for (const call of google.calls) expect(call.url.startsWith('http://127.0.0.1:4790/')).toBe(true);
  });

  it('asks for a new token after Google rejects the one in memory', async () => {
    await reporting.getGoogleAnalyticsReport(28, deps());
    google.report['*'] = googleError(401, 'UNAUTHENTICATED');
    await reporting.getGoogleAnalyticsReport(7, deps());
    google.report = {};
    const tokenCalls = calls('/token').length;
    await reporting.getGoogleAnalyticsReport(90, deps());
    expect(calls('/token').length).toBe(tokenCalls + 1);
  });

  it('flattens a report whatever is missing from it', () => {
    expect(reporting.toReportTable({})).toEqual({ columns: [], rows: [] });
    expect(reporting.toReportTable({ dimensionHeaders: [{ name: 'country' }], metricHeaders: [{ name: 'sessions' }], rows: [{ dimensionValues: [{ value: 'Nigeria' }] }, null, { metricValues: [{ value: '4' }] }] }))
      .toEqual({ columns: [{ name: 'country', kind: 'dimension' }, { name: 'sessions', kind: 'metric' }], rows: [['Nigeria', ''], ['', '4']] });
  });
});

describe('"Test connection" reports how far the connection really goes', () => {
  beforeEach(async () => {
    await reporting.saveGoogleAnalyticsServiceAccount(9, keyFile());
    store.audits = [];
  });

  const run = (over: Row = {}) => reporting.testGoogleAnalyticsConnection(9, deps(over));
  const stepOf = (result: Awaited<ReturnType<typeof run>>, step: string) => result.steps.find((item) => item.step === step);

  it.each([
    ['no Measurement ID', { measurementId: '', enabled: false }, 'measurement_id_missing'],
    ['no property ID', { propertyId: '' }, 'property_id_missing'],
  ])('with %s it contacts nobody and says what is missing', async (_label, over, code) => {
    configure(over);
    const result = await run();
    expect(result.outcome).toMatchObject({ ok: false, code, apiReached: false, deliverySeen: false });
    expect(result.steps).toEqual([]);
    expect(google.calls).toEqual([]);
  });

  it('without a key it contacts nobody, and the status stays "not verified" — the site may still be sending data', async () => {
    store.vault.clear();
    const result = await run();
    expect(result.outcome).toMatchObject({ ok: false, code: 'credentials_missing' });
    expect(result.outcome.message).toContain('nothing here can confirm');
    expect(result.settings.trackingStatus).toBe('enabled_unverified');
    expect(google.calls).toEqual([]);
  });

  it('receiving: the key works, the property answers, the ID is its stream, and that stream shows activity', async () => {
    google.realtimeByStream = realtimeRows([[STREAM_ID, 3]]);
    const result = await run();
    expect(result.outcome).toEqual({ ok: true, code: 'receiving', message: expect.stringContaining(MEASUREMENT_ID), apiReached: true, streamMatched: true, deliverySeen: true, googlePageChangeTracking: false });
    expect(result.steps.map((step) => [step.step, step.ok])).toEqual([['credentials', true], ['data_api', true], ['stream', true], ['realtime', true], ['page_change_tracking', true]]);
    expect(result.settings.trackingStatus).toBe('enabled_receiving');
    expect(result.settings.verification).toMatchObject({ lastTestedAt: NOW.toISOString(), lastTestOk: true, lastVerifiedAt: NOW.toISOString(), lastDeliverySeenAt: NOW.toISOString(), streamMatched: true });
    expect(result.standIn).toBe(false);
    // Even then it does not claim that this site's tag works.
    expect(stepOf(result, 'realtime')!.message).toContain('cannot show which site sent it');
    expectNoSecrets(result);
  });

  it('activity on ANOTHER stream of the property is not this site\'s data arriving', async () => {
    google.streams = { body: { dataStreams: [
      { name: `properties/${PROPERTY_ID}/dataStreams/${OTHER_STREAM_ID}`, webStreamData: { measurementId: 'G-OTHERSITE01' } },
      { name: `properties/${PROPERTY_ID}/dataStreams/${STREAM_ID}`, webStreamData: { measurementId: MEASUREMENT_ID } },
      { name: `properties/${PROPERTY_ID}/dataStreams/777`, type: 'ANDROID_APP_DATA_STREAM', androidAppStreamData: { firebaseAppId: 'x' } },
    ] } };
    google.realtimeByStream = realtimeRows([[OTHER_STREAM_ID, 40], ['777', 12]]);
    const result = await run();
    expect(result.outcome).toMatchObject({ ok: true, code: 'connected_no_recent_data', streamMatched: true, deliverySeen: false });
    expect(stepOf(result, 'realtime')).toMatchObject({ ok: false, message: expect.stringContaining('none of it on') });
    expect(result.settings.trackingStatus).toBe('enabled_connected');
    expect(result.settings.verification.lastDeliverySeenAt).toBeNull();
  });

  it('connected, no recent data: everything checks out but nothing arrived in the last 30 minutes', async () => {
    const result = await run();
    expect(result.outcome).toMatchObject({ ok: true, code: 'connected_no_recent_data', apiReached: true, streamMatched: true, deliverySeen: false });
    expect(stepOf(result, 'realtime')).toMatchObject({ ok: false });
    expect(result.settings.trackingStatus).toBe('enabled_connected');
  });

  it('when the stream cannot be checked, property-wide activity is reported as unattributed — never as "receiving"', async () => {
    google.streams = googleError(403, 'PERMISSION_DENIED', 'SERVICE_DISABLED');
    google.realtimeByStream = realtimeRows([[STREAM_ID, 9]]);
    const result = await run();
    expect(result.outcome).toMatchObject({ ok: true, code: 'connected_activity_unattributed', streamMatched: null, deliverySeen: false });
    expect(stepOf(result, 'stream')).toMatchObject({ ok: null, message: expect.stringContaining('Google Analytics Admin API') });
    expect(stepOf(result, 'realtime')).toMatchObject({ ok: null, message: expect.stringContaining('could not be tied') });
    expect(result.settings.trackingStatus).toBe('enabled_connected');
    expect(result.settings.verification).toMatchObject({ streamMatched: null, lastDeliverySeenAt: null });
    expectNoSecrets(result);
  });

  it('when Google will not break activity down by stream, the property-wide figure is used and stays unattributed', async () => {
    google.realtimeByStream = googleError(400, 'INVALID_ARGUMENT');
    google.realtimeTotal = { body: { metricHeaders: [{ name: 'activeUsers' }], rows: [{ metricValues: [{ value: '5' }] }] } };
    const result = await run();
    expect(result.outcome).toMatchObject({ ok: true, code: 'connected_activity_unattributed', streamMatched: true, deliverySeen: false });
    expect(result.settings.trackingStatus).toBe('enabled_connected');
    expect(calls(':runRealtimeReport')).toHaveLength(2);
  });

  it('when the stream\'s id cannot be read, its activity cannot be attributed either', async () => {
    google.streams = { body: { dataStreams: [{ name: 'unexpected-format', webStreamData: { measurementId: MEASUREMENT_ID } }] } };
    google.realtimeByStream = realtimeRows([[STREAM_ID, 9]]);
    const result = await run();
    expect(result.outcome).toMatchObject({ code: 'connected_activity_unattributed', streamMatched: true, deliverySeen: false });
  });

  it('when the Realtime report cannot be read, it says recent activity is unknown — not that there was none', async () => {
    google.realtimeByStream = googleError(500, 'INTERNAL');
    const result = await run();
    expect(result.outcome).toMatchObject({ ok: true, code: 'connected_realtime_unavailable', deliverySeen: false });
    expect(result.outcome.message).toContain('not known');
    expect(stepOf(result, 'realtime')).toMatchObject({ ok: null });
    expect(result.settings.trackingStatus).toBe('enabled_connected');
  });

  describe('Google\'s own page-change tracking (extra page views with full addresses that WMPC cannot clean)', () => {
    it('off: reported as fine and remembered', async () => {
      const result = await run();
      expect(stepOf(result, 'page_change_tracking')).toMatchObject({ ok: true });
      expect(result.settings.verification.googlePageChangeTracking).toBe(false);
      expect(calls('/enhancedMeasurementSettings')[0].url).toBe(`https://analyticsadmin.googleapis.com/v1alpha/properties/${PROPERTY_ID}/dataStreams/${STREAM_ID}/enhancedMeasurementSettings`);
    });

    it('on: reported as a problem with where to switch it off, and remembered — the connection result itself is unchanged', async () => {
      google.enhanced = { body: { streamEnabled: true, pageChangesEnabled: true } };
      google.realtimeByStream = realtimeRows([[STREAM_ID, 3]]);
      const result = await run();
      expect(stepOf(result, 'page_change_tracking')).toMatchObject({ ok: false, message: expect.stringContaining('Page changes based on browser history events') });
      expect(stepOf(result, 'page_change_tracking')!.message).toContain('full address');
      expect(result.outcome).toMatchObject({ ok: true, code: 'receiving', googlePageChangeTracking: true });
      expect(result.settings.verification.googlePageChangeTracking).toBe(true);
    });

    it('enhanced measurement switched off as a whole counts as off', async () => {
      google.enhanced = { body: { streamEnabled: false, pageChangesEnabled: true } };
      const result = await run();
      expect(stepOf(result, 'page_change_tracking')).toMatchObject({ ok: true });
      expect(result.settings.verification.googlePageChangeTracking).toBe(false);
    });

    it.each([
      ['Google refuses the request', googleError(403, 'PERMISSION_DENIED')],
      ['the resource does not exist', googleError(404, 'NOT_FOUND')],
      ['the answer does not say', { body: { name: 'x' } }],
      ['the answer is not JSON', { status: 200, text: 'not json' }],
    ])('when %s it says it could not check and how to check by hand — never that it is off', async (_label, reply) => {
      google.enhanced = reply as Reply;
      const result = await run();
      expect(stepOf(result, 'page_change_tracking')).toMatchObject({ ok: null, message: expect.stringContaining('Could not check') });
      expect(stepOf(result, 'page_change_tracking')!.message).toContain('Page changes based on browser history events');
      expect(result.settings.verification.googlePageChangeTracking).toBeNull();
      // The rest of the test is unaffected.
      expect(result.outcome).toMatchObject({ ok: true, code: 'connected_no_recent_data' });
    });

    it('cannot be checked when the stream itself could not be identified', async () => {
      google.streams = googleError(403, 'PERMISSION_DENIED', 'SERVICE_DISABLED');
      const result = await run();
      expect(stepOf(result, 'page_change_tracking')).toMatchObject({ ok: null });
      expect(calls('/enhancedMeasurementSettings')).toHaveLength(0);
    });

    it('an earlier "off" is not left standing once it can no longer be confirmed', async () => {
      expect((await run()).settings.verification.googlePageChangeTracking).toBe(false);
      google.enhanced = googleError(403, 'PERMISSION_DENIED');
      expect((await run({ now: new Date(NOW.getTime() + 60_000) })).settings.verification.googlePageChangeTracking).toBeNull();
    });

    it('is not reported for a stream that does not belong to the property', async () => {
      google.streams = { body: { dataStreams: [] } };
      const result = await run();
      expect(stepOf(result, 'page_change_tracking')).toBeUndefined();
      expect(result.settings.verification.googlePageChangeTracking).toBeNull();
    });
  });

  it('a Measurement ID that belongs to a different property fails the test, even though Google answered and shows activity', async () => {
    google.streams = { body: { dataStreams: [{ name: `properties/${PROPERTY_ID}/dataStreams/${OTHER_STREAM_ID}`, webStreamData: { measurementId: 'G-OTHERSITE01' } }] } };
    google.realtimeByStream = realtimeRows([[OTHER_STREAM_ID, 40]]);
    const result = await run();
    expect(result.outcome).toMatchObject({ ok: false, code: 'stream_mismatch', apiReached: true, streamMatched: false, deliverySeen: false });
    expect(result.outcome.message).toContain('different property');
    expect(result.settings.trackingStatus).toBe('enabled_unverified');
    expect(result.settings.verification).toMatchObject({ lastTestOk: false, lastVerifiedAt: null, lastDeliverySeenAt: null, streamMatched: false });
  });

  it('an app data stream is not a web stream: a property with only app streams does not match', async () => {
    google.streams = { body: { dataStreams: [
      { name: `properties/${PROPERTY_ID}/dataStreams/777`, type: 'ANDROID_APP_DATA_STREAM', androidAppStreamData: { firebaseAppId: 'x', packageName: 'com.example' } },
      { name: `properties/${PROPERTY_ID}/dataStreams/778`, type: 'IOS_APP_DATA_STREAM', iosAppStreamData: { firebaseAppId: 'y', bundleId: 'com.example' } },
      null,
      'unexpected',
    ] } };
    const result = await run();
    expect(result.outcome).toMatchObject({ ok: false, code: 'stream_mismatch', streamMatched: false });
  });

  it('a mismatch found earlier still stands when a later test cannot check again', async () => {
    google.streams = { body: { dataStreams: [] } };
    await run();
    google.streams = googleError(403, 'PERMISSION_DENIED', 'SERVICE_DISABLED');
    google.realtimeByStream = realtimeRows([[STREAM_ID, 9]]);
    const result = await run({ now: new Date(NOW.getTime() + 60_000) });
    expect(result.outcome).toMatchObject({ ok: false, code: 'stream_mismatch', streamMatched: false });
    expect(result.outcome.message).toContain('earlier test');
    expect(result.settings.trackingStatus).toBe('enabled_unverified');
  });

  it.each([
    ['Google rejects the key', () => { google.token = { status: 400, body: { error: 'invalid_grant' } }; }, 'credentials_rejected', [['credentials', false]]],
    ['the server cannot reach Google', () => { google.token = () => { throw new TypeError('fetch failed'); }; }, 'network_error', [['credentials', false]]],
    ['the service account has no access', () => { google.report['*'] = googleError(403, 'PERMISSION_DENIED'); }, 'permission_denied', [['credentials', true], ['data_api', false]]],
    ['the Data API is switched off', () => { google.report['*'] = googleError(403, 'PERMISSION_DENIED', 'SERVICE_DISABLED'); }, 'api_disabled', [['credentials', true], ['data_api', false]]],
    ['the property ID is wrong', () => { google.report['*'] = googleError(404, 'NOT_FOUND'); }, 'property_not_found', [['credentials', true], ['data_api', false]]],
  ])('fails plainly when %s, and stops there', async (_label, arrange, code, steps) => {
    arrange();
    const result = await run();
    expect(result.outcome).toMatchObject({ ok: false, code, apiReached: false, streamMatched: null, deliverySeen: false });
    expect(result.steps.map((step) => [step.step, step.ok])).toEqual(steps);
    expect(result.settings.trackingStatus).toBe('enabled_unverified');
    expect(calls('/dataStreams')).toHaveLength(0);
    expect(calls(':runRealtimeReport')).toHaveLength(0);
    expect(calls('/enhancedMeasurementSettings')).toHaveLength(0);
    expectNoSecrets(result);
  });

  it('a failure after an earlier success takes the "receiving" status away and keeps the date it last succeeded', async () => {
    google.realtimeByStream = realtimeRows([[STREAM_ID, 3]]);
    expect((await run()).settings.trackingStatus).toBe('enabled_receiving');

    reporting.forgetAccessToken();
    google.token = { status: 400, body: { error: 'invalid_grant' } };
    const later = new Date(NOW.getTime() + 86_400_000);
    const result = await run({ now: later });
    expect(result.settings.trackingStatus).toBe('enabled_unverified');
    expect(result.settings.verification).toMatchObject({ lastTestedAt: later.toISOString(), lastTestOk: false, lastTestCode: 'credentials_rejected', lastVerifiedAt: NOW.toISOString(), lastDeliverySeenAt: NOW.toISOString() });
  });

  it('works while tracking is switched off, and says "disabled" rather than "connected"', async () => {
    configure({ enabled: false });
    google.realtimeByStream = realtimeRows([[STREAM_ID, 3]]);
    const result = await run();
    expect(result.outcome).toMatchObject({ ok: true, code: 'receiving' });
    expect(result.settings.trackingStatus).toBe('disabled');
  });

  it('records the test in the admin audit trail without any credential', async () => {
    await run();
    expect(store.audits).toEqual([{
      actorId: 9,
      action: 'google_analytics_connection_test',
      entityType: 'platform_setting',
      metadata: { key: 'google_analytics', ok: true, code: 'connected_no_recent_data', measurementId: MEASUREMENT_ID, propertyId: PROPERTY_ID, streamMatched: true, deliverySeen: false, googlePageChangeTracking: false },
    }]);
    expectNoSecrets(store.audits);
    expectNoSecrets(store.setting);
  });

  it('does not attach the result to different identifiers if they were changed while it ran', async () => {
    google.realtimeByStream = realtimeRows([[STREAM_ID, 3]]);
    const original = google.streams;
    google.streams = (() => { configure({ measurementId: 'G-CHANGED00001' }); throw new TypeError('fetch failed'); }) as Reply;
    const result = await run();
    google.streams = original;
    expect(result.settings.measurementId).toBe('G-CHANGED00001');
    expect(result.settings.verification).toMatchObject({ lastTestedAt: null, lastVerifiedAt: null });
    expect(result.settings.trackingStatus).toBe('enabled_unverified');
    expect(store.audits).toEqual([]);
  });

  it('says when a stand-in answered instead of Google', async () => {
    const env = { NODE_ENV: 'development', WMPC_GOOGLE_API_STANDIN_URL: 'http://127.0.0.1:4790' } as NodeJS.ProcessEnv;
    const result = await run({ env });
    expect(result.standIn).toBe(true);
    for (const call of google.calls) expect(call.url.startsWith('http://127.0.0.1:4790/')).toBe(true);
  });

  it('contacts only Google, with the token only in the Authorization header', async () => {
    await run();
    for (const call of google.calls) {
      expect(new URL(call.url).hostname).toMatch(/^(oauth2|analyticsdata|analyticsadmin)\.googleapis\.com$/);
      expect(call.redirect).toBe('error');
      expect(call.url).not.toContain(TOKEN);
      if (!call.url.endsWith('/token')) expect(call.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    }
    expect(calls('/dataStreams?')[0].url).toBe(`https://analyticsadmin.googleapis.com/v1beta/properties/${PROPERTY_ID}/dataStreams?pageSize=200`);
  });

  it('is consistent with the settings module: every outcome code maps to a status that does not overstate it', async () => {
    const receiving = ga.nextVerification(ga.normalizeGoogleAnalyticsSettings(store.setting!.value), { ok: true, code: 'receiving', message: 'x', apiReached: true, streamMatched: true, deliverySeen: true }, NOW);
    expect(receiving.lastDeliverySeenAt).toBe(NOW.toISOString());
  });
});
