import { createHash, createPublicKey, verify } from 'node:crypto';
import type { Request } from 'express';
import { getRedisConnection } from '../queue/queueConnection.js';
import { createError } from './errorHandler.js';

const invalid = () => createError(401, 'INVALID_PROOF', 'Invalid installation proof');
export function installationKey(encoded: string) {
  // Exactly one canonical Ed25519 public key (raw 32 bytes, unpadded base64url).
  const bytes = Buffer.from(encoded, 'base64url');
  if (bytes.length !== 32 || bytes.toString('base64url') !== encoded) throw invalid();
  return createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: encoded }, format: 'jwk' });
}

// Bound the wait even when the shared queue connection is retrying an outage.
async function redisGuard(work: Promise<unknown>) {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(reject, 1500);
    })]);
  } catch {
    throw createError(503, 'DECISION_UNAVAILABLE', 'Licensing temporarily unavailable');
  } finally { clearTimeout(timer); }
}

export async function licenseBudget(bucket: string, max: number) {
  const key = `licensing:v1:budget:${createHash('sha256').update(bucket).digest('hex')}`;
  const value = await redisGuard(getRedisConnection().eval(
    "local n=redis.call('incr',KEYS[1]); if n==1 then redis.call('expire',KEYS[1],60) end; return n", 1, key,
  ));
  if (Number(value) > max) throw createError(429, 'RATE_LIMITED', 'Too many licensing requests');
}

// A deliberately narrow RFC 9421 profile. Never derive the signing origin from Host.
export async function verifyInstallationProof(req: Request, id: string, publicKey: string) {
  const origin = process.env.LICENSE_PUBLIC_ORIGIN;
  if (!origin || !/^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(origin)) {
    throw createError(503, 'DECISION_UNAVAILABLE', 'Installation verification is not configured');
  }
  const tenant = req.get('x-tenant-id');
  const token = req.get('idempotency-key');
  if (!req.tenantId || String(req.tenantId) !== tenant || !req.rawBody || !token || req.method !== 'POST') throw invalid();
  const digest = `sha-256=:${createHash('sha256').update(req.rawBody).digest('base64')}:`;
  if (req.get('content-digest') !== digest) throw invalid();
  const input = req.get('signature-input') ?? '';
  const match = /^sig1=\("@method" "@target-uri" "content-digest" "x-tenant-id" "idempotency-key"\);created=(\d{10});expires=(\d{10});nonce="([A-Za-z0-9_-]{22,64})";keyid="([0-9a-f-]{36})";alg="ed25519"$/.exec(input);
  const signature = /^sig1=:([A-Za-z0-9+/]{86}==):$/.exec(req.get('signature') ?? '');
  if (!signature || !match || id !== match[4]) throw invalid();
  const [, created, expires, nonce] = match;
  const now = Math.floor(Date.now() / 1000);
  if (+created > now + 30 || +expires < now - 30 || +expires <= +created || +expires - +created > 60) throw invalid();
  const base = [
    '"@method": POST', `"@target-uri": ${origin}${req.originalUrl}`, `"content-digest": ${digest}`,
    `"x-tenant-id": ${tenant}`, `"idempotency-key": ${token}`, `"@signature-params": ${input.slice(5)}`,
  ].join('\n');
  if (!verify(null, Buffer.from(base), installationKey(publicKey), Buffer.from(signature[1], 'base64'))) throw invalid();
  const fresh = await redisGuard(getRedisConnection().set(`licensing:v1:nonce:${tenant}:${id}:${nonce}`, '1', 'EX', 150, 'NX'));
  if (!fresh) throw createError(409, 'REPLAY', 'Use a fresh signature');
}
