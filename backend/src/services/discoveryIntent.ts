/**
 * Professional-services discovery — deterministic query intelligence.
 *
 * Pure functions only (no database, no network) so the behaviour that decides
 * WHAT a shopper is looking for and HOW results are ranked is unit-testable and
 * identical on every surface:
 *
 *   web search bar → GET /search            (extended, same URL contract)
 *   mobile search  → GET /search            (same contract)
 *   AI assistant   → services through the same discovery service
 *
 * The taxonomy mirrors `mobile/src/constants/serviceCategories.ts` (the
 * storefront's service taxonomy) so a listing posted from mobile is found by
 * the same category name on web. Service listings are catalogue products with
 * `product_type = SERVICE` and the category slug in `tags` — there is no second
 * marketplace and no separate search index to keep in sync.
 */

import { expandSymbolAbbreviations } from './searchAlias.service.js';

export type DiscoveryEntityType = 'PRODUCT' | 'SERVICE' | 'PROVIDER';
export type DiscoveryIntent = 'PRODUCT' | 'SERVICE' | 'PROVIDER' | 'MIXED';
export type DiscoverySort = 'relevance' | 'rating' | 'price_asc' | 'price_desc' | 'distance' | 'availability' | 'newest';
export type AvailabilityFilter = 'today' | 'tomorrow' | 'weekend' | 'week' | 'any';

export interface ServiceCategoryDef {
  slug: string;
  name: string;
  /** Catalogue category slug used when a listing is posted. */
  catalogSlug: string;
  keywords: string[];
}

/** Shared service taxonomy (kept in sync with the mobile storefront). */
export const SERVICE_CATEGORIES: ServiceCategoryDef[] = [
  { slug: 'repairs', name: 'Repairs & maintenance', catalogSlug: 'services-repairs', keywords: ['repair', 'repairer', 'technician', 'servicing', 'maintenance', 'fix'] },
  { slug: 'home-services', name: 'Home & property', catalogSlug: 'services-home', keywords: ['home', 'house', 'property', 'plumbing', 'plumber', 'electrical', 'electrician', 'cleaning', 'cleaner', 'moving', 'painter', 'carpenter'] },
  { slug: 'tech-digital', name: 'Tech & digital', catalogSlug: 'services-tech', keywords: ['digital', 'tech', 'software', 'design', 'designer', 'developer', 'web', 'website', 'it support', 'cctv', 'photography', 'photographer'] },
  { slug: 'business-legal', name: 'Business & legal', catalogSlug: 'services-business', keywords: ['business', 'legal', 'lawyer', 'accounting', 'accountant', 'cac', 'registration', 'tax', 'consulting'] },
  { slug: 'beauty-wellness', name: 'Beauty & wellness', catalogSlug: 'services-beauty', keywords: ['beauty', 'wellness', 'makeup', 'hairdresser', 'barber', 'spa', 'massage', 'fitness', 'trainer'] },
  { slug: 'events-catering', name: 'Events & catering', catalogSlug: 'services-events', keywords: ['event', 'catering', 'caterer', 'decor', 'dj', 'planner', 'wedding', 'photographer'] },
  { slug: 'education', name: 'Education & tutoring', catalogSlug: 'services-education', keywords: ['education', 'tutor', 'teacher', 'lesson', 'coaching', 'training', 'school'] },
  { slug: 'health-care', name: 'Health & care', catalogSlug: 'services-health', keywords: ['health', 'care', 'nurse', 'caregiver', 'therapy', 'physiotherapy', 'clinic'] },
  { slug: 'logistics', name: 'Logistics & delivery', catalogSlug: 'services-logistics', keywords: ['logistics', 'delivery', 'courier', 'movers', 'moving', 'relocation', 'dispatch', 'haulage'] },
  { slug: 'construction', name: 'Construction & trades', catalogSlug: 'services-construction', keywords: ['construction', 'builder', 'mason', 'welder', 'tiler', 'bricklayer', 'surveyor', 'architect'] },
  { slug: 'private-security-hire', name: 'Private Security Hire', catalogSlug: 'services-private-security', keywords: ['security', 'guard', 'bodyguard', 'close protection', 'bouncer', 'event security', 'patrol', 'executive protection', 'site security'] },
  { slug: 'other-services', name: 'Other services', catalogSlug: 'services-other', keywords: ['service', 'services', 'provider', 'freelancer'] },
];

