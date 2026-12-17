import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  API_INTEGRATIONS,
  EDITABLE_PLATFORM_SETTINGS,
  allVaultKeys,
  findIntegration,
  summariseIntegration,
  vaultKeysFor,
} from '../src/services/superAdmin/superAdminConfiguration.registry.js';
import {
  assertSecretKey,
  maskPair,
  pickConfigFields,
  pickCredentialFields,
} from '../src/services/superAdmin/superAdminConfiguration.service.js';
import { TWILIO_SECRET_KEYS } from '../src/services/nigeria-providers/twilio.config.js';
import { VONAGE_SECRET_KEYS } from '../src/services/nigeria-providers/vonage.config.js';
import { VTPASS_SECRET_KEYS } from '../src/services/nigeria-providers/vtpass.config.js';
import { AIRALO_SECRET_KEYS } from '../src/services/nigeria-providers/airalo.config.js';
import { TRUPHONE_SECRET_KEYS } from '../src/services/nigeria-providers/truphone.config.js';
import { HEROSMS_SECRET_KEYS } from '../src/services/nigeria-providers/herosms.config.js';
import { WHATSAPP_SECRET_KEYS } from '../src/services/whatsapp/whatsApp.constants.js';
import { TELEGRAM_SECRET_KEYS } from '../src/services/telegram/telegram.constants.js';
import { FX_PROVIDER_SECRET_KEY } from '../src/services/fxRateSync.service.js';
import { maskedTail, secretsMasterKey } from '../src/services/secretsKeyManagement.service.js';
import { defaultPlatformSettings } from '../src/services/platformSetting.service.js';

// ---------------------------------------------------------------------------
// Super Admin configuration — purity tests.
//
// The screen is only as trustworthy as its registry: if a descriptor names a
// secret_entries key the provider module does not read, the UI will happily
// report "stored" for a credential nothing uses. These tests pin the registry to
// the provider modules' own key maps (the same objects the consumers import), pin
// the settings list to the defaults the platform actually seeds, and cover the
// status precedence that decides what an operator sees.
// ---------------------------------------------------------------------------

describe('configuration registry', () => {
  it('declares the vault key every provider module actually reads', () => {
    const declared = new Set(allVaultKeys());
    const moduleKeys = [
      ...Object.values(TWILIO_SECRET_KEYS),
      ...Object.values(VONAGE_SECRET_KEYS),
      ...Object.values(VTPASS_SECRET_KEYS),
      ...Object.values(AIRALO_SECRET_KEYS),
      ...Object.values(TRUPHONE_SECRET_KEYS),
      ...Object.values(HEROSMS_SECRET_KEYS),
      ...Object.values(WHATSAPP_SECRET_KEYS),
      ...Object.values(TELEGRAM_SECRET_KEYS),
      FX_PROVIDER_SECRET_KEY,
    ];
    // Every key the modules read is managed here…
    for (const key of moduleKeys) expect(declared.has(key), `${key} is read by a provider but absent from the registry`).toBe(true);
    // …and every vault key declared here belongs to a module, so nothing is invented.
    for (const key of declared) expect(moduleKeys, `${key} is declared but no module reads it`).toContain(key);
  });

  it('gives every integration a stable id, a label and a purpose', () => {
    const ids = API_INTEGRATIONS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const integration of API_INTEGRATIONS) {
      expect(integration.id).toMatch(/^[a-z0-9_.]+$/);
      expect(integration.label.length).toBeGreaterThan(2);
      expect(integration.purpose.length).toBeGreaterThan(10);
    }
  });

  it('marks credentials with a vault source only when they carry a key', () => {
    for (const integration of API_INTEGRATIONS) {
      for (const credential of integration.credentials) {
        if (credential.source === 'vault') {
          expect(credential.secretKey, `${integration.id}.${credential.name} needs a secretKey`).toBeTruthy();
        } else {
          expect(credential.secretKey).toBeUndefined();
        }
      }
    }
  });

  it('finds integrations by id and returns undefined for unknown ones', () => {
    expect(findIntegration('twilio')?.label).toBe('Twilio');
    expect(findIntegration('not-a-real-integration')).toBeUndefined();
  });

  it('only offers platform settings that the platform actually seeds', () => {
    const seeded = new Set(defaultPlatformSettings().map((s) => s.key));
    for (const descriptor of EDITABLE_PLATFORM_SETTINGS) {
      // A setting the hub can write but nothing seeds starts life as `null` in the
      // UI, which reads as "missing" rather than "untouched".
      expect(seeded.has(descriptor.key), `${descriptor.key} is editable but not seeded by defaultPlatformSettings`).toBe(true);
    }
  });
});

