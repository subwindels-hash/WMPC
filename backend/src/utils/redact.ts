// ============================================================
// WMPC — log redaction.
//
// The platform sells data masking as a feature: `dataGovernance.service.ts`
// exposes `maskField` so merchants can mask personal data in their own
// exports and catalogs. It was never applied to the platform's own output.
//
// Phase 9 classified 120 tables of personal data and built erasure around
// them. None of that helps if an email address, a phone number or a
// one-time code is printed to stdout, where it is copied into whatever log
// aggregator the deployment uses, retained on a schedule nobody classified,
// and readable by anyone with log access. Logs are a data store; this module
// is what keeps them from becoming an unclassified one.
//
// The masking primitives live here, in a module with no database import, so
// the logging path never pulls in a Prisma client. `dataGovernance.service`
// re-exports them, so there is exactly one implementation and its existing
// public API is unchanged.
// ============================================================

import { createHash } from 'crypto';

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Mask a value. Extracted verbatim from `dataGovernance.service.maskField`
 * so both the merchant-facing feature and the platform's own logs are
 * redacted by the same code.
 */
export function maskValue(value: string, maskingType: string, pattern?: string): string {
  switch (maskingType) {
    case 'full': return '*'.repeat(value.length);
    case 'partial': {
      if (value.length <= 4) return '*'.repeat(value.length);
      return value.slice(0, 2) + '*'.repeat(value.length - 4) + value.slice(-2);
    }
    case 'hash':
      return `sha256_${sha256Hex(value).slice(0, 32)}`;
    case 'email': {
      const [name, domain] = value.includes('@') ? value.split('@') : [value, ''];
      if (!domain) return maskValue(value, 'partial');
      return `${name.slice(0, 2)}${'*'.repeat(Math.max(2, name.length - 2))}@${domain}`;
    }
    case 'phone': {
      const digits = value.replace(/\D/g, '');
      return digits.length > 4 ? `${'*'.repeat(digits.length - 4)}${digits.slice(-4)}` : '*'.repeat(digits.length);
    }
    default: return pattern ? pattern.replace('{value}', value.slice(-4)) : value;
  }
}

/** An email address, safe to log. The domain is kept: it is operationally
 *  useful (deliverability per provider) and is not personal on its own. */
export function maskEmail(value: string | null | undefined): string {
  if (!value) return '<none>';
  return maskValue(value, 'email');
}

/** A phone number, safe to log — last four digits only. */
export function maskPhone(value: string | null | undefined): string {
  if (!value) return '<none>';
  return maskValue(value, 'phone');
}

/**
 * A stable, non-reversible handle for correlating log lines about the same
 * person without naming them. Use when an id is not available.
 */
export function pseudonym(value: string): string {
  return `anon_${sha256Hex(value).slice(0, 12)}`;
}

/**
 * Keys whose values must never reach a log line, whatever the shape of the
 * object carrying them.
 */
const SECRET_KEYS = [
  'password', 'pass', 'secret', 'token', 'accesstoken', 'refreshtoken', 'apikey', 'api_key',
  'authorization', 'auth', 'cookie', 'session', 'otp', 'code', 'pin', 'cvv', 'card', 'cardnumber',
  'pan', 'privatekey', 'private_key', 'signature', 'bvn', 'nin', 'ssn', 'accountnumber',
  'account_number',
];

const PERSONAL_KEYS: Record<string, 'email' | 'phone' | 'partial'> = {
  email: 'email',
  to: 'email',
  from: 'email',
  recipient: 'email',
  phone: 'phone',
  msisdn: 'phone',
  mobile: 'phone',
  first_name: 'partial',
  last_name: 'partial',
  full_name: 'partial',
  name: 'partial',
  address: 'partial',
  ip_address: 'partial',
};

/** Free-text patterns, for message bodies where keys give no hint. */
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const LONG_DIGITS = /\b\d{7,}\b/g;

