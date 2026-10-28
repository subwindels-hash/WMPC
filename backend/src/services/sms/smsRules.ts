import { createError } from '../../middleware/errorHandler.js';

export type SmsMessageType = 'TRANSACTIONAL' | 'PROMOTIONAL' | 'OTP';

// GSM 03.38 default and extension alphabets. Extension characters consume an
// escape septet as well as their own; a surrogate pair consumes two UCS-2 units.
const GSM_BASIC = new Set(Array.from('@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà'));
const GSM_EXTENSION = new Set(Array.from('\f^{}\\[~]|€'));

function packedSegments(lengths: number[], capacity: number): number {
  let segments = 1;
  let used = 0;
  for (const length of lengths) {
    // Never split an escape pair or Unicode surrogate pair across segments.
    if (used + length > capacity) { segments += 1; used = 0; }
    used += length;
  }
  return segments;
}

export function calculateSmsSegments(body: string): { encoding: 'GSM-7' | 'UCS-2'; units: number; segments: number; singleLimit: number; concatenatedLimit: number } {
  if (!body || body.length > 1600 || body.trim().length === 0) {
    throw createError(400, 'SMS_INVALID_BODY', 'Message must contain 1–1600 characters');
  }
  const chars = Array.from(body);
  if (chars.some((char) => { const n = char.codePointAt(0)!; return n >= 0xd800 && n <= 0xdfff; })) {
    throw createError(400, 'SMS_INVALID_BODY', 'Message contains an invalid Unicode character');
  }
  const gsm = chars.every((char) => GSM_BASIC.has(char) || GSM_EXTENSION.has(char));
  const lengths = chars.map((char) => gsm ? (GSM_EXTENSION.has(char) ? 2 : 1) : char.length);
  const units = lengths.reduce((sum, length) => sum + length, 0);
  const singleLimit = gsm ? 160 : 70;
  const concatenatedLimit = gsm ? 153 : 67;
  return {
    encoding: gsm ? 'GSM-7' : 'UCS-2', units,
    segments: units <= singleLimit ? 1 : packedSegments(lengths, concatenatedLimit),
    singleLimit, concatenatedLimit,
  };
}

/** Accept Nigerian mobile E.164, international digits or domestic form. No network is inferred. */
export function normalizeNigerianMobile(value: string): string {
  const clean = String(value ?? '').trim().replace(/[\s().-]/g, '');
  const match = /^(?:\+234|234|0)([789]\d{9})$/.exec(clean);
  if (!match) throw createError(400, 'SMS_INVALID_RECIPIENT', 'Every recipient must be a Nigerian mobile number in 0… or +234… format');
  return `+234${match[1]}`;
}

export function normalizeRecipients(values: string[], max = 500): { recipients: string[]; duplicates: number } {
  if (!Array.isArray(values) || values.length === 0 || values.length > max) {
    throw createError(400, 'SMS_RECIPIENT_LIMIT', `Provide between 1 and ${max} recipients`);
  }
  const normalized = values.map(normalizeNigerianMobile);
  const recipients = [...new Set(normalized)].sort();
  return { recipients, duplicates: normalized.length - recipients.length };
}

export function normalizeSenderName(value: string): string {
  const name = String(value ?? '').trim();
  // Alpha-numeric sender IDs are limited to 11 chars; explicit provider approval
  // remains mandatory. Digits alone are not a valid branded alphanumeric ID.
  if (!/^[A-Za-z0-9 ]{1,11}$/.test(name) || !/[A-Za-z]/.test(name)) {
    throw createError(400, 'SMS_INVALID_SENDER', 'Sender ID must be 1–11 letters, digits or spaces and contain a letter');
  }
  return name;
}

export function assertIdempotencyKey(value: string): string {
  const key = String(value ?? '').trim();
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(key)) {
    throw createError(400, 'SMS_IDEMPOTENCY_REQUIRED', 'Idempotency-Key must be 8–128 URL-safe characters');
  }
  return key;
}

/** 08:00 inclusive–20:00 exclusive, West Africa Time (UTC+01:00). */
export function isPromotionalWindow(now: Date): boolean {
  const hour = new Date(now.getTime() + 60 * 60 * 1000).getUTCHours();
  return hour >= 8 && hour < 20;
}

export function selectPriceRule<T extends { user_id: number | null; min_monthly_segments: number; id: number }>(rules: T[], userId: number, usedSegments: number): T | undefined {
  return rules.filter((rule) => (rule.user_id === null || rule.user_id === userId) && rule.min_monthly_segments <= usedSegments)
    .sort((a, b) => Number(b.user_id === userId) - Number(a.user_id === userId)
      || b.min_monthly_segments - a.min_monthly_segments || b.id - a.id)[0];
}

export type SmsOutcome = 'ACCEPTED' | 'SENT' | 'DELIVERED' | 'FAILED' | 'REJECTED' | 'UNKNOWN';
export function canApplyPolledStatus(current: string, next: SmsOutcome): boolean {
  if (['DELIVERED', 'FAILED', 'REJECTED'].includes(current)) return false;
  if (current === 'SENT' && next === 'ACCEPTED') return false;
  return ['ACCEPTED', 'SENT', 'UNKNOWN'].includes(current) && ['ACCEPTED', 'SENT', 'DELIVERED', 'FAILED'].includes(next);
}