describe('summariseIntegration', () => {
  const twilio = findIntegration('twilio')!;

  const secretRow = (over: Partial<{ isActive: boolean; readable: boolean; masked: string | null; rotationDue: boolean; lastRotated: Date | null; updatedAt: Date }> = {}) => ({
    isActive: true,
    readable: true,
    masked: '••••abcd',
    rotationDue: false,
    lastRotated: new Date('2026-10-01T00:00:00Z'),
    updatedAt: new Date('2026-10-01T00:00:00Z'),
    ...over,
  });

  const bothSecrets = () =>
    new Map([
      [TWILIO_SECRET_KEYS.accountSid, secretRow()],
      [TWILIO_SECRET_KEYS.authToken, secretRow()],
    ]);

  it('reports ready when both credentials are present and readable', () => {
    const status = summariseIntegration(twilio, {
      publicConfig: { enabled: true, configured: true, hasAccountSid: true, hasAuthToken: true },
      secrets: bothSecrets(),
      env: {},
    });
    expect(status.state).toBe('ready');
    expect(status.credentials.every((c) => c.present && c.readable)).toBe(true);
    expect(status.notes.join(' ')).not.toContain('does not decrypt');
  });

  it('prefers stored_unusable over every other state, because it is the actionable one', () => {
    const secrets = bothSecrets();
    secrets.set(TWILIO_SECRET_KEYS.authToken, secretRow({ readable: false, masked: null }));
    const status = summariseIntegration(twilio, {
      // Even with the module claiming it is configured and enabled, a row that
      // cannot be decrypted means the route is dead.
      publicConfig: { enabled: true, configured: true, hasAccountSid: true, hasAuthToken: true },
      secrets,
      env: {},
    });
    expect(status.state).toBe('stored_unusable');
    expect(status.notes.join(' ')).toContain('does not decrypt');
  });

  it('reports incomplete when a required credential is absent', () => {
    const secrets = new Map([[TWILIO_SECRET_KEYS.accountSid, secretRow()]]);
    const status = summariseIntegration(twilio, {
      publicConfig: { enabled: false, configured: false, hasAccountSid: true, hasAuthToken: false },
      secrets,
      env: {},
    });
    expect(status.state).toBe('incomplete');
  });

  it('distinguishes "configured but switched off" from "not configured"', () => {
    const status = summariseIntegration(twilio, {
      publicConfig: { enabled: false, configured: true, hasAccountSid: true, hasAuthToken: true },
      secrets: bothSecrets(),
      env: {},
    });
    expect(status.state).toBe('disabled');
  });

  it('never puts a value in the status — only a masked tail', () => {
    const status = summariseIntegration(twilio, {
      publicConfig: { enabled: true, configured: true, hasAccountSid: true, hasAuthToken: true },
      secrets: bothSecrets(),
      env: {},
    });
    const serialised = JSON.stringify(status);
    expect(serialised).not.toContain('fake-paystack-value');
    expect(status.credentials[0].masked).toBe('••••abcd');
    for (const credential of status.credentials) {
      expect(Object.keys(credential)).toContain('masked');
      expect(credential).not.toHaveProperty('value');
      expect(credential).not.toHaveProperty('secret');
    }
  });

  it('labels env-supplied integrations as environment_only rather than incomplete', () => {
    const paystack = findIntegration('paystack')!;
    const status = summariseIntegration(paystack, { publicConfig: null, secrets: new Map(), env: {} });
    expect(status.state).toBe('environment_only');
  });

  it('reports an env-supplied secret only as a masked tail', () => {
    const paystack = findIntegration('paystack')!;
    const status = summariseIntegration(paystack, {
      publicConfig: null,
      secrets: new Map(),
      // Deliberately not shaped like a real provider key: a literal
      // `sk_live_…` string in the tree is exactly what the gitleaks job exists
      // to flag, and a test fixture is not worth teaching the scanner to ignore.
      env: { PAYSTACK_SECRET_KEY: 'fake-paystack-value-9876' },
    });
    expect(status.credentials[0].present).toBe(true);
    expect(status.credentials[0].masked).toBe('••••9876');
    expect(JSON.stringify(status)).not.toContain('super_secret');
  });
});

