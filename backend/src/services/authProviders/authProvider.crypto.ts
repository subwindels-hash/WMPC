// ============================================================
// WMPC — OAuth / OIDC and bot-protection cryptography
//
// Everything here is server-side only. No provider SDK is used (the repository
// deliberately has none): the flows are the standard authorization-code flow
// with PKCE, and ID tokens are verified locally against the provider's
// published JWKS.
//
// Security properties this module is responsible for:
//   · the client secret / Apple private key never leaves the server;
//   · ID tokens are accepted only with an RS256 signature from a key the
//     provider currently publishes, the expected issuer, our audience, a live
//     `exp`, a sane `iat`/`nbf`, and the nonce we issued;
//   · Apple's client secret is a short-lived ES256 JWT minted from the .p8 key
//     — Apple's documented mechanism, so no long-lived static secret exists;
//   · state/nonce/verifier material is unguessable and only ever stored hashed
//     or encrypted.
// ============================================================

import crypto from 'node:crypto';
import { encryptSecret, decryptSecret } from '../secretsKeyManagement.service.js';

export class OAuthCryptoError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'OAuthCryptoError';
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Encodings / random material
// ---------------------------------------------------------------------------

export function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded + '='.repeat((4 - (padded.length % 4)) % 4), 'base64');
}

/** 256 bits of CSPRNG randomness, URL-safe. */
export function randomToken(bytes = 32): string {
  return base64UrlEncode(crypto.randomBytes(bytes));
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export interface PkcePair {
  verifier: string;
  challenge: string;
  method: 'S256';
}

/** RFC 7636 S256 PKCE pair. */
export function createPkcePair(): PkcePair {
  const verifier = randomToken(48);
  const challenge = base64UrlEncode(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge, method: 'S256' };
}

/** Constant-time string comparison; never leaks length through early exit. */
export function timingSafeEqualString(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) {
    // Still compare something of equal length to keep timing flat.
    crypto.timingSafeEqual(left, left);
    return false;
  }
  return crypto.timingSafeEqual(left, right);
}

// ---------------------------------------------------------------------------
// JWT parsing / verification
// ---------------------------------------------------------------------------

export interface Jwk {
  kty: string;
  kid?: string;
  use?: string;
  alg?: string;
  n?: string;
  e?: string;
  [key: string]: unknown;
}

export interface JwtHeader {
  alg?: string;
  kid?: string;
  typ?: string;
  [key: string]: unknown;
}

export interface VerifiedIdToken {
  header: JwtHeader;
  payload: Record<string, unknown>;
}

const CLOCK_SKEW_SECONDS = 120;

/** Decode without trusting. Used only to read `kid` before verification. */
export function decodeJwt(token: string): { header: JwtHeader; payload: Record<string, unknown>; signingInput: string; signature: Buffer } {
  const parts = token.split('.');
  if (parts.length !== 3) throw new OAuthCryptoError('INVALID_ID_TOKEN', 'ID token is not a well-formed JWT');
  try {
    const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8')) as JwtHeader;
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8')) as Record<string, unknown>;
    return { header, payload, signingInput: `${parts[0]}.${parts[1]}`, signature: base64UrlDecode(parts[2]) };
  } catch {
    throw new OAuthCryptoError('INVALID_ID_TOKEN', 'ID token is not decodable');
  }
}

export function publicKeyFromJwk(jwk: Jwk): crypto.KeyObject {
  if (jwk.kty !== 'RSA') throw new OAuthCryptoError('UNSUPPORTED_KEY', 'ID token key is not an RSA key');
  try {
    return crypto.createPublicKey({ key: jwk as unknown as crypto.JsonWebKey, format: 'jwk' });
  } catch {
    throw new OAuthCryptoError('INVALID_KEY', 'ID token key is malformed');
  }
}

export function verifyJwtSignature(token: string, jwks: Jwk[]): { header: JwtHeader; payload: Record<string, unknown> } {
  const { header, payload, signingInput, signature } = decodeJwt(token);
  // Pin the algorithm. Accepting the token's own choice is the classic
  // algorithm-confusion vulnerability (alg=none / HMAC-with-RSA-public-key).
  if (header.alg !== 'RS256') throw new OAuthCryptoError('INVALID_ID_TOKEN', 'ID token must be signed with RS256');
  const candidates = header.kid ? jwks.filter((key) => key.kid === header.kid) : jwks;
  if (candidates.length === 0) throw new OAuthCryptoError('UNKNOWN_SIGNING_KEY', 'ID token was signed with an unknown key');
  for (const jwk of candidates) {
    const key = publicKeyFromJwk(jwk);
    const ok = crypto.verify('RSA-SHA256', Buffer.from(signingInput, 'utf8'), key, signature);
    if (ok) return { header, payload };
  }
  throw new OAuthCryptoError('INVALID_SIGNATURE', 'ID token signature is invalid');
}

