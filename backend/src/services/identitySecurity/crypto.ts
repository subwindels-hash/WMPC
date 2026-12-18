// ============================================================
// Session 40 — Identity-security cryptography.
//
// Everything here is derived from WMPC's existing master secret with a
// dedicated HKDF domain ('wmpc-identity-security-v1'), so a compromise of one
// purpose does not hand over another:
//
//   • Security PINs are 4 digits from the CSPRNG. A 4-digit space is tiny, so a
//     plain hash would be reversible from a database dump in milliseconds.
//     They are therefore stored twice, never in plaintext:
//       - pin_hmac : HMAC-SHA256(keyed, "<userId>:<pin>") — the ONLY value used
//                    to verify a PIN.
//       - pin_ciphertext : AES-256-GCM sealed copy, unwrappable only through
//                    the re-authenticated "view my PIN" endpoint.
//   • Support verification codes and session tokens are stored as keyed
//     hashes; the plaintext exists only in the message sent to the customer
//     and in the response of the request that created it.
//   • Audit entries are chained with SHA-256 so the trail is tamper-evident.
// ============================================================

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'crypto';
import { secretsMasterKey } from '../secretsKeyManagement.service.js';
import { createError } from '../../middleware/errorHandler.js';

const HKDF_SALT = 'wmpc-identity-security-v1';

function derivedKey(purpose: string): Buffer {
  const ikm = secretsMasterKey();
  return Buffer.from(hkdfSync('sha256', ikm, HKDF_SALT, purpose, 32));
}

/** 4-digit PIN from the CSPRNG (never Math.random, never a counter). */
export function generateSecurityPin(): string {
  return String(randomInt(0, 10_000)).padStart(4, '0');
}

export function sealSecurityPin(pin: string): string {
  const key = derivedKey('aes-256-gcm:security-pin');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(pin, 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${encrypted.toString('base64')}`;
}

export function openSecurityPin(envelope: string): string {
  const parts = envelope.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw createError(500, 'PIN_ENVELOPE_CORRUPT', 'Invalid sealed security PIN');
  }
  const key = derivedKey('aes-256-gcm:security-pin');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(parts[1]!, 'base64'));
  decipher.setAuthTag(Buffer.from(parts[2]!, 'base64'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(parts[3]!, 'base64')),
    decipher.final(),
  ]).toString('utf8');
  if (!/^\d{4}$/.test(plaintext)) {
    throw createError(500, 'PIN_ENVELOPE_CORRUPT', 'Sealed security PIN is not a 4-digit value');
  }
  return plaintext;
}

/** Keyed, user-scoped PIN verifier. Changing the user never reuses a digest. */
export function computePinHmac(userId: number, pin: string): string {
  return createHmac('sha256', derivedKey('hmac:security-pin'))
    .update(`${userId}:${pin}`)
    .digest('hex');
}

export function verifyPinHmac(userId: number, pin: string, expectedHex: string): boolean {
  return constantTimeEqualHex(computePinHmac(userId, pin), expectedHex);
}

export function computeSecretHmac(purpose: string, value: string): string {
  return createHmac('sha256', derivedKey(`hmac:${purpose}`)).update(value).digest('hex');
}

export function constantTimeEqualHex(expectedHex: string, receivedHex: string): boolean {
  if (!/^[0-9a-f]+$/i.test(expectedHex) || !/^[0-9a-f]+$/i.test(receivedHex)) return false;
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(receivedHex, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function randomToken(bytes = 24): string {
  return randomBytes(bytes).toString('base64url');
}

export function randomOpaqueId(prefix: string, bytes = 10): string {
  return `${prefix}-${randomBytes(bytes).toString('hex').toUpperCase()}`;
}

/** 6-digit one-time support code — keyed hash only, never stored raw. */
export function generateSupportCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function maskEmail(email: string | null | undefined): string {
  if (!email) return 'the verified email on file';
  const [local, domain] = email.split('@');
  if (!domain) return 'the verified email on file';
  const head = (local ?? '').slice(0, 2);
  return `${head}${'*'.repeat(Math.max(2, (local ?? '').length - 2))}@${domain}`;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return 'the verified phone on file';
  const digits = phone.replace(/\D+/g, '');
  if (digits.length < 4) return 'the verified phone on file';
  return `${'*'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

/**
 * Recursively strip anything that could be a reusable secret before a value is
 * written to an audit row, a log line or an analytics event.
 */
const SENSITIVE_ACCOUNT_KEYS = new Set([
  'bankaccountidentifier',
  'bankaccountnumber',
  'accountnumber',
  'previousaccountnumber',
  'newaccountnumber',
  'encryptedaccountnumber',
  'accountnumberhash',
  'recipientcode',
  'providerconnection',
]);

export function stripSecrets<T>(value: T, depth = 0): T {
  if (depth > 6 || value == null) return value;
  if (Array.isArray(value)) {
    return value.map((v) => stripSecrets(v, depth + 1)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const normalizedKey = k.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (SENSITIVE_ACCOUNT_KEYS.has(normalizedKey) || /pass(word|phrase)?|pin|secret|token|authorization|api[_-]?key|cvv|cvc|otp|code_hmac|pin_hmac|pin_ciphertext/i.test(k)) {
        out[k] = '[REDACTED]';
        continue;
      }
      out[k] = stripSecrets(v, depth + 1);
    }
    return out as unknown as T;
  }
  if (typeof value === 'string' && value.length > 512) {
    return `${value.slice(0, 512)}…` as unknown as T;
  }
  return value;
}