/** Consumer wording → the terms the catalogue and provider skills actually use. */
export const SERVICE_SYNONYMS: Record<string, string[]> = {
  developer: ['web developer', 'software developer', 'programmer', 'website developer', 'engineer', 'web design', 'web development'],
  designer: ['graphic designer', 'brand designer', 'logo designer', 'ui designer', 'ux designer', 'graphic design'],
  plumber: ['plumbing', 'pipe fitter', 'leak repair'],
  electrician: ['electrical', 'wiring', 'electric'],
  cleaner: ['cleaning', 'home cleaning', 'deep clean', 'janitorial', 'housekeeping'],
  photographer: ['photography', 'photo shoot', 'event photography', 'videographer'],
  repair: ['technician', 'fix', 'maintenance', 'servicing'],
  tutor: ['teacher', 'coach', 'instructor', 'lesson', 'home lesson'],
  lawyer: ['legal', 'solicitor', 'attorney', 'barrister'],
  accountant: ['accounting', 'bookkeeping', 'tax', 'audit'],
  caterer: ['catering', 'food service', 'chef'],
  mover: ['moving', 'relocation', 'packers', 'dispatch'],
  barber: ['haircut', 'grooming', 'hairdresser', 'stylist'],
  makeup: ['makeup artist', 'mua', 'beauty'],
  architect: ['building design', 'structural', 'surveyor'],
  bodyguard: ['personal protection', 'close protection', 'executive protection', 'security guard'],
  guard: ['security guard', 'security personnel', 'gateman', 'watchman', 'patrol'],
  bouncer: ['event security', 'door security', 'event guard'],
  'graphic designer': ['graphic design', 'designer'],
  'website': ['web', 'web design', 'web development', 'web developer'],
  'laptop': ['computer', 'pc'],
  'ac': ['air conditioner', 'aircon', 'air conditioning', 'cooling'],
  'fridge': ['refrigerator', 'freezer'],
};

/** Multi-word provider-type signals. */
const PROVIDER_SIGNALS = /\b(freelancer|freelancers|agency|agencies|company|companies|business|businesses|vendor|vendors|provider|providers|professional|professionals|expert|experts|specialist|specialists)\b/i;
const SERVICE_SIGNALS = /\b(service|services|hire|hiring|book|booking|appointment|consult(ing|ant|ation)?|available|availability|quote|near me|repair(s|ing)?|install(ation|ing)?|clean(ing|er)?|design(er|ing)?|develop(er|ment)?|plumb(er|ing)?|electrician|photo(graphy|grapher)?|tutor(ing|s)?|teach(ing|er)?|lessons?|lawyer|legal|account(ant|ing)?|cater(er|ing)?|makeup|barber|mechanic|technician|builder|surveyor|architect)\b/i;
const BOOKING_SIGNALS = /\b(book|booking|appointment|consultation|consult|schedule|reserve|session)\b/i;
const COMPARISON_SIGNALS = /\b(compare|comparison|price list|prices|price range|how much|cheapest|affordable|budget)\b/i;
const PRODUCT_SIGNALS = /\b(buy|purchase|order now|product|products|shopping|in stock|cart)\b/i;

const KNOWN_CITIES = [
  'abuja', 'lagos', 'port harcourt', 'kano', 'ibadan', 'benin city', 'kaduna', 'enugu',
  'aba', 'jos', 'ilorin', 'uyo', 'onitsha', 'owerri', 'calabar', 'maiduguri', 'akure',
  'abeokuta', 'warri', 'asaba', 'makurdi', 'lokoja', 'minna', 'sokoto', 'katsina',
];

export const DISCOVERY_STOPWORDS = new Set([
  'a', 'an', 'the', 'for', 'in', 'near', 'me', 'my', 'i', 'to', 'of', 'and', 'or', 'with',
  'find', 'search', 'show', 'list', 'browse', 'all', 'some', 'any', 'best', 'good', 'top',
  'cheap', 'affordable', 'available', 'service', 'services', 'provider', 'providers',
  'professional', 'professionals', 'expert', 'experts', 'specialist', 'specialists',
  'vendor', 'vendors', 'business', 'businesses', 'company', 'companies', 'freelancer',
  'freelancers', 'agency', 'agencies', 'hire', 'hiring', 'book', 'booking', 'need', 'want',
  'looking', 'look', 'please', 'who', 'that', 'can', 'do', 'does', 'wmpc', 'on', 'this',
  'weekend', 'today', 'tomorrow', 'week', 'nearby', 'around', 'within', 'budget', 'price',
  'prices', 'compare', 'comparison', 'under', 'below', 'over', 'above', 'less', 'than',
  'more', 'from', 'up', 'at', 'home', 'online', 'remote', 'verified', 'vetted', 'rated',
]);

export function normalizeText(value: string): string {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9₦+]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function tokenize(value: string): string[] {
  return normalizeText(value).split(' ').filter(Boolean);
}

