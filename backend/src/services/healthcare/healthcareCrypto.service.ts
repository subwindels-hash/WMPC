// ============================================================
// WMPC — Pharmacy & Healthcare cryptography (2026-10-25)
//
// Health data is special-category data. It is never stored as plaintext and
// never written to a public location. Everything here derives its keys from the
// platform master secret with a DEDICATED HKDF domain
// ('wmpc-healthcare-v1'), so a key that seals prescriptions cannot open a
// security PIN, a payment secret or a gift-card code — and vice versa.
//
// Purposes (each a separate 32-byte key):
//   aes-256-gcm:prescription   clinical payload of a prescription
//   aes-256-gcm:directions     SIG / dosage instructions on a line item
//   aes-256-gcm:review-note    pharmacist clinical notes
//   aes-256-gcm:incident       free-text incident / adverse-event reports
//   aes-256-gcm:document       uploaded prescription & licence documents
//   hmac:audit-chain           tamper-evident access/decision chain
//
// Envelope format (versioned so a future key rotation is a data migration and
// not a re-encryption outage):
//   v1:<iv b64>:<auth tag b64>:<ciphertext b64>
// ============================================================

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from 'crypto';
import { secretsMasterKey } from '../secretsKeyManagement.service.js';
import { createError } from '../../middleware/errorHandler.js';

const HKDF_SALT = 'wmpc-healthcare-v1';
export const HEALTH_ENVELOPE_VERSION = 1;

/** Named purposes. Adding one is additive; renaming one is a data migration. */
export type HealthCryptoPurpose =
  | 'prescription'
  | 'directions'
  | 'review-note'
  | 'incident'
  | 'document';

function derivedKey(purpose: string): Buffer {
  const ikm = secretsMasterKey();
  return Buffer.from(hkdfSync('sha256', ikm, HKDF_SALT, purpose, 32));
}

function seal(key: Buffer, plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return `v${HEALTH_ENVELOPE_VERSION}:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${encrypted.toString('base64')}`;
}

function open(key: Buffer, envelope: string): string {
  const parts = envelope.split(':');
  if (parts.length !== 4 || parts[0] !== `v${HEALTH_ENVELOPE_VERSION}`) {
    throw createError(500, 'HEALTH_ENVELOPE_INVALID', 'Stored healthcare record has an unsupported encryption envelope');
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(parts[1]!, 'base64'));
    decipher.setAuthTag(Buffer.from(parts[2]!, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(parts[3]!, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    // Tampering and wrong-key both land here. Neither detail is disclosed.
    throw createError(500, 'HEALTH_ENVELOPE_CORRUPT', 'Stored healthcare record failed its integrity check');
  }
}

/** Seal a JSON clinical payload. Key order is normalised so hashes are stable. */
export function sealHealthPayload(payload: unknown): string {
  return seal(derivedKey('aes-256-gcm:prescription'), stableStringify(payload));
}

export function openHealthPayload<T = unknown>(envelope: string): T {
  const text = open(derivedKey('aes-256-gcm:prescription'), envelope);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw createError(500, 'HEALTH_PAYLOAD_CORRUPT', 'Stored prescription payload is not valid JSON');
  }
}

/** Encrypt free text under one of the named purposes. */
export function sealHealthText(purpose: Exclude<HealthCryptoPurpose, never>, text: string): string {
  if (!text) throw createError(400, 'HEALTH_TEXT_EMPTY', 'Nothing to encrypt');
  return seal(derivedKey(`aes-256-gcm:${purpose}`), text);
}

export function openHealthText(purpose: HealthCryptoPurpose, envelope: string): string {
  return open(derivedKey(`aes-256-gcm:${purpose}`), envelope);
}

/** SHA-256 of a plaintext payload or file — an integrity check, not a secret. */
export function healthDigest(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Stable JSON (sorted keys) so the same payload always hashes the same way. */
export function stableStringify(value: unknown): string {
  const normalise = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(normalise);
    if (input && typeof input === 'object') {
      const entries = Object.entries(input as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, normalise(v)] as const);
      return Object.fromEntries(entries);
    }
    return input;
  };
  return JSON.stringify(normalise(value));
}

