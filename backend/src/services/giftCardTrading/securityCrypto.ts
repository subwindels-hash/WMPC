// ============================================================
// Cryptographic Security, Duplicate Card Hashing, Credential Encryption
// & Sensitive Data Redaction
//
// Invariants:
//   • Sensitive gift-card codes, PINs, receipt/image URLs, and bank account
//     numbers are AES-256-GCM encrypted using HKDF domain-separated keys
//     derived from WMPC's canonical `secretsMasterKey()`.
//   • Duplicate card detection uses keyed HMAC-SHA256 fingerprints so raw
//     gift-card codes never appear in plaintext indexes or logs.
//   • Account passwords (Apple ID, Steam, Amazon, Google, Xbox, PlayStation,
//     or any user account credential) are strictly rejected at the perimeter.
//   • Recursive payload sanitization strips raw card codes, PINs, API keys,
//     tokens, and secrets before persistence or HTTP responses.
// ============================================================

import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from 'crypto';
import { secretsMasterKey } from '../secretsKeyManagement.service.js';
import { createError } from '../../middleware/errorHandler.js';

function derivedKey(purpose: string): Buffer {
  const ikm = secretsMasterKey();
  return Buffer.from(hkdfSync('sha256', ikm, 'wmpc-giftcard-trading-v1', purpose, 32));
}

export interface EncryptedSubmissionCredentials {
  code?: string;
  pin?: string;
  imageUrl?: string;
  receiptUrl?: string;
  notes?: string;
}