export function meaningfulTokens(value: string): string[] {
  // Symbol abbreviations ("T&C", "tnc", "tos") are expanded before tokenising.
  // Their raw tokens are single letters, which the length filter below drops —
  // which is exactly why "T&C" used to reach the assistant as an EMPTY query and
  // get answered with "what products are you looking for?".
  return tokenize(expandSymbolAbbreviations(value)).filter((token) => token.length > 1 && !DISCOVERY_STOPWORDS.has(token));
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const row = [i];
    for (let j = 1; j <= n; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[n];
}

function vocabulary(): string[] {
  const words = new Set<string>();
  for (const category of SERVICE_CATEGORIES) {
    for (const keyword of category.keywords) words.add(keyword);
    words.add(category.slug.replace(/-/g, ' '));
  }
  for (const [term, synonyms] of Object.entries(SERVICE_SYNONYMS)) {
    words.add(term);
    synonyms.forEach((synonym) => words.add(synonym));
  }
  return [...words];
}

let cachedVocabulary: string[] | null = null;
function getVocabulary(): string[] {
  if (!cachedVocabulary) cachedVocabulary = vocabulary();
  return cachedVocabulary;
}

/**
 * Typo tolerance for the whole-word case only ("plumer" → "plumber").
 * Prefix matching inside the SQL layer handles partial words; this catches the
 * misspellings a LIKE query can never match.
 */
export function correctToken(token: string, dictionary: string[] = getVocabulary()): { corrected: string | null; distance: number } {
  if (token.length < 4) return { corrected: null, distance: 0 };
  let best: { corrected: string | null; distance: number } = { corrected: null, distance: Number.POSITIVE_INFINITY };
  // Two edits are only credible on a long word that starts with the same
  // letter ("prodcuts" → "products"). Allowing distance 2 on a seven-letter
  // word silently rewrote ordinary English into catalogue terms:
  // "meaning" → "cleaning", "morning" → "moving". That is how non-shopping
  // messages became service searches.
  const tolerance = token.length >= 8 ? 2 : 1;
  for (const term of dictionary) {
    if (term === token) return { corrected: null, distance: 0 };
    if (term[0] !== token[0]) continue;
    const distance = levenshtein(token, term);
    if (distance < best.distance) best = { corrected: distance <= tolerance ? term : null, distance };
    if (best.distance === 1 && tolerance === 1) break;
  }
  if (!best.corrected || best.distance > tolerance) return { corrected: null, distance: best.distance };
  return best;
}

export interface ExpandedQuery {
  raw: string;
  tokens: string[];
  expandedTokens: string[];
  categories: string[];
  corrections: Array<{ from: string; to: string }>;
}

/** Tokens → corrected tokens + category slugs + synonym expansion, all deterministic. */
export function expandQuery(raw: string): ExpandedQuery {
  const tokens = meaningfulTokens(raw);
  const corrections: Array<{ from: string; to: string }> = [];
  const expanded = new Set<string>();
  const categories = new Set<string>();
  const dictionary = getVocabulary();

  for (const token of tokens) {
    const working = [token];
    // Stem-aware correction: "tutoring" should match the dictionary "tutor"
    // before the generic typo pass runs.
    const prefixTerm = token.length >= 5 ? dictionary.find((term) => term.length >= 4 && token.startsWith(term)) : undefined;
    const { corrected: typoFix } = correctToken(token, dictionary);
    const corrected = prefixTerm ?? typoFix;
    if (corrected) {
      corrections.push({ from: token, to: corrected });
      working.push(corrected);
    }
    for (const word of working) {
      expanded.add(word);
      const stemMatches = (term: string) => term === word || (term.length >= 4 && word.startsWith(term)) || (word.length >= 4 && term.startsWith(word));
      for (const [term, synonyms] of Object.entries(SERVICE_SYNONYMS)) {
        if (!stemMatches(term)) continue;
        expanded.add(term);
        for (const synonym of synonyms) {
          // Multi-word synonyms contribute only meaningful parts ("it support"
          // must not add the 2-letter "it", which would match every title).
          synonym.split(' ').filter((part) => part.length >= 3).forEach((part) => expanded.add(part));
        }
      }
      for (const category of SERVICE_CATEGORIES) {
        if (category.slug === word || category.slug.replace(/-/g, ' ') === word) categories.add(category.slug);
        if (category.keywords.some(stemMatches)) categories.add(category.slug);
      }
    }
  }
  // Multi-word synonym terms ("graphic designer") match the whole normalised query.
  const normalised = normalizeText(raw);
  for (const [term, synonyms] of Object.entries(SERVICE_SYNONYMS)) {
    if (term.includes(' ') && normalised.includes(term)) {
      synonyms.forEach((synonym) => synonym.split(' ').forEach((part) => expanded.add(part)));
      term.split(' ').forEach((part) => expanded.add(part));
    }
    for (const synonym of synonyms) {
      if (synonym.includes(' ') && normalised.includes(synonym)) {
        synonym.split(' ').forEach((part) => expanded.add(part));
        term.split(' ').forEach((part) => expanded.add(part));
      }
    }
  }
  return { raw, tokens, expandedTokens: [...expanded], categories: [...categories], corrections };
}

export interface DiscoveryIntentResult {
  intent: DiscoveryIntent;
  confidence: number;
  wantsComparison: boolean;
  wantsBooking: boolean;
  wantsProvider: boolean;
  signals: string[];
}

/** Decide whether a free-text query is about products, services, providers, or all. */
export function detectDiscoveryIntent(raw: string): DiscoveryIntentResult {
  const text = ` ${normalizeText(raw)} `;
  const expanded = expandQuery(raw);
  const signals: string[] = [];
  const providerish = PROVIDER_SIGNALS.test(text);
  const serviceish = SERVICE_SIGNALS.test(text) || expanded.categories.length > 0;
  const productish = PRODUCT_SIGNALS.test(text);
  const wantsBooking = BOOKING_SIGNALS.test(text);
  const wantsComparison = COMPARISON_SIGNALS.test(text);

  if (providerish) signals.push('provider-wording');
  if (serviceish) signals.push('service-wording');
  if (productish) signals.push('product-wording');
  if (wantsBooking) signals.push('booking-wording');
  if (wantsComparison) signals.push('comparison-wording');

  if (providerish && !serviceish && !productish) {
    return { intent: 'PROVIDER', confidence: 0.86, wantsComparison, wantsBooking, wantsProvider: true, signals };
  }
  if (providerish && serviceish) {
    return { intent: 'MIXED', confidence: 0.8, wantsComparison, wantsBooking, wantsProvider: true, signals };
  }
  if (serviceish) {
    return { intent: 'SERVICE', confidence: productish ? 0.6 : 0.84, wantsComparison, wantsBooking, wantsProvider: false, signals };
  }
  if (productish) {
    return { intent: 'PRODUCT', confidence: 0.9, wantsComparison, wantsBooking, wantsProvider: false, signals };
  }
  // No explicit entity wording: mixed discovery (products + services + providers),
  // which is exactly what the single main search bar must return.
  return { intent: 'MIXED', confidence: 0.5, wantsComparison, wantsBooking, wantsProvider: false, signals };
}

export interface ParsedDiscoveryFilters {
  minPrice?: number;
  maxPrice?: number;
  affordable: boolean;
  location: { country?: string; state?: string; city?: string; nearMe: boolean };
  availability: AvailabilityFilter;
  minRating?: number;
  verifiedOnly: boolean;
  deliveryMode?: 'REMOTE' | 'ONSITE' | 'HYBRID';
  providerKind?: 'FREELANCER' | 'BUSINESS' | 'AGENCY';
  serviceCategory?: string;
  wantsBooking: boolean;
  wantsComparison: boolean;
}

function parseMoney(raw: string): number | null {
  const match = raw.match(/(\d[\d,.]*)\s*(k|m|thousand|million)?/i);
  if (!match) return null;
  const base = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(base)) return null;
  const unit = (match[2] ?? '').toLowerCase();
  if (unit === 'k' || unit === 'thousand') return base * 1000;
  if (unit === 'm' || unit === 'million') return base * 1_000_000;
  return base;
}

