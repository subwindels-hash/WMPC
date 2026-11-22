/**
 * Controlled assistant personalization.
 *
 * Three separate things, kept separate on purpose:
 *
 *  1. CONVERSATION CONTEXT (the current thread) — always available, because it
 *     is what makes "under 200k" mean something after "find phones".
 *  2. STATED PREFERENCES ("I'm in Lagos", "my budget is 200k", "prefer verified
 *     vendors") — applied to the session, never inferred from behaviour.
 *  3. PERSISTED PREFERENCES ACROSS SESSIONS — OFF by default and only read when
 *     the user has GRANTED the `ai_personalization` consent record. There is no
 *     implicit profile: no data is read from other accounts, other users'
 *     sessions or private conversations.
 *
 * Everything in this file is pure and unit-testable; the consent read/write
 * goes through the existing consent privacy service so the preference centre
 * and the assistant cannot disagree about what the user allowed.
 */
import { parseDiscoveryFilters, type AvailabilityFilter } from './discoveryIntent.js';

export interface StatedPreferences {
  city?: string;
  maxPrice?: number;
  verifiedOnly?: boolean;
  currency?: string;
  /** Explicit "forget/stop personalising" — always honoured immediately. */
  optOut?: boolean;
}

const REMEMBER_SIGNAL = /\b(?:remember|note|keep in mind|for future|from now on|i(?:'m| am)? (?:based|located)|i (?:live|stay))\b/i;
const OPT_OUT = /\b(?:forget (?:my|all) (?:preferences?|details?)|stop personali[sz]ing|don(?:'t|not) (?:remember|personalise|personalize) (?:me|this)|clear my (?:preferences?|data))\b/i;
const VERIFIED_PREFERENCE = /\b(?:prefer|show me|only|always)\b[^.]{0,20}\bverified\b|\bverified (?:vendors|sellers|providers) only\b/i;
const CURRENCY_PREFERENCE = /\b(?:show|display|price|prices?)\b[^.]{0,20}\b(?:in\s+)?(USD|GBP|EUR|NGN)\b/i;

/**
 * Extract only what the user explicitly stated. A budget mentioned inside a
 * one-off search ("shoes under 20k") is NOT a stored preference; it only
 * becomes one when the sentence asks to remember it.
 */
export function parseStatedPreferences(message: string): StatedPreferences {
  const text = String(message ?? '');
  if (OPT_OUT.test(text)) return { optOut: true };
  const preferences: StatedPreferences = {};
  const remember = REMEMBER_SIGNAL.test(text);
  if (remember) {
    const filters = parseDiscoveryFilters(text);
    if (filters.location?.city) preferences.city = filters.location.city;
    if (filters.maxPrice != null) preferences.maxPrice = filters.maxPrice;
  }
  if (VERIFIED_PREFERENCE.test(text)) preferences.verifiedOnly = true;
  const currency = text.match(CURRENCY_PREFERENCE)?.[1];
  if (currency) preferences.currency = currency.toUpperCase();
  return preferences;
}

/** Is this message ASKING the assistant to remember something (rather than shopping)? */
export function isPreferenceStatement(message: string): boolean {
  const text = String(message ?? '');
  return OPT_OUT.test(text)
    || ((REMEMBER_SIGNAL.test(text) || VERIFIED_PREFERENCE.test(text) || CURRENCY_PREFERENCE.test(text)) && text.trim().split(/\s+/).length <= 18);
}

export function hasPreferences(preferences: StatedPreferences): boolean {
  return Boolean(preferences.city || preferences.maxPrice != null || preferences.verifiedOnly || preferences.currency);
}

export interface PreferenceState {
  clearedPreferences?: Array<'city' | 'maxPrice' | 'verifiedOnly'>;
  city?: string;
  maxPrice?: number;
  minPrice?: number;
  availability?: AvailabilityFilter;
  verifiedOnly?: boolean;
  inStockOnly?: boolean;
  sort?: 'price_asc' | 'rating';
  kind: 'PRODUCT' | 'SERVICE' | 'PROVIDER';
  query: string;
}

/**
 * Apply stored preferences as DEFAULTS. Anything the user says in the current
 * message always wins — a preference must never override an explicit request.
 */
export function applyPreferences<T extends PreferenceState>(state: T, preferences: StatedPreferences | null | undefined, options: { consentGranted: boolean; sessionScoped?: boolean } = { consentGranted: false }): T {
  if (!preferences || !hasPreferences(preferences)) return state;
  // Session-scoped preferences (stated in this thread) are allowed without a
  // stored consent; anything presented as remembered across sessions is not.
  if (options.sessionScoped === false && !options.consentGranted) return state;
  const next = { ...state };
  if (preferences.city && !next.city && !next.clearedPreferences?.includes('city')) next.city = preferences.city;
  if (preferences.maxPrice != null && next.maxPrice == null && next.minPrice == null && !next.clearedPreferences?.includes('maxPrice')) next.maxPrice = preferences.maxPrice;
  if (preferences.verifiedOnly && next.verifiedOnly == null && !next.clearedPreferences?.includes('verifiedOnly')) next.verifiedOnly = true;
  return next;
}

/** Consent record shape the personalization gate accepts. */
export interface ConsentLike { status?: string | null; expires_at?: Date | string | null }

export function personalizationAllowed(record: ConsentLike | null | undefined, now: Date = new Date()): boolean {
  if (!record || record.status !== 'GRANTED') return false;
  if (!record.expires_at) return true;
  const expiry = record.expires_at instanceof Date ? record.expires_at : new Date(record.expires_at);
  return !Number.isFinite(expiry.getTime()) ? false : expiry > now;
}

/**
 * What a personalization read may NEVER do: reach across accounts, or attach a
 * preference to a session that is not the caller's own.
 */
export function personalizationScopeError(actorUserId: number, targetUserId: number): string | null {
  return actorUserId === targetUserId ? null : 'Personalization is limited to the signed-in account.';
}
