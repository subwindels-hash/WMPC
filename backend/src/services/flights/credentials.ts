// ============================================================
// WMPC Flight Platform — supplier credential sealing
//
// Supplier credentials (OAuth secrets, API tokens, PCCs, partner
// keys) are stored as AES-256-GCM envelopes in
// `flight_supplier_secrets.encrypted_bundle`.
//
// Security properties:
//   · domain-separated key — FLIGHT_SUPPLIER_CREDENTIALS_KEY when
//     configured, otherwise HKDF(JWT_ACCESS_SECRET, "wmpc-flights"),
//     so a flight credential cannot be decrypted with a delivery or
//     gift-card key and vice versa;
//   · authenticated encryption (GCM tag) — tampering is detected;
//   · the plaintext only ever leaves this module inside a supplier
//     adapter call;
//   · no API path returns `encrypted_bundle`; admin reads get the
//     masked descriptors in `field_names`;
//   · nothing here logs a credential.
// ============================================================

import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { createError } from '../../middleware/errorHandler.js';

const ENVELOPE_VERSION = 'v1';

function b64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromB64url(value: string): Buffer {
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

/** Domain-separated 32-byte key for flight supplier envelopes. */
export function flightCredentialKey(envVars: NodeJS.ProcessEnv = process.env): Buffer {
  const explicit = envVars.FLIGHT_SUPPLIER_CREDENTIALS_KEY;
  if (explicit && explicit.length >= 32) {
    return crypto.createHash('sha256').update(explicit, 'utf8').digest();
  }
  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(env.JWT_ACCESS_SECRET, 'utf8'),
      Buffer.from('wmpc-flights', 'utf8'),
      Buffer.from('flight-supplier-credential-envelope/v1', 'utf8'),
      32,
    ),
  );
}

export function sealFlightCredentials(
  bundle: Record<string, string>,
  key: Buffer = flightCredentialKey(),
): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(bundle), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [ENVELOPE_VERSION, b64url(iv), b64url(tag), b64url(ciphertext)].join('.');
}

export function openFlightCredentials(
  envelope: string | null | undefined,
  key: Buffer = flightCredentialKey(),
): Record<string, string> {
  if (!envelope) return {};
  const parts = String(envelope).split('.');
  if (parts.length !== 4 || parts[0] !== ENVELOPE_VERSION) {
    throw createError(500, 'FLIGHT_CREDENTIAL_INVALID', 'Stored flight supplier credential could not be read');
  }
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, fromB64url(parts[1]));
    decipher.setAuthTag(fromB64url(parts[2]));
    const plaintext = Buffer.concat([decipher.update(fromB64url(parts[3])), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(plaintext) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) out[k] = String(v);
    return out;
  } catch {
    throw createError(500, 'FLIGHT_CREDENTIAL_INVALID', 'Stored flight supplier credential could not be read');
  }
}

/** Last four characters — enough to identify a key, useless for using it. */
export function maskSecret(value: string | undefined | null): string {
  const v = String(value ?? '');
  if (!v) return '';
  if (v.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(12, v.length - 4))}${v.slice(-4)}`;
}

/** Merge semantics: an empty/omitted field keeps the stored value; `null` clears it. */
export function mergeCredentialUpdate(
  existing: Record<string, string>,
  update: Record<string, unknown>,
): Record<string, string> {
  const merged: Record<string, string> = { ...existing };
  for (const [key, value] of Object.entries(update)) {
    if (value === null) {
      delete merged[key];
      continue;
    }
    if (typeof value === 'undefined') continue;
    const text = String(value).trim();
    if (!text) continue;
    merged[key] = text;
  }
  return merged;
}

export function credentialDescriptors(
  bundle: Record<string, string>,
  updatedAt: string,
): Array<{ name: string; masked: string; updatedAt: string }> {
  return Object.keys(bundle)
    .sort()
    .map((name) => ({ name, masked: maskSecret(bundle[name]), updatedAt }));
}