/**
 * Extract filters from natural wording so the same query text powers the URL
 * filters, the mobile chips and AI grounding — one parser, one truth.
 */
export function parseDiscoveryFilters(raw: string, now: Date = new Date()): ParsedDiscoveryFilters {
  const text = normalizeText(raw);
  // Money keeps its thousands separators: normalising "150,000" to "150 000"
  // would silently turn a ₦150,000 budget into ₦150.
  const moneyText = String(raw ?? '').toLowerCase().replace(/\s+/g, ' ');
  const filters: ParsedDiscoveryFilters = {
    affordable: /\b(affordable|cheap|budget|low cost|low-cost|inexpensive)\b/.test(text),
    location: { nearMe: /\bnear me\b|\bnearby\b|\baround me\b/.test(text) },
    availability: 'any',
    verifiedOnly: /\b(verified|vetted|accredited|certified)\b/.test(text),
    wantsBooking: BOOKING_SIGNALS.test(text),
    wantsComparison: COMPARISON_SIGNALS.test(text),
  };

  const maxMatch = moneyText.match(/\b(?:under|below|less than|up to|max|maximum|not more than)\s*(?:₦|ngn)?\s*([\d,.]+\s*(?:k|m|thousand|million)?)/);
  if (maxMatch) {
    const value = parseMoney(maxMatch[1]);
    if (value != null) filters.maxPrice = value;
  }
  // Budget phrasing that carries no comparison word: "a budget of 200k",
  // "I can spend ₦75,000", "200k budget", "around 120k". Without this the
  // amount stayed inside the query text ("200k laptop") and the price limit
  // silently disappeared from the structured search.
  if (filters.maxPrice == null) {
    const explicitBudget = moneyText.match(/\b(?:budget|spend|spending|afford)\b\s*(?:of|is|it|at|to|up to|max(?:imum)?)?\s*(?:₦|ngn)?\s*([\d,.]+\s*(?:k|m|thousand|million)?)(?!\s*(?:am|pm|:|o.?clock|gb|kg|mm|cm|inch|size))/);
    // Soft estimators only count with a currency marker or a k/m unit, so
    // "around 3 stars" or "about 5 items" cannot become a price ceiling.
    const softBudget = moneyText.match(/\b(?:around|about|approximately|roughly)\s*(₦|ngn)\s*([\d,.]+\s*(?:k|m|thousand|million)?)/)
      ?? moneyText.match(/\b(?:around|about|approximately|roughly)\s*([\d,.]+\s*(?:k|m|thousand|million))\b/);
    const trailingBudget = moneyText.match(/(?:₦|ngn)?\s*\b([\d,.]+\s*(?:k|m|thousand|million)?)\b\s*(?:budget|max(?:imum)?|limit)\b/);
    const raw = explicitBudget?.[1] ?? softBudget?.[2] ?? softBudget?.[1] ?? trailingBudget?.[1] ?? '';
    const value = parseMoney(raw);
    if (value != null) filters.maxPrice = value;
  }
  const minMatch = moneyText.match(/\b(?:above|over|more than|from|at least|min|minimum)\s*(?:₦|ngn)?\s*([\d,.]+\s*(?:k|m|thousand|million)?)/);
  if (minMatch) {
    const value = parseMoney(minMatch[1]);
    if (value != null) filters.minPrice = value;
  }
  const barePrice = moneyText.match(/₦\s*([\d,.]+\s*(?:k|m|thousand|million)?)/);
  if (barePrice && filters.minPrice == null && filters.maxPrice == null) {
    const value = parseMoney(barePrice[1]);
    if (value != null) filters.maxPrice = value;
  }

  const ratingMatch = text.match(/\b([3-5])(?:\.\d)?\s*(?:\+|plus)?\s*(?:star|stars|rating|rated)\b/);
  if (ratingMatch) filters.minRating = Number(ratingMatch[1]);
  if (/\btop rated\b|\bbest rated\b|\bhighest rated\b/.test(text)) filters.minRating = Math.max(filters.minRating ?? 0, 4);

  if (/\b(remote|online|virtual|from anywhere)\b/.test(text)) filters.deliveryMode = 'REMOTE';
  else if (/\b(onsite|on site|on-site|at home|home visit|in person)\b/.test(text)) filters.deliveryMode = 'ONSITE';
  else if (/\bhybrid\b/.test(text)) filters.deliveryMode = 'HYBRID';

  if (/\b(freelancer|freelancers|freelance|individual|independent)\b/.test(text)) filters.providerKind = 'FREELANCER';
  else if (/\bagency|agencies\b/.test(text)) filters.providerKind = 'AGENCY';
  else if (/\b(company|companies|registered business)\b/.test(text)) filters.providerKind = 'BUSINESS';

  if (/\btoday\b|\bnow\b|\bavailable today\b/.test(text)) filters.availability = 'today';
  else if (/\btomorrow\b/.test(text)) filters.availability = 'tomorrow';
  else if (/\b(this weekend|weekend|saturday|sunday)\b/.test(text)) filters.availability = 'weekend';
  else if (/\b(this week|next week|weekday|weekdays|monday|tuesday|wednesday|thursday|friday)\b/.test(text)) filters.availability = 'week';

  const inMatch = text.match(/\b(?:in|at|around|within|near)\s+([a-z ]{2,30}?)(?:\s+(?:area|city|state|region))?(?:$|\s+(?:for|with|who|that|available|now|today|this)\b)/);
  const cityCandidate = inMatch?.[1]?.trim();
  const knownCity = KNOWN_CITIES.find((city) => city === cityCandidate || (cityCandidate ? cityCandidate.includes(city) : false))
    ?? KNOWN_CITIES.find((city) => text.includes(city));
  if (knownCity) {
    filters.location.city = knownCity.replace(/\b\w/g, (char) => char.toUpperCase());
    filters.location.nearMe = filters.location.nearMe || /\bnear me\b/.test(text);
  }

  const categoryMatch = SERVICE_CATEGORIES.find((category) => text.includes(category.slug.replace(/-/g, ' ')) || category.keywords.some((keyword) => text.includes(keyword)));
  if (categoryMatch) filters.serviceCategory = categoryMatch.slug;

  void now; // kept for future date-relative parsing (deterministic tests pass a fixed clock)
  return filters;
}