describe('write-side filtering', () => {
  const twilio = findIntegration('twilio')!;

  it('accepts only declared config fields', () => {
    expect(pickConfigFields(twilio, { senderNumber: ' +2348000000000 ' })).toEqual({ senderNumber: '+2348000000000' });
    expect(() => pickConfigFields(twilio, { arbitrary: 'x' })).toThrowError(/not a setting/);
  });

  it('drops blank values so a partial save cannot erase the rest of the config', () => {
    // The provider savers treat `undefined` as "keep the previous value" and an
    // empty string as a real value in some fields — sending nothing is the only
    // unambiguous way to say "leave it".
    expect(pickConfigFields(twilio, { senderNumber: '', webhookUrl: null })).toEqual({});
  });

  it('rejects a non-boolean-ish or out-of-range number before the module does', () => {
    expect(pickConfigFields(twilio, { timeoutMs: '5000' })).toEqual({ timeoutMs: 5000 });
    expect(() => pickConfigFields(twilio, { timeoutMs: 'soon' })).toThrowError(/must be a number/);
    expect(() => pickConfigFields(twilio, { timeoutMs: 999 })).toThrowError(/at least 1000/);
    expect(() => pickConfigFields(twilio, { timeoutMs: 60001 })).toThrowError(/at most 60000/);
  });

  it('rejects a URL that is not a URL', () => {
    expect(() => pickConfigFields(twilio, { webhookUrl: 'not-a-url' })).toThrowError(/valid URL/);
    expect(() => pickConfigFields(twilio, { webhookUrl: 'javascript:alert(1)' })).toThrowError(/http\(s\) URL/);
  });

  it('rejects a select value outside its options', () => {
    const airalo = findIntegration('airalo')!;
    expect(pickConfigFields(airalo, { environment: 'production' })).toEqual({ environment: 'production' });
    expect(() => pickConfigFields(airalo, { environment: 'staging' })).toThrowError(/must be one of/);
  });

  it('accepts only declared credentials and trims them', () => {
    expect(pickCredentialFields(twilio, { authToken: '  abc123  ', accountSid: '' })).toEqual({ authToken: 'abc123' });
    expect(() => pickCredentialFields(twilio, { apiKey: 'x' })).toThrowError(/no credential named apiKey/);
  });
});

describe('secret key shape', () => {
  it('accepts the dotted keys the consumers use', () => {
    for (const key of ['nigerian.provider.twilio.auth_token', 'whatsapp.access_token', 'smm.provider.SMMPANEL.api_key']) {
      expect(() => assertSecretKey(key)).not.toThrow();
    }
  });

  it('rejects keys that would store fine and never be read', () => {
    expect(() => assertSecretKey('')).toThrowError(/dotted lowercase/);
    expect(() => assertSecretKey('nodots')).toThrowError(/dotted lowercase/);
    expect(() => assertSecretKey('Has Spaces.key')).toThrowError(/dotted lowercase/);
    expect(() => assertSecretKey('a'.repeat(200) + '.key')).toThrowError(/dotted lowercase/);
  });

  it('allows uppercase segments, because SMM keys embed the provider code', () => {
    // smmSecretKey('SMMPANEL') => smm.provider.SMMPANEL.api_key. Rejecting
    // uppercase here would make every SMM panel key unstorable.
    expect(() => assertSecretKey('smm.provider.SMMPANEL.api_key')).not.toThrow();
  });
});

describe('maskPair', () => {
  it('drops the plaintext pair and keeps the facts the UI needs', () => {
    const masked = maskPair({
      enabled: true,
      environment: 'live',
      clientId: 'client-abc',
      clientSecret: 'shhh-secret',
      timeoutMs: 10000,
      configured: false,
    });
    expect(masked).not.toHaveProperty('clientId');
    expect(masked).not.toHaveProperty('clientSecret');
    expect(JSON.stringify(masked)).not.toContain('shhh-secret');
    expect(masked).toMatchObject({ hasClientId: true, hasClientSecret: true, configured: true, environment: 'live' });
  });

  it('keeps configured=false when the pair is genuinely absent', () => {
    expect(maskPair({ clientId: '', clientSecret: '', configured: false })).toMatchObject({
      hasClientId: false,
      hasClientSecret: false,
      configured: false,
    });
  });

  it('returns null for a non-object loader result', () => {
    expect(maskPair(null)).toBeNull();
    expect(maskPair('nope')).toBeNull();
  });
});