export interface VerifyIdTokenOptions {
  jwks: Jwk[];
  issuer: string | string[];
  audience: string;
  /** Raw nonce the browser round-tripped; compared against the hashed claim. */
  nonce?: string;
  /**
   * SHA-256 of the nonce we issued, as stored server-side. Only the hash is
   * persisted, so a database dump cannot be used to forge a matching token.
   */
  nonceHash?: string;
  /** Reject tokens issued before this moment (seconds). */
  maxAgeSeconds?: number;
  clock?: () => number;
  /** Google sets azp when multiple audiences are authorised. */
  requireAuthorizedParty?: boolean;
}

/**
 * Full ID-token validation: signature, issuer, audience, authorised party,
 * expiry, issued-at, optional max age and nonce. Everything the requirements
 * list is enforced here rather than trusted from the token.
 */
export function verifyIdToken(token: string, options: VerifyIdTokenOptions): VerifiedIdToken {
  const { header, payload } = verifyJwtSignature(token, options.jwks);
  const now = Math.floor((options.clock?.() ?? Date.now()) / 1000);

  const issuers = Array.isArray(options.issuer) ? options.issuer : [options.issuer];
  if (typeof payload.iss !== 'string' || !issuers.includes(payload.iss)) {
    throw new OAuthCryptoError('INVALID_ISSUER', 'ID token issuer is not recognised');
  }

  const audiences = Array.isArray(payload.aud) ? payload.aud.map(String) : [String(payload.aud ?? '')];
  if (!audiences.includes(options.audience)) {
    throw new OAuthCryptoError('INVALID_AUDIENCE', 'ID token was not issued for this application');
  }
  if (audiences.length > 1) {
    if (typeof payload.azp !== 'string' || payload.azp !== options.audience) {
      throw new OAuthCryptoError('INVALID_AUTHORIZED_PARTY', 'ID token authorized party is not this application');
    }
  } else if (options.requireAuthorizedParty && payload.azp !== undefined && payload.azp !== options.audience) {
    throw new OAuthCryptoError('INVALID_AUTHORIZED_PARTY', 'ID token authorized party is not this application');
  }

  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    throw new OAuthCryptoError('INVALID_EXPIRY', 'ID token has no expiry');
  }
  if (payload.exp + CLOCK_SKEW_SECONDS <= now) {
    throw new OAuthCryptoError('TOKEN_EXPIRED', 'ID token has expired');
  }
  if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat)) {
    throw new OAuthCryptoError('INVALID_ISSUED_AT', 'ID token has no issued-at time');
  }
  if (payload.iat - CLOCK_SKEW_SECONDS > now) {
    throw new OAuthCryptoError('INVALID_ISSUED_AT', 'ID token was issued in the future');
  }
  if (typeof payload.nbf === 'number' && payload.nbf - CLOCK_SKEW_SECONDS > now) {
    throw new OAuthCryptoError('TOKEN_NOT_YET_VALID', 'ID token is not valid yet');
  }
  if (options.maxAgeSeconds && now - payload.iat > options.maxAgeSeconds) {
    throw new OAuthCryptoError('TOKEN_TOO_OLD', 'ID token is too old');
  }
  if (options.nonce || options.nonceHash) {
    if (typeof payload.nonce !== 'string' || !payload.nonce) {
      throw new OAuthCryptoError('INVALID_NONCE', 'ID token carries no nonce');
    }
    const matches = options.nonceHash
      ? timingSafeEqualString(sha256Hex(payload.nonce), options.nonceHash)
      : timingSafeEqualString(payload.nonce, options.nonce as string);
    if (!matches) {
      throw new OAuthCryptoError('INVALID_NONCE', 'ID token nonce does not match the authorization request');
    }
  }

  return { header, payload };
}

// ---------------------------------------------------------------------------
// JWKS fetching + caching
// ---------------------------------------------------------------------------

export interface JwksFetcher {
  (url: string): Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
}

export interface JwksCacheOptions {
  url: string;
  fetchImpl?: JwksFetcher;
  ttlMs?: number;
  clock?: () => number;
}

export interface JwksCache {
  get(forceRefresh?: boolean): Promise<Jwk[]>;
}

/**
 * Small in-process cache. Providers rotate signing keys; on an unknown `kid`
 * the caller forces a refresh, so rotation costs one extra fetch instead of
 * locking users out until the TTL expires.
 */