// ---------------------------------------------------------------------------
// Availability
// ---------------------------------------------------------------------------

export interface ServiceSchedule {
  days?: number[]; // 0=Sunday … 6=Saturday
  slots?: string[]; // ["09:00", …]
  timezone?: string;
  weekends?: boolean;
}

export function parseSchedule(value: unknown): ServiceSchedule {
  if (!value || typeof value !== 'object') return {};
  const record = value as Record<string, unknown>;
  const days = Array.isArray(record.days) ? record.days.map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6) : [];
  const slots = Array.isArray(record.slots) ? record.slots.map(String).filter((slot) => /^\d{2}:\d{2}$/.test(slot)) : [];
  const timezone = typeof record.timezone === 'string' ? record.timezone : undefined;
  return {
    ...(days.length ? { days } : {}),
    ...(slots.length ? { slots } : {}),
    ...(timezone ? { timezone } : {}),
    ...(record.weekends === true ? { weekends: true } : {}),
  };
}

export function scheduleIsSpecified(schedule: ServiceSchedule): boolean {
  return Boolean(schedule.days?.length || schedule.weekends);
}

/** Does the provider work on this calendar day? Unknown schedule = contact-only. */
export function worksOnDay(schedule: ServiceSchedule, date: Date): boolean {
  if (schedule.weekends && (date.getDay() === 0 || date.getDay() === 6)) return true;
  if (!schedule.days?.length) return true; // unspecified: do not exclude, rank lower
  return schedule.days.includes(date.getDay());
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Next bookable day within the horizon, ISO date (or null when specified-but-never). */
export function nextAvailableDate(schedule: ServiceSchedule, now: Date = new Date(), horizonDays = 30): string | null {
  if (!scheduleIsSpecified(schedule)) return null;
  let today: { year: number; month: number; day: number };
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: schedule.timezone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    today = { year: value('year'), month: value('month'), day: value('day') };
  } catch {
    // Invalid saved time zones must not make discovery fail for every provider.
    return null;
  }
  const cursor = new Date(Date.UTC(today.year, today.month - 1, today.day));
  for (let index = 0; index < horizonDays; index++) {
    const day = new Date(cursor.getTime() + index * 86_400_000);
    const weekday = day.getUTCDay();
    if ((schedule.weekends && (weekday === 0 || weekday === 6)) || !schedule.days?.length || schedule.days.includes(weekday)) {
      return isoDate(day);
    }
  }
  return null;
}

