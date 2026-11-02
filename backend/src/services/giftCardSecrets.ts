import crypto from 'crypto';
import { env } from '../config/env.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// WMPC Gift Card — credential handling
//
// Rules enforced here:
//   * Codes are generated with a CSPRNG from an unambiguous alphabet and are
//     hash-verified (sha256) on every redemption path.
//   * Deliverable credentials (code, PIN) are stored in an AES-256-GCM
//     envelope so an authorised reveal can decrypt them, while a database
//     dump alone does not hand an attacker usable card codes.
//   * PINs are ALSO stored as a one-way hash for verification — a revealed
//     PIN is never required to check a presented PIN.
//   * Nothing in this module logs a credential. Callers receive values; they
//     must never put them in logs, analytics, URLs or public images.
//   * QR codes carry a random, non-guessable reference (128 bits) and never
//     the redemption code or PIN.
// ============================================================

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I/O/0/1 (unambiguous when read aloud)
const ENVELOPE_VERSION = 'v1';

/** Domain-separated 32-byte key: explicit secret when configured, else HKDF of the app secret. */
export function giftCardSecretKey(): Buffer {
  const explicit = process.env.GIFT_CARD_ENCRYPTION_KEY;
  if (explicit && explicit.length >= 32) {
    return crypto.createHash('sha256').update(explicit, 'utf8').digest();
  }
  // Deriving from JWT_ACCESS_SECRET keeps environments working without a new
  // mandatory variable; production should set GIFT_CARD_ENCRYPTION_KEY so key
  // rotation of the JWT secret does not orphan stored envelopes.
  return Buffer.from(crypto.hkdfSync('sha256', Buffer.from(env.JWT_ACCESS_SECRET, 'utf8'), Buffer.from('wmpc-gift-card', 'utf8'), Buffer.from('gift-card-credential-envelope/v1', 'utf8'), 32));
}

function base64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function encryptGiftCardSecret(plaintext: string, key: Buffer = giftCardSecretKey()): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  const ciphertext = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [ENVELOPE_VERSION, base64url(iv), base64url(tag), base64url(ciphertext)].join('.');
}

/** Decrypt an envelope. Throws a safe application error on tampering. */
export function decryptGiftCardSecret(envelope: string, key: Buffer = giftCardSecretKey()): string {
  const parts = String(envelope).split('.');
  if (parts.length !== 4 || parts[0] !== ENVELOPE_VERSION) {
    throw createError(500, 'GIFT_CARD_SECRET_INVALID', 'Stored gift card credential could not be read');
  }
  try {
    const iv = Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    const tag = Buffer.from(parts[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    const ciphertext = Buffer.from(parts[3].replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    if (iv.length !== 12 || tag.length !== 16) {
      throw new Error('Invalid GCM IV or authentication tag length');
    }
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    // Authentication tag mismatch: never leak ciphertext or key material.
    throw createError(500, 'GIFT_CARD_SECRET_INVALID', 'Stored gift card credential could not be read');
  }
}

export function isEncryptedGiftCardSecret(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith(`${ENVELOPE_VERSION}.`) && value.split('.').length === 4;
}

/** CSPRNG code: WMPC-XXXX-XXXX-XXXX (12 random chars ≈ 59.5 bits). */
export function generateSecureGiftCardCode(): string {
  const bytes = crypto.randomBytes(12);
  const chars = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
  return `WMPC-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/** CSPRNG 6-digit PIN (leading zeros retained). */
export function generateSecureGiftCardPin(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

/** 128-bit public-but-unguessable QR reference (never the card code). */
export function generateQrReference(): string {
  return base64url(crypto.randomBytes(16));
}

/** sha256 of a redemption code — the only value needed to *verify* a code. */
export function hashGiftCardCodeValue(code: string): string {
  return crypto.createHash('sha256').update(String(code).trim().toUpperCase(), 'utf8').digest('hex');
}

/**
 * sha256 of a PIN (the PIN space is small — rate limits are the real defence).
 *
 * MUST stay byte-identical to `hashCardPin` in giftCardCardData.service: that is
 * the verifier used by the redemption PIN gate, so a divergent scheme issues
 * cards nobody can redeem.
 */
export function hashGiftCardPinValue(pin: string): string {
  return crypto.createHash('sha256').update(`wmpc-pin:${String(pin).trim()}`, 'utf8').digest('hex');
}

/** Identity of the card owner material: reveal exactly the deliverable code. */
export function resolveDeliverableCode(card: { code: string; code_encrypted?: string | null }): string {
  if (card.code_encrypted && isEncryptedGiftCardSecret(card.code_encrypted)) {
    return decryptGiftCardSecret(card.code_encrypted);
  }
  return card.code;
}

/** Resolve a PIN for an authorised reveal. Null when the card has no PIN. */
export function resolveDeliverablePin(card: { pin_encrypted?: string | null }): string | null {
  if (!card.pin_encrypted) return null;
  if (!isEncryptedGiftCardSecret(card.pin_encrypted)) return null;
  try {
    return decryptGiftCardSecret(card.pin_encrypted);
  } catch {
    return null;
  }
}

/** Constant-time comparison for presented hash material. */
export function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(String(a), 'utf8');
  const right = Buffer.from(String(b), 'utf8');
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}