export function encryptSensitivePayload(payload: Record<string, unknown>): string {
  const key = derivedKey('aes-256-gcm:submission-credentials');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSensitivePayload<T = Record<string, unknown>>(envelope: string): T {
  const parts = envelope.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw createError(500, 'CREDENTIAL_ENVELOPE_CORRUPT', 'Invalid encrypted credential envelope');
  }
  const key = derivedKey('aes-256-gcm:submission-credentials');
  const iv = Buffer.from(parts[1]!, 'base64');
  const tag = Buffer.from(parts[2]!, 'base64');
  const data = Buffer.from(parts[3]!, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const json = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  return JSON.parse(json) as T;
}

/**
 * Compute deterministic keyed HMAC-SHA256 fingerprint for a submitted card code.
 * Normalizes case, whitespace, and hyphenation so formatting variations
 * (`xxxx-yyyy-zzzz` vs `XXXXYYYYZZZZ`) resolve to the exact same fingerprint.
 */
export function computeCardCodeFingerprint(
  brand: string,
  currency: string,
  rawCode: string,
): string {
  const normalizedCode = rawCode.replace(/[\s-]+/g, '').toUpperCase();
  if (normalizedCode.length < 4) {
    throw createError(400, 'INVALID_CARD_CODE', 'Gift card code is too short');
  }
  const canonicalBrand = brand.trim().toUpperCase();
  const canonicalCurrency = currency.trim().toUpperCase();
  const key = derivedKey('hmac-sha256:card-code-fingerprint');
  return createHmac('sha256', key)
    .update(`${canonicalBrand}:${canonicalCurrency}:${normalizedCode}`)
    .digest('hex');
}

export function computeBankAccountHash(bankCode: string, accountNumber: string): string {
  const key = derivedKey('hmac-sha256:bank-account-fingerprint');
  const cleanBank = bankCode.trim();
  const cleanAcct = accountNumber.replace(/\s+/g, '');
  return createHmac('sha256', key).update(`${cleanBank}:${cleanAcct}`).digest('hex');
}

export function maskCardCode(rawCode?: string | null): string | null {
  if (!rawCode) return null;
  const cleaned = rawCode.replace(/[\s-]+/g, '');
  if (cleaned.length <= 4) return '••••';
  return `••••-••••-${cleaned.slice(-4).toUpperCase()}`;
}

export function maskBankAccountNumber(accountNumber: string): string {
  const cleaned = accountNumber.replace(/\s+/g, '');
  if (cleaned.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, cleaned.length - 4))}${cleaned.slice(-4)}`;
}

/**
 * A stored mask is data too: legacy rows can contain a raw identifier or an
 * arbitrary placeholder in this column. Accept only a masked value with a
 * short suffix, never a full account number or an all-placeholder string.
 */
export function isSafeBankAccountMask(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  return /^(?:[•*\- ]+)[A-Za-z0-9]{1,4}$/.test(value.trim());
}

export function safeBankAccountMask(value: unknown): string | null {
  return isSafeBankAccountMask(value) ? value.trim() : null;
}

/**
 * Constant-time hex HMAC signature comparison.
 */
export function verifyBase64SignatureConstantTime(expectedBase64: string, receivedBase64: string): boolean {
  const cleanExpected = expectedBase64.trim();
  const cleanReceived = receivedBase64.trim().replace(/^sha256=/i, '');
  if (!cleanExpected || !cleanReceived || cleanExpected.length !== cleanReceived.length) return false;
  try {
    const a = Buffer.from(cleanExpected, 'base64');
    const b = Buffer.from(cleanReceived, 'base64');
    return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function verifyHexSignatureConstantTime(expectedHex: string, receivedHex: string): boolean {
  const cleanExpected = expectedHex.trim().toLowerCase();
  const cleanReceived = receivedHex.trim().toLowerCase().replace(/^sha(256|512)=/, '');
  if (!cleanExpected || cleanExpected.length !== cleanReceived.length || cleanExpected.length % 2 !== 0) {
    return false;
  }
  try {
    const a = Buffer.from(cleanExpected, 'hex');
    const b = Buffer.from(cleanReceived, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

const FORBIDDEN_CREDENTIAL_KEY_PATTERNS: RegExp[] = [
  /password/i,
  /^login$/i,
  /username/i,
  /credential/i,
  /passcode/i,
  /apple_?id/i,
  /steam_?login/i,
  /amazon_?login/i,
  /account_?login/i,
  /two_?factor/i,
  /otp_?code/i,
  /cookie/i,
  /session_?token/i,
];

/**
 * Hard perimeter enforcement: WMPC NEVER asks for or accepts user third-party
 * account passwords or login credentials (Apple, Amazon, Steam, Google, etc.).
 */
export function assertNoForbiddenAccountCredentials(payload: unknown): void {
  if (!payload || typeof payload !== 'object') return;
  const stack: unknown[] = [payload];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;
    if (Array.isArray(current)) {
      for (const item of current) stack.push(item);
      continue;
    }
    for (const [k, v] of Object.entries(current as Record<string, unknown>)) {
      if (FORBIDDEN_CREDENTIAL_KEY_PATTERNS.some((rx) => rx.test(k))) {
        throw createError(
          400,
          'FORBIDDEN_ACCOUNT_CREDENTIALS',
          'WMPC never collects third-party account logins or passwords. Submit only the gift card details requested.',
        );
      }
      if (v && typeof v === 'object') {
        stack.push(v);
      }
    }
  }
}

const REDACTED_KEYS = new Set([
  'code',
  'cardcode',
  'card_code',
  'claimcode',
  'claim_code',
  'redemptioncode',
  'redemption_code',
  'pin',
  'cardpin',
  'card_pin',
  'encrypted_credentials',
  'encryptedcredentials',
  'encrypted_account_number',
  'encryptedaccountnumber',
  'bank_account_identifier',
  'bankaccountidentifier',
  'bank_account_number',
  'bankaccountnumber',
  'previous_account_number',
  'previousaccountnumber',
  'new_account_number',
  'newaccountnumber',
  'account_number_hash',
  'accountnumberhash',
  'recipient_code',
  'recipientcode',
  'provider_connection',
  'providerconnection',
  'account_number',
  'accountnumber',
  'apikey',
  'api_key',
  'apisecret',
  'api_secret',
  'secretkey',
  'secret_key',
  'webhooksecret',
  'webhook_secret',
  'clientsecret',
  'client_secret',
  'accesstoken',
  'access_token',
  'authorization',
  'password',
  'imagebase64',
  'receiptbase64',
]);

/**
 * Recursively scrub raw gift card codes, PINs, account numbers, API secrets,
 * and tokens before storing in audit logs, status events, webhook payloads,
 * or returning in API responses.
 */
export function sanitizeForAuditAndLogs<T = unknown>(value: T, depth = 0): T {
  if (depth > 8 || value == null) return value;
  if (typeof value === 'string') {
    return value
      .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
      .replace(/\b(sk_live|sk_test)_[A-Za-z0-9]+\b/g, '$1_[REDACTED]') as unknown as T;
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((entry) => sanitizeForAuditAndLogs(entry, depth + 1)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, rawVal] of Object.entries(value as Record<string, unknown>)) {
    const normalized = key.toLowerCase();
    if (REDACTED_KEYS.has(normalized)) {
      if (typeof rawVal === 'string' && rawVal.length > 0) {
        clean[key] =
          normalized.includes('code') && rawVal.length > 4
            ? maskCardCode(rawVal)
            : '[REDACTED]';
      } else {
        clean[key] = '[REDACTED]';
      }
    } else {
      clean[key] = sanitizeForAuditAndLogs(rawVal, depth + 1);
    }
  }
  return clean as T;
}