export function availabilityWindow(filter: AvailabilityFilter, now: Date = new Date()): { start: Date; end: Date } | null {
  const start = new Date(now.getTime());
  start.setHours(0, 0, 0, 0);
  switch (filter) {
    case 'today':
      return { start, end: new Date(start.getTime() + 86_400_000) };
    case 'tomorrow':
      return { start: new Date(start.getTime() + 86_400_000), end: new Date(start.getTime() + 2 * 86_400_000) };
    case 'weekend': {
      const day = start.getDay();
      const daysUntilSaturday = (6 - day + 7) % 7;
      const saturday = new Date(start.getTime() + daysUntilSaturday * 86_400_000);
      return { start: saturday, end: new Date(saturday.getTime() + 2 * 86_400_000) };
    }
    case 'week':
      return { start, end: new Date(start.getTime() + 7 * 86_400_000) };
    default:
      return null;
  }
}

/**
 * Availability filter semantics:
 *  - no filter             → every entity matches
 *  - filter + no schedule  → matches (contact for availability), but ranks last
 *  - filter + schedule     → matches only when a working day falls in the window
 */
export function availabilityFilterMatches(schedule: ServiceSchedule, filter: AvailabilityFilter, now: Date = new Date()): boolean {
  if (filter === 'any') return true;
  if (!scheduleIsSpecified(schedule)) return true;
  const window = availabilityWindow(filter, now);
  if (!window) return true;
  for (let day = new Date(window.start.getTime()); day < window.end; day = new Date(day.getTime() + 86_400_000)) {
    if (worksOnDay(schedule, day)) return true;
  }
  return false;
}

/** Rank contribution: sooner availability ranks higher; unknown availability ranks lower. */
export function availabilityRank(schedule: ServiceSchedule, now: Date = new Date()): number {
  if (!scheduleIsSpecified(schedule)) return 0;
  const next = nextAvailableDate(schedule, now);
  if (!next) return -5;
  const days = Math.max(0, Math.round((new Date(`${next}T00:00:00.000Z`).getTime() - now.getTime()) / 86_400_000));
  return Math.max(1, 12 - Math.min(12, days));
}

// ---------------------------------------------------------------------------
// Scoring / ranking
// ---------------------------------------------------------------------------

export interface DiscoveryItem {
  entityType: DiscoveryEntityType;
  source?: string; sourceKey?: string; productType?: string; denomination?: number; availabilityStatus?: string;
  id: number;
  title: string;
  subtitle?: string | null;
  /** Published product attributes only; never inferred from marketing prose. */
  specifications?: Record<string, string>;
  description?: string | null;
  category?: string | null;
  categorySlug?: string | null;
  price?: number | null;
  priceMax?: number | null;
  priceUnit?: string | null;
  currency: string;
  rating: number;
  ratingCount: number;
  verified: boolean;
  vendorId?: number | null;
  vendorName?: string | null;
  stock?: number;
  image?: string | null;
  url: string;
  location?: { country?: string | null; state?: string | null; city?: string | null };
  distanceKm?: number | null;
  deliveryModes?: string[];
  providerKind?: string | null;
  skills?: string[];
  languages?: string[];
  credentials?: Array<{ title: string; issuer?: string | null; year?: number | null; verified?: boolean }>;
  portfolio?: Array<{ title?: string; description?: string | null; image?: string | null; url?: string | null }>;
  availability?: ServiceSchedule;
  nextAvailable?: string | null;
  contactAction?: string | null;
  bookingUrl?: string | null;
  score: number;
  matchedOn: string[];
}