/**
 * Tamper-evident chain link for the access log and verification decisions.
 * `prevHash` is the previous row's `entry_hash` (null for the first row).
 */
export function healthChainHash(prevHash: string | null, payload: unknown): string {
  return createHmac('sha256', derivedKey('hmac:audit-chain'))
    .update(`${prevHash ?? 'GENESIS'}|${stableStringify(payload)}`)
    .digest('hex');
}

export function constantTimeEqual(expectedHex: string, actualHex: string): boolean {
  if (!/^[0-9a-f]+$/i.test(expectedHex) || !/^[0-9a-f]+$/i.test(actualHex)) return false;
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(actualHex, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Opaque, unguessable public reference (never derived from a patient id). */
export function healthReference(
  prefix: 'RX' | 'HCP' | 'CRD' | 'RVD' | 'HCS' | 'HPO' | 'HDX' | 'HIN' | 'HCN' | 'RXR',
): string {
  return `${prefix}-${randomBytes(10).toString('hex').toUpperCase()}`;
}

/** Random document reference; the filename carries no patient or provider name. */
export function healthDocumentRef(): string {
  return `HDOC-${randomBytes(16).toString('hex').toUpperCase()}`;
}

/**
 * Encrypt a document buffer for storage outside the public uploads root.
 * Returns the envelope bytes plus the plaintext digest for integrity checks.
 */
export function sealHealthDocument(buffer: Buffer): { envelope: Buffer; sha256: string } {
  const key = derivedKey('aes-256-gcm:document');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const header = Buffer.from(`v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:`, 'utf8');
  return { envelope: Buffer.concat([header, encrypted]), sha256: healthDigest(buffer) };
}

/** Decrypt a document envelope produced by `sealHealthDocument`. */
export function openHealthDocument(envelope: Buffer): Buffer {
  const separator = envelope.indexOf(0x3a, envelope.indexOf(0x3a, envelope.indexOf(0x3a) + 1) + 1);
  if (separator < 0) throw createError(500, 'HEALTH_DOCUMENT_INVALID', 'Stored healthcare document is malformed');
  const header = envelope.subarray(0, separator).toString('utf8').split(':');
  if (header.length !== 3 || header[0] !== 'v1') {
    throw createError(500, 'HEALTH_DOCUMENT_INVALID', 'Stored healthcare document has an unsupported envelope');
  }
  try {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      derivedKey('aes-256-gcm:document'),
      Buffer.from(header[1]!, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(header[2]!, 'base64'));
    return Buffer.concat([decipher.update(envelope.subarray(separator + 1)), decipher.final()]);
  } catch {
    throw createError(500, 'HEALTH_DOCUMENT_CORRUPT', 'Stored healthcare document failed its integrity check');
  }
}

/**
 * Redact anything that looks like clinical content before a value reaches a
 * log line, an analytics event or a notification. Healthcare code paths pass
 * their outbound payloads through this; notifications carry opaque refs only.
 */
// Keys whose VALUE is clinical content. Deliberately broad: a false positive
// costs one redacted field in a log line, a false negative puts a patient's
// medicine, prescriber or sealed payload into an analytics event.
// `patient`, `prescriber`, `items` and `encrypted*` are matched as whole keys
// because the PHI lives one level below them.
const CLINICAL_KEY =
  /diagnos|symptom|medicat|medicine|prescri|drug|condition|patient|prescriber|dob|date_of_birth|allerg|treatment|dosage|directions|clinical|health_record|encrypted|full_name|^items$|^notes$/i;

export function redactHealthFields<T>(value: T, depth = 0): T {
  if (depth > 6 || value == null) return value;
  if (Array.isArray(value)) return value.map((v) => redactHealthFields(v, depth + 1)) as unknown as T;
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = CLINICAL_KEY.test(k) ? '[REDACTED_HEALTH_DATA]' : redactHealthFields(v, depth + 1);
    }
    return out as unknown as T;
  }
  return value;
}