describe('master key', () => {
  it('prefers SECRETS_MASTER_KEY and falls back to JWT_ACCESS_SECRET', () => {
    expect(secretsMasterKey({ SECRETS_MASTER_KEY: 'vault', JWT_ACCESS_SECRET: 'jwt' } as NodeJS.ProcessEnv)).toBe('vault');
    expect(secretsMasterKey({ JWT_ACCESS_SECRET: 'jwt' } as NodeJS.ProcessEnv)).toBe('jwt');
  });

  it('fails closed instead of encrypting with a guessable constant', () => {
    // The regression this guards: the old write path used
    // 'default-dev-key-CHANGE-IN-PROD' when unset, so a deployment could encrypt
    // real credentials with a value published in the repository.
    expect(() => secretsMasterKey({} as NodeJS.ProcessEnv)).toThrowError(/SECRETS_MASTER_KEY/);
  });

  it('masks to the last four characters and never repeats the value', () => {
    expect(maskedTail('abcdef1234')).toBe('••••1234');
    expect(maskedTail('  ')).toBe('••••');
  });
});


// ---------------------------------------------------------------------------
// Coverage: "all APIs" has to mean all of them.
//
// The registry is only a complete answer if it tracks what the code actually
// reads. These tests derive the set of credential-bearing variables from the
// validated config schema and from `process.env` reads across `src/`, so adding
// a provider without registering it fails here rather than shipping an
// integration the Super Admin screen cannot see.
// ---------------------------------------------------------------------------

function envSchemaKeys(): string[] {
  const source = readFileSync(new URL('../src/config/env.ts', import.meta.url), 'utf8');
  return [...source.matchAll(/^ {2}([A-Z0-9_]+):/gm)].map((match) => match[1]);
}

function processEnvKeys(): string[] {
  const root = fileURLToPath(new URL('../src/', import.meta.url));
  const found = new Set<string>();
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.ts')) {
        const source = readFileSync(full, 'utf8');
        for (const match of source.matchAll(/process\.env\.([A-Z0-9_]+)/g)) found.add(match[1]);
      }
    }
  };
  walk(root);
  return [...found];
}

describe('configuration registry coverage', () => {
  const CREDENTIAL = /(SECRET|_KEY$|_TOKEN$|_PASS$|CLIENT_ID|XPUB|WEBHOOK_ID|_HASH$|_USER$)/;
  const INTERNAL = new Set([
    // Platform-internal plumbing, not a third-party API credential.
    'OBSERVABILITY_METRICS_TOKEN',
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'SECRETS_MASTER_KEY',
    'SECRET_MASTER_KEY',
    'ENCRYPTION_KEY',
    // Gift-card quote tokens are signed with a platform HMAC key, the same
    // category as the JWT secrets — not a third-party API credential.
    'GIFT_CARD_QUOTE_SECRET',
    // Platform license-key material (AES-GCM seal + license-id lookup),
    // generated by the operator — same category as ENCRYPTION_KEY above.
    'LICENSE_LOOKUP_KEY',
  ]);
  const registered = new Set(
    API_INTEGRATIONS.flatMap((integration) => integration.credentials.map((c) => c.envVar)).filter((v): v is string => Boolean(v))
  );

  it('covers every credential-bearing variable in the validated config schema', () => {
    const expected = envSchemaKeys().filter((key) => CREDENTIAL.test(key) && !INTERNAL.has(key));
    expect(expected.filter((key) => !registered.has(key))).toEqual([]);
  });

  it('covers every credential-bearing process.env read outside the schema', () => {
    const expected = processEnvKeys().filter((key) => CREDENTIAL.test(key) && !INTERNAL.has(key) && !key.startsWith('TEST_'));
    expect(expected.filter((key) => !registered.has(key))).toEqual([]);
  });

  it('declares only variables the code actually reads', () => {
    const known = new Set([...envSchemaKeys(), ...processEnvKeys()]);
    const declared = [...registered];
    expect(declared.filter((key) => !known.has(key))).toEqual([]);
  });

  it('registers the service endpoints an operator needs to locate, not only the keys', () => {
    const endpoints = ['MEILISEARCH_URL', 'SMS_API_URL', 'SMTP_HOST', 'AI_STT_API_URL', 'STREAM_INGEST_BASE_URL', 'WMPC_AI_BASE_URL', 'S3_ENDPOINT'];
    for (const endpoint of endpoints) expect(registered.has(endpoint), `${endpoint} missing from the registry`).toBe(true);
  });
});