export interface ScoreContext {
  query: string;
  tokens: string[];
  intent: DiscoveryIntent;
  serviceCategory?: string | null;
  now?: Date;
}

/**
 * Deterministic relevance for a mixed result set. Text signals dominate;
 * verification, rating, availability and intent are bounded tie-breakers so a
 * "verified" badge can never outrank an actual match.
 */
export function scoreDiscoveryItem(item: Omit<DiscoveryItem, 'score' | 'matchedOn'>, context: ScoreContext): { score: number; matchedOn: string[] } {
  const matchedOn: string[] = [];
  const title = normalizeText(item.title);
  const description = normalizeText(item.description ?? '');
  const skills = (item.skills ?? []).map(normalizeText);
  const category = normalizeText(item.category ?? item.categorySlug ?? '');
  const vendor = normalizeText(item.vendorName ?? '');
  const city = normalizeText(item.location?.city ?? '');
  const query = normalizeText(context.query);
  const tokens = context.tokens;
  let score = 0;

  if (!tokens.length) {
    score = 30;
  } else {
    if (query && title === query) { score += 100; matchedOn.push('title-exact'); }
    if (query && title.startsWith(query)) { score += 60; matchedOn.push('title-prefix'); }
    for (const token of tokens) {
      if (token.length < 3) continue;
      if (title.includes(token)) { score += 14; matchedOn.push('title'); }
      if (skills.some((skill) => skill.includes(token))) { score += 12; matchedOn.push('skill'); }
      if (category.includes(token)) { score += 10; matchedOn.push('category'); }
      if (vendor.includes(token)) { score += 8; matchedOn.push('provider'); }
      if (description.includes(token)) { score += 4; matchedOn.push('description'); }
      if (city.includes(token)) { score += 6; matchedOn.push('location'); }
    }
    if (matchedOn.length === 0) score -= 20; // keep non-matches below real matches
  }

  if (context.intent === 'SERVICE' && item.entityType === 'SERVICE') score += 24;
  if (context.intent === 'SERVICE' && item.entityType === 'PROVIDER') score += 10;
  if (context.intent === 'PROVIDER' && item.entityType === 'PROVIDER') score += 26;
  if (context.intent === 'PROVIDER' && item.entityType === 'SERVICE') score += 8;
  if (context.intent === 'PRODUCT' && item.entityType === 'PRODUCT') score += 24;
  if (context.serviceCategory && (item.categorySlug === context.serviceCategory)) { score += 16; matchedOn.push('category-filter'); }

  if (item.verified) score += 4;
  score += Math.min(item.rating * 2, 10);
  score += Math.min(Math.log10(item.ratingCount + 1) * 2, 6);
  score += availabilityRank(item.availability ?? {}, context.now);

  return { score: Math.round(score * 100) / 100, matchedOn: [...new Set(matchedOn)] };
}

export function rankDiscovery<T extends DiscoveryItem>(items: T[], sort: DiscoverySort, context?: { lat?: number; lng?: number }): T[] {
  const price = (item: T) => (item.price == null ? Number.POSITIVE_INFINITY : item.price);
  const sorted = [...items];
  switch (sort) {
    case 'rating':
      sorted.sort((a, b) => b.rating - a.rating || b.ratingCount - a.ratingCount || b.score - a.score);
      break;
    case 'price_asc':
      sorted.sort((a, b) => price(a) - price(b) || b.score - a.score);
      break;
    case 'price_desc':
      sorted.sort((a, b) => (b.price ?? -1) - (a.price ?? -1) || b.score - a.score);
      break;
    case 'distance':
      sorted.sort((a, b) => (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY) || b.score - a.score);
      break;
    case 'availability':
      sorted.sort((a, b) => availabilityRank(b.availability ?? {}) - availabilityRank(a.availability ?? {}) || b.score - a.score);
      break;
    case 'newest':
      sorted.sort((a, b) => b.id - a.id);
      break;
    case 'relevance':
    default:
      sorted.sort((a, b) => b.score - a.score || b.rating - a.rating || b.ratingCount - a.ratingCount || a.id - b.id);
      break;
  }
  void context;
  return sorted;
}