/**
 * Credentials embedded in free text.
 *
 * `SECRET_KEYS` only reaches values held under a key in an object. The thing
 * a failed provider call actually produces is a *string*:
 *
 *   POST https://sms.example/send failed with Bearer eyJhbGciOiJIUzI1NiJ9...
 *   getaddrinfo ENOTFOUND api.vendor.test/v1/send?api_key=sk_live_9f3c...
 *
 * `redactText` masked the recipient in those messages and printed the
 * credential beside it, so the primitive that phase 11 introduced to stop
 * leaks was itself leaking the highest-value field in the line. Every
 * `redactError` call site inherited it.
 *
 * Ordered most specific first; each replacement keeps the label so a log
 * reader can still tell WHICH credential failed.
 */
const CREDENTIAL_PATTERNS: Array<[RegExp, string]> = [
  // Authorization header values, however they were stringified.
  [/\b(Bearer|Basic|Token|ApiKey)\s+[A-Za-z0-9._~+/=-]{8,}/gi, '$1 [redacted]'],
  // Query-string and form credentials.
  [/\b(api[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|client[_-]?secret|secret|password|passwd|signature|sig|token|auth)=([^&\s"'`]{4,})/gi, '$1=[redacted]'],
  // JSON/JS object literals inside a message string. The closing quote is
  // optional: log lines are truncated mid-object all the time, and an
  // unterminated value is still a credential.
  [/(["']?(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|password|token|authorization)["']?\s*[:=]\s*["'])([^"']{4,})(["']|$)/gi, '$1[redacted]$3'],
  // JWTs, which appear bare in provider errors and callback URLs.
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}/g, '[redacted-jwt]'],
  // Vendor-prefixed keys that are recognisable on their own.
  [/\b(sk|pk|rk)_(live|test)_[A-Za-z0-9]{6,}/g, '$1_$2_[redacted]'],
  [/\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}/g, '$1_[redacted]'],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}/g, 'xox?-[redacted]'],
  [/\bAKIA[0-9A-Z]{16}\b/g, 'AKIA[redacted]'],
  [/\bFLWSECK_[A-Za-z0-9-]{6,}/g, 'FLWSECK_[redacted]'],
  [/-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/g, '[redacted-private-key]'],
];

export function redactText(value: string): string {
  let output = value;
  // Credentials first: masking digits or emails inside a token would leave a
  // partially-mangled secret that is still usable and no longer matchable.
  for (const [pattern, replacement] of CREDENTIAL_PATTERNS) {
    output = output.replace(pattern, replacement);
  }
  return output
    .replace(EMAIL_PATTERN, (match) => maskValue(match, 'email'))
    .replace(LONG_DIGITS, (match) => maskValue(match, 'phone'));
}

/**
 * Make an arbitrary value safe to log.
 *
 * Provider SDK errors are the reason this takes `unknown` rather than a
 * string: a failed send often rejects with an object carrying the full
 * envelope — recipient, subject, sometimes the body — and
 * `console.error('send failed:', error)` prints all of it. Logging
 * `error.message` alone is not enough either, since providers put the
 * recipient in the message.
 */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[depth-limited]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Error) {
    // Deliberately no stack: stacks routinely embed interpolated arguments.
    return { name: value.name, message: redactText(value.message) };
  }
  if (Array.isArray(value)) return value.map((entry) => redact(entry, depth + 1));
  if (typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      const lower = key.toLowerCase().replace(/[^a-z_]/g, '');
      if (SECRET_KEYS.includes(lower)) {
        output[key] = '[redacted]';
        continue;
      }
      const personal = PERSONAL_KEYS[lower];
      if (personal && typeof entry === 'string') {
        output[key] = maskValue(entry, personal);
        continue;
      }
      output[key] = redact(entry, depth + 1);
    }
    return output;
  }
  return '[unloggable]';
}

/** Convenience for the common `catch (error)` log site. */
export function redactError(error: unknown): string {
  const redacted = redact(error);
  if (typeof redacted === 'string') return redacted;
  if (redacted && typeof redacted === 'object' && 'message' in redacted) {
    return String((redacted as { message: unknown }).message);
  }
  return JSON.stringify(redacted);
}
