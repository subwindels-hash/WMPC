// ============================================================
// WMPC Delivery Service — provider credential sealing
//
// Provider API credentials and webhook signing secrets are stored as
// AES-256-GCM envelopes (same envelope shape as gift-card credentials) so a
// database dump alone does not hand an attacker live courier access.
//
// Rules enforced here:
//   * Domain-separated key: DELIVERY_CREDENTIALS_KEY when configured, else an
//     HKDF derivation of the app secret (so environments keep working).
//   * The plaintext NEVER leaves this module except to an adapter call.
//   * No read API returns `credentials_encrypted`; the admin surface only ever
//     sees a masked field list (see `maskCredentialFields`).
//   * Nothing here logs a credential.
// ============================================================

import crypto from 'crypto';
import { env } from '../../config/env.js';
import { createError } from '../../middleware/errorHandler.js';

const ENVELOPE_VERSION = 'v1';

function base64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64url(value: string): Buffer {
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

/** Domain-separated 32-byte key for delivery provider envelopes. */
export function deliveryCredentialKey(): Buffer {
  const explicit = process.env.DELIVERY_CREDENTIALS_KEY;
  if (explicit && explicit.length >= 32) {
    return crypto.createHash('sha256').update(explicit, 'utf8').digest();
  }
  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(env.JWT_ACCESS_SECRET, 'utf8'),
      Buffer.from('wmpc-delivery', 'utf8'),
      Buffer.from('delivery-provider-credential-envelope/v1', 'utf8'),
      32,
    ),
  );
}

/** Seal a credential bundle ({ apiKey, secret, webhookSecret, ... }). */
export function sealCredentials(bundle: Record<string, string>, key: Buffer = deliveryCredentialKey()): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(bundle);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [ENVELOPE_VERSION, base64url(iv), base64url(tag), base64url(ciphertext)].join('.');
}

/** Open a sealed bundle. Throws a safe application error on tampering. */
export function openCredentials(envelope: string | null | undefined, key: Buffer = deliveryCredentialKey()): Record<string, string> {
  if (!envelope) return {};
  const parts = String(envelope).split('.');
  if (parts.length !== 4 || parts[0] !== ENVELOPE_VERSION) {
    throw createError(500, 'DELIVERY_CREDENTIAL_INVALID', 'Stored delivery provider credential could not be read');
  }
  try {
    const iv = fromBase64url(parts[1]);
    const tag = fromBase64url(parts[2]);
    const ciphertext = fromBase64url(parts[3]);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(plaintext);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) out[k] = String(v);
    return out;
  } catch {
    throw createError(500, 'DELIVERY_CREDENTIAL_INVALID', 'Stored delivery provider credential could not be read');
  }
}

/** Field names only — never values. Safe to return to an admin UI. */
export function maskCredentialFields(envelope: string | null | undefined): {
  configured: boolean;
  fields: string[];
} {
  if (!envelope) return { configured: false, fields: [] };
  try {
    return { configured: true, fields: Object.keys(openCredentials(envelope)).sort() };
  } catch {
    return { configured: true, fields: [] };
  }
}

/** Remove credential-looking keys from any object before it is logged. */
export function scrubSecrets<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => scrubSecrets(v)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/secret|password|token|apikey|api_key|authorization/i.test(k)) {
        out[k] = '[redacted]';
      } else {
        out[k] = scrubSecrets(v);
      }
    }
    return out as T;
  }
  return value;
}
