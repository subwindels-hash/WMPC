import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Request } from 'express';
import { afterAll, expect, it, vi } from 'vitest';
import { InstallationClient, type InstallationConfig } from '../../sdk/typescript/src/installation';
import { verifyInstallationProof } from '../src/middleware/installationProof.middleware.js';
import { redemption } from '../src/services/licenseActivation.service.js';
import { checkBody, releaseBody } from '../src/routes/licensing.routes.js';
import { updateCheck } from '../src/services/productVersion.service.js';
import { grantInput, consumeInput } from '../src/services/licenseDownload.service.js';

vi.mock('../src/queue/queueConnection.js', () => ({
  getRedisConnection: () => ({ set: async () => 'OK' }),
}));
const consumer = process.env.WMPC_SDK_CONSUMER;
const fixture = JSON.parse(readFileSync(new URL('../../sdk/licensing/v1.json', import.meta.url), 'utf8'));
const { config, pairing, binding, manifest } = fixture;
const { activationId, licenseId } = binding;
const { productId } = config;
const installedVersion = '1.9.0';
const attempt = crypto.randomUUID();
const release = generateKeyPairSync('ed25519');
const pin = release.publicKey.export({ format: 'jwk' }).x!;
const hash = createHash('sha256').update(fixture.package).digest('hex');
const data = {
  productId,
  licenseId,
  status: 'ACTIVE',
  activation: { bindingValid: true },
  use: { allowed: true },
  support: { allowed: false },
  updates: { allowed: true },
};
const reply = (data: unknown, status = 200) => [status, JSON.stringify({ success: true, data })];
function update(patch = {}) {
  const text = JSON.stringify({
    ...manifest,
    sha256: hash,
    size: fixture.package.length,
    ...patch,
  });
  return {
    available: true,
    eligible: true,
    compatible: true,
    updates: { allowed: true },
    latest: { ...manifest, ...patch, withdrawn: false },
    manifest: text,
    signature: sign(null, Buffer.from(text), release.privateKey).toString('base64'),
  };
}
const grant = {
  grant: 'b'.repeat(64),
  size: fixture.package.length,
  sha256: hash,
  version: manifest.version,
};
const updateArgs = [binding, installedVersion, pin];
const activation = reply({ activationId, decision: data }, 201);
const replacement = {
  activationId: crypto.randomUUID(),
  environment: config.environment,
};
const linkedAttempt = crypto.randomUUID();
const cases: {
  name: string;
  method: Exclude<keyof InstallationClient, 'descriptor'>;
  args: unknown[];
  replies: unknown[];
  expected: unknown;
}[] = [
  {
    name: 'wrong tenant',
    method: 'activate',
    args: [{ ...pairing, tenantId: 8 }, attempt],
    replies: [],
    expected: 'error',
  },
  {
    name: 'wrong device',
    method: 'activate',
    args: [{ ...pairing, installationId: crypto.randomUUID() }, attempt],
    replies: [],
    expected: 'error',
  },
  {
    name: 'wrong host',
    method: 'activate',
    args: [{ ...pairing, canonicalTarget: 'other.example.invalid' }, attempt],
    replies: [],
    expected: 'error',
  },
  ...['activate', 'retry'].map((name) => ({
    name,
    method: 'activate' as const,
    args: [pairing, attempt],
    replies: [activation],
    expected: binding,
  })),
  ...[
    null,
    { ...replacement, environment: 'PRODUCTION' },
    { ...replacement, activationId: 'invalid' },
    { ...replacement, extra: true },
  ].map((link, i) => ({
    name: `invalid replacement ${i}`,
    method: 'activate' as const,
    args: [{ ...pairing, replacement: link }, crypto.randomUUID()],
    replies: [],
    expected: 'error',
  })),
  {
    name: 'linked replacement',
    method: 'activate',
    args: [{ ...pairing, replacement }, linkedAttempt],
    replies: [activation],
    expected: binding,
  },
  {
    name: 'older server rejects extension without downgrade',
    method: 'activate',
    args: [{ ...pairing, replacement }, crypto.randomUUID()],
    replies: [[400, 'unsupported field']],
    expected: 'error',
  },
  ...fixture.checks.map(([status, patch, expected]: [number, object, unknown], i: number) => ({
    name: `check ${i}`,
    method: 'check',
    args: [binding, installedVersion],
    replies: [reply({ ...data, ...patch }, status)],
    expected,
  })),
  {
    name: 'timeout',
    method: 'check',
    args: [binding, installedVersion],
    replies: [null],
    expected: { use: 'unavailable' },
  },
  {
    name: 'unsuccessful envelope',
    method: 'check',
    args: [binding, installedVersion],
    replies: [[200, JSON.stringify({ success: false, data })]],
    expected: { use: 'unavailable' },
  },
  {
    name: 'malformed',
    method: 'check',
    args: [binding, installedVersion],
    replies: [[200, '{']],
    expected: { use: 'unavailable' },
  },
  {
    name: 'wrong manifest pin',
    method: 'downloadUpdate',
    args: [binding, installedVersion, generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' }).x],
    replies: [reply(update())],
    expected: 'error',
  },
  {
    name: 'no update',
    method: 'downloadUpdate',
    args: updateArgs,
    replies: [reply({ ...update(), available: false })],
    expected: null,
  },
  ...Object.entries({
    'cross tenant': [reply(update({ tenantId: 8 }))],
    'cross product': [reply(update({ productId: 43 }))],
    'minimum unmet': [reply(update({ minimumVersion: '1.9.1' }))],
    'wrong channel': [reply(update({ channel: 'beta' }))],
    'unsupported key': [reply(update({ keyId: 'other' }))],
    tampered: [reply({ ...update(), manifest: update().manifest + ' ' })],
    rollback: [reply(update({ version: '1.8.0' }))],
    'over limit': [reply(update({ size: 16777217 }))],
    'mismatched grant': [reply(update()), reply({ ...grant, sha256: '0'.repeat(64) })],
    'corrupt package': [reply(update()), reply(grant), [200, fixture.package.toUpperCase()]],
    'long package': [reply(update()), reply(grant), [200, fixture.package + 'extra']],
    'short package': [reply(update()), reply(grant), [200, 'short']],
    consumed: [reply(update()), reply(grant), [409, 'private detail']],
  }).map(([name, replies]) => ({
    name,
    method: 'downloadUpdate' as const,
    args: updateArgs,
    replies,
    expected: 'error',
  })),
  {
    name: 'verified update',
    method: 'downloadUpdate',
    args: updateArgs,
    replies: [reply(update()), reply(grant), [200, fixture.package]],
    expected: { version: manifest.version, bytes: fixture.package },
  },
  {
    name: 'release',
    method: 'release',
    args: [binding, 'Moving to a new host', crypto.randomUUID()],
    replies: [reply({ closedAt: '2026-12-13T10:00:00Z' })],
    expected: null,
  },
  {
    name: 'transport redaction',
    method: 'release',
    args: [binding, 'Moving to a new host', crypto.randomUUID()],
    replies: [null],
    expected: 'error',
  },
];

type Transcript = [string, Record<string, string>, string][];
vi.stubEnv('LICENSE_PUBLIC_ORIGIN', config.origin);
afterAll(() => vi.unstubAllEnvs());
async function verify(transcript: Transcript, publicKey: string) {
  const schemas = new Map(
    Object.entries({
      '/activations': redemption,
      '/installations/check': checkBody,
      '/updates/check': updateCheck,
      '/downloads': grantInput,
      '/downloads/consume': consumeInput,
      [`/activations/${activationId}/deactivate`]: releaseBody,
    }),
  );
  // Pin the ordinary v1 bodies independently of today's validators (b56fe322).
  const legacy = {
    pairingId: pairing.pairingId,
    installationId: config.installationId,
    productId,
    challenge: pairing.challenge,
  };
  const ordinary = new Map<string, object>([
    ['/activations', legacy],
    ['/installations/check', { activationId, productId, installedVersion }],
    ['/updates/check', { activationId, productId, installedVersion, channel: 'stable' }],
    ['/downloads', { activationId, licenseId, versionId: manifest.versionId }],
    ['/downloads/consume', { activationId, grant: grant.grant }],
    [`/activations/${activationId}/deactivate`, { reason: 'Moving to a new host' }],
  ]);
  const expectedPaths = {
    activate: ['/activations'],
    check: ['/installations/check'],
    release: [`/activations/${activationId}/deactivate`],
    downloadUpdate: ['/updates/check', '/downloads', '/downloads/consume'],
  };
  const paths = cases.flatMap((c) => expectedPaths[c.method].slice(0, c.replies.length));
  expect(transcript).toHaveLength(paths.length);
  const proofs = new Set();
  const tokens = new Set();
  for (const [i, [url, headers, text]] of transcript.entries()) {
    const path = new URL(url).pathname;
    const suffix = paths[i];
    expect(url).toBe(config.origin + '/api/v1/licensing' + suffix);
    const parsed = JSON.parse(text);
    expect(schemas.get(suffix)?.parse(parsed)).toEqual(parsed);
    const linked = suffix === '/activations' && headers['Idempotency-Key'] !== attempt;
    expect(parsed).toEqual(linked ? { ...legacy, replacement } : ordinary.get(suffix));
    expect(Object.keys(headers).map((h) => h.toLowerCase())).not.toContain('authorization');
    expect(headers['Idempotency-Key']).toMatch(/^[a-f0-9-]{36}$/);
    tokens.add(headers['Idempotency-Key']);
    proofs.add(headers['Signature-Input'].match(/nonce="([^"]+)"/)?.[1]);
    const req = {
      tenantId: config.tenantId,
      method: 'POST',
      originalUrl: path,
      rawBody: Buffer.from(text),
      get: (name: string) => Object.entries(headers).find(([h]) => h.toLowerCase() === name)?.[1],
    } as unknown as Request;
    await verifyInstallationProof(
      req,
      suffix === '/activations' ? pairing.pairingId : activationId,
      publicKey,
    );
  }
  expect(tokens.size).toBe(transcript.length - 1); // only the identical activation retry reuses a UUID
  expect(proofs.size).toBe(transcript.length);
  expect(transcript.slice(0, 2).map((r) => r[1]['Idempotency-Key'])).toEqual([attempt, attempt]);
}

it('runs the TypeScript v1 suite through the actual proof verifier and input schemas', async () => {
  const keys = (await crypto.subtle.generateKey('Ed25519', false, ['sign', 'verify'])) as CryptoKeyPair;
  const publicKey = (await crypto.subtle.exportKey('jwk', keys.publicKey)).x!;
  const transcript: Transcript = [];
  let pending: unknown[] = [];
  const transport: typeof fetch = async (url, opts) => {
    expect(opts?.redirect).toBe('error');
    expect(opts?.signal).toBeInstanceOf(AbortSignal);
    transcript.push([String(url), opts!.headers as Record<string, string>, String(opts!.body)]);
    const r = pending.shift() as [number, string] | null;
    if (!r) throw new Error('synthetic private transport detail');
    return new Response(r[1], { status: r[0] });
  };
  // In distribution tests, resolve the installed package through its public exports.
  const Client: typeof InstallationClient = consumer
    ? (await import(/* @vite-ignore */ `${consumer}/consumer.mjs`)).InstallationClient
    : InstallationClient;
  const client = new Client(
    { ...config, publicKey } as InstallationConfig,
    (bytes) => crypto.subtle.sign('Ed25519', keys.privateKey, bytes),
    transport,
  );
  expect(client.descriptor().publicKey).toBe(publicKey);
  for (const c of cases) {
    pending = [...c.replies];
    let result;
    try {
      result = (await Reflect.apply(client[c.method], client, c.args)) ?? null;
      if (result?.bytes) result.bytes = new TextDecoder().decode(result.bytes);
    } catch (error) {
      expect((error as Error).message).toEqual('Licensing operation unavailable');
      result = 'error';
    }
    expect(result, c.name).toEqual(c.expected);
    expect(pending, c.name).toEqual([]);
  }
  await verify(transcript, publicKey);
});

const runners: Record<string, string[]> = {
  php: ['php', consumer ? `${consumer}/php/tests/installation.php` : '../sdk/php/tests/installation.php'],
  python: [
    'python3',
    '-B',
    consumer ? `${consumer}/licensing/python_runner.py` : '../sdk/licensing/python_runner.py',
  ],
  java: [
    'java',
    '-cp',
    process.env.WMPC_JAVA_CLASSPATH || '../sdk/java/target/classes:../sdk/java/target/dependency/*',
    'JavaRunner',
  ],
  dotnet: [
    'dotnet',
    consumer ? `${consumer}/runner/Runner.dll` : '../sdk/licensing/dotnet/bin/Release/net8.0/Runner.dll',
  ],
};
const enabled = process.env.WMPC_SDK_LANGUAGES?.split(',') ?? (process.env.WMPC_PHP_SDK ? ['php'] : []);
for (const [language, [program, ...args]] of Object.entries(runners)) {
  it.skipIf(!enabled.includes(language))(
    `verifies shared v1 cases and ${language} installation signatures`,
    async () => {
      const out = execFileSync(program, args, {
        input: JSON.stringify({ config, cases }),
        encoding: 'utf8',
        timeout: 60000,
      });
      const { publicKey, transcript } = JSON.parse(out);
      await verify(transcript, publicKey);
    },
    70000,
  );
}