export function createJwksCache(options: JwksCacheOptions): JwksCache {
  const ttl = options.ttlMs ?? 60 * 60 * 1000;
  const clock = options.clock ?? Date.now;
  let cached: { keys: Jwk[]; fetchedAt: number } | null = null;
  let inFlight: Promise<Jwk[]> | null = null;

  async function load(): Promise<Jwk[]> {
    const fetchImpl = options.fetchImpl ?? (globalThis.fetch as unknown as JwksFetcher);
    if (!fetchImpl) throw new OAuthCryptoError('JWKS_UNAVAILABLE', 'No fetch implementation available for JWKS');
    const response = await fetchImpl(options.url);
    if (!response.ok) throw new OAuthCryptoError('JWKS_UNAVAILABLE', `Provider JWKS request failed (${response.status})`);
    const body = (await response.json()) as { keys?: unknown };
    const keys = Array.isArray(body?.keys) ? (body.keys as Jwk[]).filter((k) => k && typeof k === 'object') : [];
    if (keys.length === 0) throw new OAuthCryptoError('JWKS_UNAVAILABLE', 'Provider JWKS contained no keys');
    cached = { keys, fetchedAt: clock() };
    return keys;
  }

  return {
    async get(forceRefresh = false) {
      if (!forceRefresh && cached && clock() - cached.fetchedAt < ttl) return cached.keys;
      if (inFlight) return inFlight;
      inFlight = load().finally(() => {
        inFlight = null;
      });
      return inFlight;
    },
  };
}

/** Exported for tests / diagnostics: forge nothing, just inspect a PEM. */
export function inspectApplePrivateKey(pem: string): { ok: boolean; error?: string } {
  const normalised = pem.replace(/\r\n/g, '\n').trim();
  if (!normalised.includes('BEGIN PRIVATE KEY')) {
    return { ok: false, error: 'Apple private key must be PKCS#8 PEM (BEGIN PRIVATE KEY).' };
  }
  let key: crypto.KeyObject;
  try {
    key = crypto.createPrivateKey(normalised);
  } catch {
    return { ok: false, error: 'Apple private key could not be parsed.' };
  }
  if (key.asymmetricKeyType !== 'ec') {
    return { ok: false, error: 'Apple private key must be an elliptic-curve (P-256) key.' };
  }
  const curve = (key.asymmetricKeyDetails as { namedCurve?: string } | undefined)?.namedCurve;
  if (curve !== 'prime256v1') {
    return { ok: false, error: 'Apple private key must use the P-256 (prime256v1) curve.' };
  }
  return { ok: true };
}

export interface AppleClientSecretInput {
  teamId: string;
  keyId: string;
  servicesId: string;
  privateKeyPem: string;
  /** Apple caps this at six months; a few minutes is enough for one exchange. */
  ttlSeconds?: number;
  clock?: () => number;
}

/**
 * Apple's client secret is a signed JWT, not a stored string. Minting it on
 * demand means the private key is the only long-lived credential.
 */
export function buildAppleClientSecret(input: AppleClientSecretInput): string {
  const inspection = inspectApplePrivateKey(input.privateKeyPem);
  if (!inspection.ok) throw new OAuthCryptoError('INVALID_APPLE_KEY', inspection.error ?? 'Invalid Apple private key');
  const now = Math.floor((input.clock?.() ?? Date.now()) / 1000);
  const header = { alg: 'ES256', kid: input.keyId, typ: 'JWT' };
  const payload = {
    iss: input.teamId,
    iat: now,
    exp: now + Math.min(Math.max(input.ttlSeconds ?? 300, 60), 15_777_000),
    aud: 'https://appleid.apple.com',
    sub: input.servicesId,
  };
  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
  const signer = crypto.createSign('SHA256');
  signer.update(signingInput);
  const signature = signer.sign({ key: input.privateKeyPem, dsaEncoding: 'ieee-p1363' });
  return `${signingInput}.${base64UrlEncode(signature)}`;
}

// ---------------------------------------------------------------------------
// Encrypted storage for transient flow secrets
// ---------------------------------------------------------------------------

/**
 * The PKCE verifier and nonce are secrets that must survive the browser round
 * trip. They are held server-side and encrypted with the same vault key as
 * every other credential — a database dump must not hand out a usable
 * authorization code.
 */
export function sealFlowSecret(value: string, masterKey: string): string {
  return encryptSecret(value, masterKey);
}

export function openFlowSecret(value: string, masterKey: string): string {
  return decryptSecret(value, masterKey);
}
