import { generateKeyPairSync, sign, verify, type KeyObject } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { InstallationClient } from '../../sdk/typescript/src/installation.js';
import { termsSchema } from '../src/services/licensing.service.js';
import { signOfflineLease } from '../src/services/productVersion.service.js';

const tenantId = 41;
const productId = 92;
const installationId = 'e1d4d327-5f43-4a0d-b032-9485f869c3aa';
const activationId = 'd55b47d6-3636-465a-a4a7-3acfa49f8dc6';
const licenseId = '7ce5c00b-fdbf-4b5c-b384-df566bb0f091';

function clientFor(lease: unknown) {
  const pair = generateKeyPairSync('ed25519');
  const publicKey = pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64url');
  let cached = lease;
  const client = new InstallationClient({
    origin: 'https://licenses.example', tenantId, productId, installationId, publicKey, host: 'shop.example', environment: 'PRODUCTION',
    offlineLease: { publicKey, load: async () => cached, save: async (value) => { cached = value; } },
  }, async () => new Uint8Array(64).buffer, async () => { throw new Error('network unavailable'); });
  return { client, pair, publicKey };
}
function signedLease(privateKey: KeyObject, issuedAt: Date, expiresAt: Date) {
  const payload = {
    version: 1, tenantId, productId, licenseId, activationId,
    issuedAt: issuedAt.toISOString(), expiresAt: expiresAt.toISOString(),
    decision: { use: 'allow', support: true, updates: false },
  };
  const manifest = JSON.stringify(payload);
  return { manifest, signature: sign(null, Buffer.from(manifest), privateKey).toString('base64'), expiresAt: payload.expiresAt };
}

describe('signed offline license lease', () => {
  it('defaults legacy plans to online-only and caps explicit grace at 24 hours', () => {
    const base = {
      offer: 'BASE', type: 'SINGLE_SITE', name: 'Standard',
      price: { amount: '10.00', currency: 'USD' },
      activation: { environments: ['PRODUCTION'], limit: 1, unlimited: false },
      use: { mode: 'PERPETUAL' }, support: { mode: 'PERPETUAL' }, updates: { mode: 'PERPETUAL' },
      terms: 'Terms', refundPolicy: 'Refunds subject to review',
    };
    expect(termsSchema.parse(base).offlineGraceHours).toBe(0);
    expect(termsSchema.parse({ ...base, offlineGraceHours: 24 }).offlineGraceHours).toBe(24);
    expect(() => termsSchema.parse({ ...base, offlineGraceHours: 25 })).toThrow();
  });

  it('signs leases using the existing pinned Ed25519 manifest key', () => {
    const pair = generateKeyPairSync('ed25519');
    const original = process.env.LICENSE_MANIFEST_KEY_V1;
    process.env.LICENSE_MANIFEST_KEY_V1 = pair.privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');
    try {
      const result = signOfflineLease({ version: 1, licenseId });
      expect(verify(null, Buffer.from(result.manifest), pair.publicKey, Buffer.from(result.signature, 'base64'))).toBe(true);
    } finally {
      if (original === undefined) delete process.env.LICENSE_MANIFEST_KEY_V1;
      else process.env.LICENSE_MANIFEST_KEY_V1 = original;
    }
  });

  it('accepts a matching, signed, unexpired lease only during network failure', async () => {
    const { pair, client } = clientFor(null);
    const now = new Date();
    const lease = signedLease(pair.privateKey, new Date(+now - 1000), new Date(+now + 60_000));
    // The store is integrator-owned; install the already-issued lease before checking.
    const clientWithLease = new InstallationClient({
      origin: 'https://licenses.example', tenantId, productId, installationId,
      publicKey: pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64url'),
      host: 'shop.example', environment: 'PRODUCTION',
      offlineLease: { publicKey: pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64url'), load: async () => lease, save: async () => undefined },
    }, async () => new Uint8Array(64).buffer, async () => { throw new Error('network unavailable'); });
    expect(await clientWithLease.check({ activationId, licenseId }, '1.0.0')).toEqual({ use: 'allow', support: true, updates: false });
    expect(await client.check({ activationId, licenseId }, '1.0.0')).toEqual({ use: 'unavailable' });
  });

  it('does not use a cached lease after an explicit server rejection', async () => {
    const { pair, publicKey } = clientFor(null);
    const now = new Date();
    const lease = signedLease(pair.privateKey, new Date(+now - 1000), new Date(+now + 60_000));
    let cached: unknown = lease;
    const rejected = new InstallationClient({
      origin: 'https://licenses.example', tenantId, productId, installationId, publicKey,
      host: 'shop.example', environment: 'PRODUCTION',
      offlineLease: { publicKey, load: async () => cached, save: async (value) => { cached = value; } },
    }, async () => new Uint8Array(64).buffer, async () => new Response(null, { status: 401 }));
    expect(await rejected.check({ activationId, licenseId }, '1.0.0')).toEqual({ use: 'deny', support: false, updates: false });
    expect(cached).toBeNull();
  });

  it('fails closed for a mismatched activation, tampered signature, or expired lease', async () => {
    const { pair, publicKey } = clientFor(null);
    const now = new Date();
    const makeClient = (lease: unknown) => new InstallationClient({
      origin: 'https://licenses.example', tenantId, productId, installationId, publicKey,
      host: 'shop.example', environment: 'PRODUCTION',
      offlineLease: { publicKey, load: async () => lease, save: async () => undefined },
    }, async () => new Uint8Array(64).buffer, async () => { throw new Error('network unavailable'); });
    const wrongActivationPayload = { version: 1, tenantId, productId, licenseId, activationId: installationId,
      issuedAt: new Date(+now - 1000).toISOString(), expiresAt: new Date(+now + 60_000).toISOString(),
      decision: { use: 'allow', support: true, updates: false } };
    const wrongManifest = JSON.stringify(wrongActivationPayload);
    const mismatch = { manifest: wrongManifest, signature: sign(null, Buffer.from(wrongManifest), pair.privateKey).toString('base64'), expiresAt: wrongActivationPayload.expiresAt };
    expect(await makeClient(mismatch).check({ activationId, licenseId }, '1.0.0')).toEqual({ use: 'unavailable' });
    const expired = signedLease(pair.privateKey, new Date(+now - 120_000), new Date(+now - 1));
    expect(await makeClient(expired).check({ activationId, licenseId }, '1.0.0')).toEqual({ use: 'unavailable' });
    const overlong = signedLease(pair.privateKey, now, new Date(+now + 25 * 3600000));
    expect(await makeClient(overlong).check({ activationId, licenseId }, '1.0.0')).toEqual({ use: 'unavailable' });
    expect(await makeClient({ ...expired, signature: `${expired.signature.slice(0, -4)}AAAA` }).check({ activationId, licenseId }, '1.0.0')).toEqual({ use: 'unavailable' });
  });
});