export interface DiscoveryFacets {
  categories: Array<{ slug: string; name: string; count: number }>;
  cities: Array<{ city: string; count: number }>;
  providerKinds: Array<{ kind: string; count: number }>;
  deliveryModes: Array<{ mode: string; count: number }>;
  price: { min: number | null; max: number | null };
  availability: { availableNow: number; byFilter: Record<string, number> };
}

export function buildFacets(items: DiscoveryItem[], now: Date = new Date()): DiscoveryFacets {
  const categories = new Map<string, { slug: string; name: string; count: number }>();
  const cities = new Map<string, number>();
  const providerKinds = new Map<string, number>();
  const deliveryModes = new Map<string, number>();
  let min: number | null = null;
  let max: number | null = null;
  let availableNow = 0;
  const byFilter: Record<string, number> = { today: 0, tomorrow: 0, weekend: 0, week: 0 };

  for (const item of items) {
    if (item.categorySlug || item.category) {
      const slug = item.categorySlug ?? (item.category ? item.category.toLowerCase().replace(/\s+/g, '-') : 'other');
      const name = item.category ?? slug;
      const existing = categories.get(slug);
      categories.set(slug, { slug, name, count: (existing?.count ?? 0) + 1 });
    }
    if (item.location?.city) cities.set(item.location.city, (cities.get(item.location.city) ?? 0) + 1);
    if (item.providerKind) providerKinds.set(item.providerKind, (providerKinds.get(item.providerKind) ?? 0) + 1);
    for (const mode of item.deliveryModes ?? []) deliveryModes.set(mode, (deliveryModes.get(mode) ?? 0) + 1);
    if (item.price != null && Number.isFinite(item.price)) {
      min = min == null ? item.price : Math.min(min, item.price);
      max = max == null ? item.price : Math.max(max, item.price);
    }
    const schedule = item.availability ?? {};
    if (availabilityFilterMatches(schedule, 'today', now)) availableNow += 1;
    for (const filter of ['today', 'tomorrow', 'weekend', 'week'] as AvailabilityFilter[]) {
      if (availabilityFilterMatches(schedule, filter, now)) byFilter[filter] += 1;
    }
  }

  return {
    categories: [...categories.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    cities: [...cities.entries()].map(([city, count]) => ({ city, count })).sort((a, b) => b.count - a.count || a.city.localeCompare(b.city)),
    providerKinds: [...providerKinds.entries()].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count),
    deliveryModes: [...deliveryModes.entries()].map(([mode, count]) => ({ mode, count })).sort((a, b) => b.count - a.count),
    price: { min, max },
    availability: { availableNow, byFilter },
  };
}

export interface GroupedDiscovery {
  products: { label: string; total: number; items: DiscoveryItem[] };
  services: { label: string; total: number; items: DiscoveryItem[] };
  providers: { label: string; total: number; items: DiscoveryItem[] };
}

/** Label the mixed result set exactly as the UI renders it. */
export function groupDiscovery(items: DiscoveryItem[], perGroup = 12): GroupedDiscovery {
  const of = (type: DiscoveryEntityType) => items.filter((item) => item.entityType === type);
  const products = of('PRODUCT');
  const services = of('SERVICE');
  const providers = of('PROVIDER');
  return {
    products: { label: 'Products', total: products.length, items: products.slice(0, perGroup) },
    services: { label: 'Professional services', total: services.length, items: services.slice(0, perGroup) },
    providers: { label: 'Service providers & vendors', total: providers.length, items: providers.slice(0, perGroup) },
  };
}

/** Labels rendered on each result row ("Professional service", "Service provider" …). */
export function entityLabel(item: Pick<DiscoveryItem, 'entityType' | 'providerKind' | 'priceUnit'>): string {
  if (item.entityType === 'PROVIDER') {
    if (item.providerKind === 'AGENCY') return 'Agency';
    if (item.providerKind === 'BUSINESS') return 'Service business';
    return 'Freelancer';
  }
  if (item.entityType === 'SERVICE') {
    const unit = item.priceUnit ? item.priceUnit.toLowerCase() : 'project';
    return `Professional service · per ${unit}`;
  }
  return 'Product';
}

/** Comparison table for AI answers and the "compare prices" surface. */
export function compareServicePrices(items: DiscoveryItem[]): Array<{ id: number; title: string; provider: string | null; price: number | null; priceMax: number | null; priceUnit: string | null; currency: string; rating: number; verified: boolean; url: string }> {
  return items
    .filter((item) => item.entityType === 'SERVICE' || item.entityType === 'PRODUCT')
    .map((item) => ({
      id: item.id,
      title: item.title,
      provider: item.vendorName ?? null,
      price: item.price ?? null,
      priceMax: item.priceMax ?? null,
      priceUnit: item.priceUnit ?? null,
      currency: item.currency,
      rating: item.rating,
      verified: item.verified,
      url: item.url,
    }))
    .sort((a, b) => (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY));
}
