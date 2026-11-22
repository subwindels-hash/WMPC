/**
 * Search aliases — the names customers use versus the names the database uses.
 *
 * A customer types "baby", "tv", "hp", "macbook", "sell here". The catalogue says
 * "Baby Clothing, Shoes & Accessories", "Televisions & Home Entertainment",
 * "Hewlett-Packard", "MacBook Air M2", "Vendor Registration". Every one of those
 * mismatches is a failed search that had a correct answer all along.
 *
 * This module owns ONE definition of what a record is also called. Two rules keep
 * it honest, and they matter more than the clever parts:
 *
 *   1. Nothing is invented. Every alias must be derivable from the record's
 *      own name — a window of its words, a singular/plural form, or a token mapped
 *      through an explicit abbreviation dictionary. There is no generated text, no
 *      model guess, no "related products". If an alias cannot be traced back to the
 *      name, it does not exist.
 *
 *   2. Aliases are derived, never stored by hand. They are rebuilt whenever the
 *      record is re-indexed, so renaming a category removes its old aliases and
 *      deleting a product deactivates them with the row. Nothing to remember to
 *      clean up.
 *
 * The abbreviation dictionary is deliberately small and marketplace-shaped. It is
 * seeded from terms this platform actually uses (TV, AC, PC, SSD, OTP, SMM, HP…)
 * and is expected to grow from the learning loop (§11), not from guesswork.
 */

/** Marketplace + commerce abbreviations. Key = what customers type, value = the words the database may use. */
export const ABBREVIATIONS: Record<string, string[]> = {
  hp: ['hewlett packard', 'hewlett-packard'],
  tv: ['television'],
  tvs: ['television'],
  ac: ['air conditioner', 'air conditioning'],
  acs: ['air conditioner'],
  pc: ['personal computer', 'computer'],
  pcs: ['computer'],
  ssd: ['solid state drive'],
  hdd: ['hard disk drive'],
  usb: ['universal serial bus'],
  otp: ['one time password'],
  smm: ['social media marketing'],
  seo: ['search engine optimisation', 'search engine optimization'],
  pos: ['point of sale'],
  sim: ['subscriber identity module'],
  vtu: ['virtual top up'],
  esim: ['embedded sim'],
  faq: ['frequently asked questions'],
  // Legal pages are almost never typed in full.
  't&c': ['terms and conditions', 'terms of service'],
  'tnc': ['terms and conditions'],
  'tos': ['terms of service'],
  'pp': ['privacy policy'],
  faqs: ['frequently asked questions'],
  kb: ['knowledge base'],
  cctv: ['closed circuit television'],
  ram: ['random access memory'],
  gpu: ['graphics processing unit'],
  ups: ['uninterruptible power supply'],
  gen: ['generator'],
  fridge: ['refrigerator'],
  iphon: ['iphone'],
  samsong: ['samsung'],
  fone: ['phone'],
  mobile: ['phone', 'smartphone'],
  phone: ['mobile', 'smartphone'],
  lappy: ['laptop'],
  macbook: ['mac book'],
  aircon: ['air conditioner'],
  bnpl: ['buy now pay later'],
  cod: ['cash on delivery'],
  sku: ['stock keeping unit'],
  b2b: ['business to business'],
  b2c: ['business to consumer'],
  kyc: ['know your customer'],
  nin: ['national identity number'],
  bvn: ['bank verification number'],
  ng: ['nigeria'],
  ngn: ['naira'],
};

/** Words that carry no discriminating power on their own. */
const STOPWORDS = new Set([
  'and', 'the', 'of', 'for', 'with', 'to', 'in', 'on', 'at', 'by', 'from', 'a', 'an',
  'or', 'your', 'our', 'my', 'other', 'more', 'all',
  // Function words that appear inside sentences ("register AS a vendor") but never
  // inside a record name. Leaving them in made whole sentences fail to match.
  'as', 'is', 'are', 'be', 'was', 'were', 'it', 'its', 'that', 'this', 'these',
  'those', 'what', 'which', 'how', 'who', 'when', 'where', 'about', 'if', 'than',
  'then', 'we', 'us', 'they', 'them', 'he', 'she', 'his', 'her', 'should', 'shall',
  'will', 'may', 'might', 'must', 'not', 'no', 'yes',
]);

/** Query framing that carries no catalogue meaning ("show me", "I need"). */
const QUERY_NOISE = new Set([
  'show', 'me', 'please', 'want', 'need', 'looking', 'find', 'get', 'some', 'any',
  'here', 'there', 'have', 'has', 'do', 'does', 'you', 'your', 'i', 'im', 'please',
  'something', 'anything', 'help', 'like', 'would', 'could', 'can', 'tell',
]);

/** Short words that are still meaningful, so they must not be dropped as noise. */
const KEEP_SHORT = new Set([
  'tv', 'ac', 'pc', 'hp', 'tv', 'sim', 'ng', 'pro', 'max', 'air', 'usb', 'otp', 'seo', 'pos', 'sku', 'kb', 'gen', 'led', 'hd', '4k',
]);

/** Everyday synonyms customers use for catalogue vocabulary. */
export const ALIAS_SYNONYMS: Record<string, string[]> = {
  clothes: ['clothing'],
  clothing: ['clothes'],
  baby: ['infant', 'babies', 'toddler', 'child', 'children', 'kids'],
  infant: ['baby'],
  toddler: ['baby'],
  kids: ['children', 'child'],
  children: ['kids'],
  child: ['kids'],
  shoes: ['footwear'],
  footwear: ['shoes'],
  bag: ['bags', 'luggage'],
  luggage: ['bags'],
  refrigerator: ['fridge'],
  fridge: ['refrigerator'],
  television: ['tv'],
  phone: ['mobile', 'smartphone'],
  smartphone: ['phone'],
  laptop: ['notebook', 'computer'],
  notebook: ['laptop'],
  car: ['vehicle', 'automobile'],
  vehicle: ['car'],
  sell: ['vendor', 'selling'],
  vendor: ['seller'],
  seller: ['vendor'],
  register: ['registration', 'signup', 'sign', 'become', 'join'],
  become: ['register', 'registration', 'signup', 'join'],
  join: ['register', 'registration', 'signup'],
  apply: ['register', 'registration'],
  registration: ['register', 'signup'],
  signup: ['register', 'registration'],
  delivery: ['shipping', 'dispatch'],
  shipping: ['delivery'],
  refund: ['returns', 'return'],
  returns: ['refund'],
  help: ['support', 'faq'],
  questions: ['faq', 'help'],
};

/** Reverse the abbreviation dictionary once: expanded word → abbreviation. */
const REVERSE_ABBREVIATIONS: Map<string, string> = (() => {
  const map = new Map<string, string>();
  for (const [short, expansions] of Object.entries(ABBREVIATIONS)) {
    for (const expansion of expansions) {
      const key = expansion.toLowerCase();
      if (!map.has(key)) map.set(key, short);
    }
  }
  return map;
})();

export function normalizeAliasText(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Meaningful tokens of a name or query, in order. */
/**
 * Abbreviations customers type as one symbol, not as a word. They must be
 * expanded BEFORE tokenising: "T&C" normalises to "t and c", whose tokens are a
 * single letter, a stopword and another single letter — nothing searchable.
 * Expanding the phrase first is what makes "T&C", "tnc" and "tos" reach the
 * Terms page at all.
 */
const SYMBOL_ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\bt\s*(?:&|and|\+)\s*c\b/gi, 'terms and conditions'],
  // Parser-stripped form: "T&C" has already become "t c" by the time some
  // callers tokenise it.
  [/\bt\s+c\b/gi, 'terms and conditions'],
  [/\btnc\b/gi, 'terms and conditions'],
  [/\btos\b/gi, 'terms of service'],
];

export function expandSymbolAbbreviations(value: string): string {
  let out = value;
  for (const [pattern, expansion] of SYMBOL_ABBREVIATIONS) out = out.replace(pattern, expansion);
  return out;
}

export function aliasTokens(value: string): string[] {
  value = expandSymbolAbbreviations(value);
  return normalizeAliasText(value)
    .split(/[\s-]+/)
    .filter((token) => token.length > 0)
    .filter((token) => !STOPWORDS.has(token))
    .filter((token) => !QUERY_NOISE.has(token))
    .filter((token) => token.length >= 2 || KEEP_SHORT.has(token));
}

/** Crude but predictable English pluralisation — enough to match "shoes"/"shoe". */
export function singularize(token: string): string {
  if (token.length <= 3) return token;
  if (/ies$/.test(token)) return `${token.slice(0, -3)}y`;
  if (/(ches|shes|sses|xes|zes)$/.test(token)) return token.slice(0, -2);
  if (/ss$/.test(token)) return token;
  if (/s$/.test(token)) return token.slice(0, -1);
  return token;
}

export function pluralize(token: string): string {
  if (token.length <= 2) return token;
  if (/y$/.test(token) && !/[aeiou]y$/.test(token)) return `${token.slice(0, -1)}ies`;
  if (/(ch|sh|ss|x|z)$/.test(token)) return `${token}es`;
  if (/s$/.test(token)) return token;
  return `${token}s`;
}

/** All surface forms worth trying for one token. */
export function tokenVariants(token: string): string[] {
  const out = new Set<string>([token]);
  const singular = singularize(token);
  const plural = pluralize(singular);
  out.add(singular);
  out.add(plural);
  for (const expansion of new Set([token, singular, plural].flatMap(form => ABBREVIATIONS[form] ?? []))) {
    for (const word of aliasTokens(expansion)) out.add(word);
  }
  // "television" also answers to "tv"; "refrigerator" to "fridge".
  const abbreviation = REVERSE_ABBREVIATIONS.get(token);
  if (abbreviation) out.add(abbreviation);
  for (const synonym of ALIAS_SYNONYMS[token] ?? []) out.add(synonym);
  for (const synonym of ALIAS_SYNONYMS[singular] ?? []) out.add(synonym);
  for (const synonym of ALIAS_SYNONYMS[plural] ?? []) out.add(synonym);
  return [...out].filter(Boolean);
}

/**
 * Ephemeral, human-readable search phrases a customer might type instead of the
 * official name: "baby clothes", "baby shoes", "children clothes".
 *
 * Only combinations of the record's own significant tokens qualify, so a category
 * can never acquire a nickname that describes something it does not contain.
 */
function derivedPhrases(tokens: string[]): string[] {
  const phrases = new Set<string>();
  const significant = tokens.filter((token) => token.length >= 3 && !KEEP_SHORT.has(token)).slice(0, 4);
  const head = significant[0] ?? tokens[0];
  if (!head) return [];

  // Every way a customer might say the head word: baby / infant / toddler.
  const heads = [head, ...(ALIAS_SYNONYMS[head] ?? [])].slice(0, 4);
  // Every way they might say the qualifier: clothing / clothes / clothings.
  const qualifiers = new Set<string>();
  for (const token of significant.slice(1)) {
    qualifiers.add(token);
    qualifiers.add(singularize(token));
    for (const synonym of ALIAS_SYNONYMS[token] ?? []) qualifiers.add(synonym);
  }

  for (const headWord of heads) {
    for (const qualifier of qualifiers) {
      // "baby clothing", "infant clothes", "toddler clothing" — and the reverse
      // word order, because customers do not respect catalogue grammar:
      // "clothes for baby" is modelled as "clothes baby".
      phrases.add(`${headWord} ${qualifier}`);
      phrases.add(`${qualifier} ${headWord}`);
    }
  }
  return [...phrases].slice(0, 16);
}

export interface BuildAliasOptions {
  /** Extra literal strings from the record (slug words, brand, model codes). */
  extra?: Array<string | null | undefined>;
  /** Cap on aliases per record; keeps the GIN index and queries small. */
  limit?: number;
}

/**
 * Build the searchable alias list for a record name.
 *
 * Contains: the full name, its significant tokens, contiguous 2–3 word windows,
 * singular/plural forms of the whole name, abbreviation expansions of any token,
 * and derived phrases ("baby clothes"). Every entry is traceable to the name.
 */
export function buildSearchAliases(name: string, options: BuildAliasOptions = {}): string[] {
  const limit = options.limit ?? 48;
  const cleaned = normalizeAliasText(name);
  if (!cleaned) return [];
  const tokens = aliasTokens(name);
  if (!tokens.length) return [];

  const aliases = new Set<string>([cleaned]);

  // Whole-name plural/singular: "Television" also matches "televisions".
  aliases.add(tokens.map((token) => singularize(token)).join(' '));
  aliases.add(tokens.map((token) => pluralize(singularize(token))).join(' '));

  for (const token of tokens) {
    aliases.add(token);
    for (const variant of tokenVariants(token)) aliases.add(variant);
  }

  // Contiguous windows ("baby clothing", "clothing shoes", "baby clothing shoes").
  for (let size = 2; size <= 3; size += 1) {
    for (let start = 0; start + size <= tokens.length; start += 1) {
      aliases.add(tokens.slice(start, start + size).join(' '));
    }
  }

  for (const phrase of derivedPhrases(tokens)) aliases.add(phrase);

  for (const extra of options.extra ?? []) {
    const normalised = normalizeAliasText(extra ?? '');
    if (!normalised) continue;
    // Extras must still share a token with the name — an unrelated tag cannot
    // become an alias and quietly make the record answer to the wrong query.
    const sharesToken = aliasTokens(normalised).some((token) => tokens.includes(token));
    if (sharesToken || normalised.split(' ').length === 1) aliases.add(normalised);
  }

  const ordered = [...aliases]
    .map((alias) => alias.trim())
    .filter((alias) => alias.length >= 2)
    .sort((a, b) => a.length - b.length || a.localeCompare(b));

  return ordered.slice(0, limit);
}

/** Edit distance, capped for speed. */
/**
 * Damerau–Levenshtein (optimal string alignment): a swapped pair of letters costs
 * ONE edit, not two. "Trems" → "terms", "Aobut" → "about" and "Porfile" →
 * "profile" are the typos people actually make; plain Levenshtein scores them 2
 * and the resolver rejected every one of them.
 */
export function damerauDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i += 1) d[i][0] = i;
  for (let j = 0; j < cols; j += 1) d[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[rows - 1][cols - 1];
}

export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const previous = new Array<number>(b.length + 1);
  const current = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) previous[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i;
    let rowMin = current[0];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      if (current[j] < rowMin) rowMin = current[j];
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j += 1) previous[j] = current[j];
  }
  return previous[b.length];
}

/** How sure we are that a query means this record. Lower tier = stronger evidence. */
export type AliasMatchTier = 1 | 2 | 3 | 4 | 5;

export interface AliasMatch {
  tier: AliasMatchTier;
  score: number;
  matchedAlias: string;
  /** Query tokens that no alias accounted for. */
  missingTokens: string[];
}

/**
 * Compare a customer query against one record's aliases.
 *
 * Tiers, strongest first:
 *   1 — the whole query equals the name or an alias ("baby clothing")
 *   2 — every query token is present in the name/aliases, order-independent
 *   3 — the query is a prefix of a name token, or a name token is a prefix of it
 *       ("ipho", "macbo", "baby c")
 *   4 — abbreviation/synonym expansion bridges the gap ("tv" → television)
 *   5 — typo tolerance: one or two characters off, only for longer tokens
 *
 * Returns null when nothing bridges the query to the record — a record never
 * matches "because it was the closest thing".
 */
export function aliasMatchTier(
  query: string,
  aliases: string[],
  name: string,
  options: { queryVariants?: Map<string, string[]> } = {},
): AliasMatch | null {
  const queryTokens = aliasTokens(query);
  if (!queryTokens.length) return null;
  const wholeQuery = normalizeAliasText(query);
  const nameNormalised = normalizeAliasText(name);
  const aliasSet = new Set([nameNormalised, ...aliases.map(normalizeAliasText)]);

  if (aliasSet.has(wholeQuery) || normaliseNameMatch(wholeQuery, nameNormalised)) {
    // Matching the record's own words is stronger evidence than matching an
    // alias derived from a dictionary expansion. "television" must rank
    // "Televisions & Home Entertainment" above "CCTV Cameras", which only
    // reaches the word through cctv → "closed circuit television".
    // Compare singular forms: the catalogue says "Televisions", shoppers say
    // "television", and that is the same word for matching purposes.
    const nameTokens = new Set(aliasTokens(name).map((token) => singularize(token)));
    const fromOfficialName = queryTokens.map((token) => singularize(token)).every((token) => nameTokens.has(token))
      || normaliseNameMatch(wholeQuery, nameNormalised);
    return { tier: 1, score: fromOfficialName ? 1 : 0.9, matchedAlias: wholeQuery, missingTokens: [] };
  }

  const aliasTokenPool = new Set<string>();
  for (const alias of aliasSet) for (const token of alias.split(' ')) aliasTokenPool.add(token);

  // "clot" for "clothing", "baby" for "baby…": a partial word the customer did not
  // finish. Evidence is real but weaker than a complete token, so it ranks below
  // a full match and lets an exact match elsewhere win.
  if (queryTokens.length === 1 && !aliasTokenPool.has(queryTokens[0])) {
    const token = queryTokens[0];
    const isPrefix = [...aliasTokenPool].some((aliasToken) => aliasToken.startsWith(token) && aliasToken !== token);
    if (isPrefix && !tokenVariants(token).some((variant) => aliasTokenPool.has(variant))) {
      return { tier: 3, score: 0.7, matchedAlias: token, missingTokens: [] };
    }
  }

  const missing: string[] = [];
  let abbreviationHit = false;
  let fuzzyHits = 0;
  for (const token of queryTokens) {
    if (aliasTokenPool.has(token)) continue;
    const variants = [
      ...tokenVariants(token),
      // Aliases accepted by an operator from the learning loop.
      ...(options.queryVariants?.get(token) ?? []),
    ];
    if (variants.some((variant) => variant !== token && aliasTokenPool.has(variant))) {
      abbreviationHit = true;
      continue;
    }
    // Prefix / partial name: "ipho" for "iphone", "macbo" for "macbook".
    // A shorter word the customer did not finish ("macboo" → "macbook").
    // The reverse — typing EXTRA letters ("clothingg") — is a typo, not a prefix,
    // and must fall through to the edit-distance tier instead of counting as exact.
    if (token.length >= 3 && [...aliasTokenPool].some((aliasToken) => aliasToken.startsWith(token))) {
      continue;
    }
    // Typo tolerance, bounded by length so short words are not fuzzed blindly.
    const maxDistance = token.length >= 8 ? 2 : token.length >= 5 ? 1 : 0;
    if (maxDistance > 0) {
      const near = [...aliasTokenPool].some((aliasToken) => Math.abs(aliasToken.length - token.length) <= maxDistance && damerauDistance(token, aliasToken, maxDistance) <= maxDistance);
      if (near) {
        fuzzyHits += 1;
        continue;
      }
    }
    missing.push(token);
  }

  if (!missing.length) {
    if (abbreviationHit && !fuzzyHits) {
      // An expansion that lands on a word in the record's own NAME is much stronger
      // than one that merely shares a derived alias: "telly"/"tv" → television
      // should pick "Televisions & Home Entertainment", not "CCTV Cameras".
      const nameTokensForExpansion = new Set(aliasTokens(name).map((token) => singularize(token)));
      const hitsOfficialName = queryTokens.some((token) =>
        [...tokenVariants(token), ...(options.queryVariants?.get(token) ?? [])]
          .map((variant) => singularize(variant))
          .some((variant) => nameTokensForExpansion.has(variant)));
      return { tier: 4, score: hitsOfficialName ? 0.95 : 0.85, matchedAlias: wholeQuery, missingTokens: [] };
    }
    if (fuzzyHits) return { tier: 5, score: 0.8 - 0.05 * fuzzyHits, matchedAlias: wholeQuery, missingTokens: [] };
    return { tier: 2, score: 0.95, matchedAlias: wholeQuery, missingTokens: [] };
  }

  // A single-token query that prefixes a name token is a partial-name search
  // ("baby", "iphone", "lapt").
  if (queryTokens.length === 1) {
    const token = queryTokens[0];
    if (token.length >= 3 && [...aliasTokenPool].some((aliasToken) => aliasToken.startsWith(token))) {
      return { tier: 3, score: 0.7, matchedAlias: token, missingTokens: [] };
    }
  }

  return null;
}

/** "baby clothing, shoes and accessories" ≈ "baby clothing shoes accessories". */
function normaliseNameMatch(a: string, b: string): boolean {
  const strip = (value: string) => value.replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  return strip(a) === strip(b);
}

/**
 * §19 — what a customer wants to DO, mapped onto the pages that do it.
 *
 * Name matching already answers "wishlist". It cannot answer "I want to save
 * products", because no page is *called* that: the words describe an intention,
 * not a title. Each concept below pairs the ways customers phrase an intention
 * with the hrefs that serve it. The href is matched against the real canonical
 * URL of an indexed page, so:
 *
 *  - a renamed page keeps working (its URL is the identity, not its title);
 *  - an unpublished or deleted page resolves to nothing rather than to a URL we
 *    only guessed at;
 *  - a page added later under a matching href inherits the vocabulary with no
 *    retraining and no code change.
 *
 * These phrases become aliases on the page's index row, so the same resolver,
 * the same search box and the same assistant learning loop serve them — there is
 * no second page-search system.
 */
export interface PageIntentConcept {
  /** Stable id, used in tests and diagnostics. */
  id: string;
  /** Matched against a page's canonical URL. First match wins, so put specific before generic. */
  hrefPattern: RegExp;
  /** Ways customers ask for this page, in their own words. */
  phrases: string[];
}

export const PAGE_INTENT_CONCEPTS: PageIntentConcept[] = [
  {
    id: 'sell-on-wmpc',
    hrefPattern: /^\/(sell|sell-on-wmpc|vendor\/register|vendor\/onboarding)$/,
    phrases: [
      'start selling', 'start selling on wmpc', 'sell here', 'sell on wmpc', 'become a vendor',
      'become a seller', 'become a merchant', 'open a store', 'open my store', 'open a shop',
      'register as a vendor', 'vendor registration', 'register my business', 'list my products',
      'sell my products', 'start a business', 'i want to sell', 'how do i sell', 'join as a vendor',
    ],
  },
  {
    id: 'wishlist',
    hrefPattern: /^\/wishlist$/,
    phrases: [
      'save products', 'save items', 'save for later', 'saved items', 'saved products',
      'my saved items', 'favourites', 'favorites', 'my favourites', 'bookmark', 'bookmarks',
      'wish list', 'want list', 'products i like',
    ],
  },
  {
    id: 'orders',
    hrefPattern: /^\/(orders|dashboard\/orders|account\/orders)$/,
    phrases: [
      'my orders', 'previous orders', 'past orders', 'order history', 'previous purchases',
      'past purchases', 'my purchases', 'where are my previous purchases', 'order status',
      'my past orders', 'see my orders',
    ],
  },
  {
    id: 'track-order',
    hrefPattern: /^\/(track-order|dashboard\/orders\/track)$/,
    phrases: [
      'track order', 'track my order', 'track my delivery', 'where is my order', 'where is my package',
      'delivery status', 'package tracking', 'has my order shipped',
    ],
  },
  {
    id: 'cart',
    hrefPattern: /^\/(cart|basket)$/,
    phrases: [
      'cart', 'shopping cart', 'my cart', 'basket', 'shopping basket', 'shopping bag',
      'my items', 'items in my cart', 'what is in my cart',
    ],
  },
  {
    id: 'checkout',
    hrefPattern: /^\/checkout$/,
    phrases: [
      'checkout', 'pay', 'payment', 'place order', 'complete purchase', 'finish my order',
      'pay now', 'how do i pay', 'make payment', 'pay for my order',
    ],
  },
  {
    id: 'account',
    hrefPattern: /^\/(dashboard|account|profile)$/,
    phrases: [
      'my account', 'profile', 'my profile', 'account settings', 'my details', 'dashboard',
      'my dashboard', 'account overview', 'manage my account', 'update my details',
    ],
  },
  {
    id: 'contact-support',
    hrefPattern: /^\/(contact|contact-us|support)$/,
    phrases: [
      'contact', 'contact us', 'reach us', 'customer support', 'support', 'customer care',
      'talk to a human', 'speak to someone', 'help me', 'i need help', 'complain', 'complaint',
      'report a problem',
    ],
  },
  {
    id: 'faq',
    hrefPattern: /^\/(faq|faqs|help)$/,
    phrases: [
      'faq', 'faqs', 'frequently asked questions', 'questions', 'common questions', 'help',
      'help center', 'help centre', 'how does it work', 'answers',
    ],
  },
  {
    id: 'terms',
    hrefPattern: /^\/(terms|terms-and-conditions|terms-of-service)$/,
    phrases: [
      'terms', 'terms and conditions', 'terms of service', 'terms of use', 't&c', 'tnc',
      't and c', 'conditions of use', 'the rules',
    ],
  },
  {
    id: 'privacy',
    hrefPattern: /^\/(privacy|privacy-policy|data-protection)$/,
    phrases: [
      'privacy', 'privacy policy', 'data protection', 'how you use my data', 'my data',
      'personal information', 'gdpr', 'cookies',
    ],
  },
  {
    id: 'about',
    hrefPattern: /^\/(about|about-us|company)$/,
    phrases: ['about', 'about us', 'about wmpc', 'who are you', 'what is wmpc', 'our story', 'the company'],
  },
  {
    id: 'vendor-dashboard',
    hrefPattern: /^\/vendor$/,
    phrases: [
      'vendor dashboard', 'vendor panel', 'seller dashboard', 'vendor centre', 'vendor center',
      'manage my store', 'manage my shop', 'my shop', 'my store',
    ],
  },
  {
    id: 'customer-dashboard',
    hrefPattern: /^\/dashboard\/customer$/,
    phrases: ['customer dashboard', 'my customer dashboard'],
  },
  {
    id: 'admin-dashboard',
    hrefPattern: /^\/(admin|dashboard\/admin)$/,
    phrases: ['admin dashboard', 'admin panel', 'admin area', 'staff dashboard'],
  },
];

/** Concepts whose pages this href serves, in declaration order. */
export function pageIntentConceptsFor(href: string): PageIntentConcept[] {
  const clean = href.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  return PAGE_INTENT_CONCEPTS.filter((concept) => concept.hrefPattern.test(clean));
}

/**
 * The intent vocabulary to store as aliases on a page's index row. Only phrases
 * the page does not already answer to by name are added, so the row does not
 * bloat with near-duplicates of its own title.
 */
export function pageIntentAliases(href: string, title: string, description = '', limit = 40): string[] {
  const own = new Set([
    normalizeAliasText(title),
    ...buildSearchAliases(title),
  ]);
  const phrases: string[] = [];
  const words: string[] = [];
  for (const concept of pageIntentConceptsFor(href)) {
    for (const phrase of concept.phrases) {
      const normalized = normalizeAliasText(phrase);
      if (!normalized || own.has(normalized)) continue;
      if (!phrases.includes(normalized)) phrases.push(normalized);
      // The phrase AND its words: a resolver given "data protection" looks for
      // those tokens, so the phrase alone would still miss the page.
      for (const token of aliasTokens(phrase)) {
        if (token.length >= 3 && !own.has(token) && !words.includes(token)) words.push(token);
      }
    }
  }
  // Every phrase first, then their words: interleaving them filled the limit with
  // words and silently dropped later phrases ("favourites" never made it onto
  // the Wishlist page).
  const out = [...phrases, ...words].slice(0, Math.max(limit, phrases.length));
  // Deliberately NO free words from the description. An early version added them
  // and every page that merely mentioned "track" or "privacy" became a candidate
  // for that word, so the page actually NAMED that way was pushed past the fetch
  // limit and lost. Purpose is carried by the curated concept phrases above,
  // where the wording is specific and cannot collide like this.
  return out;
}

/**
 * §19 — the concept a whole query names, if it is one.
 *
 * "pay" is a phrase of the checkout concept AND the first word of a real page
 * called "Buy now, pay later". Ranking on name length alone sent the shopper to
 * the instalments page. When the ENTIRE query is one of a concept's own phrases,
 * that concept's page is what the customer meant, and it is preferred over a
 * record that merely contains the word.
 */
export function pageIntentPreference(query: string): RegExp[] {
  let normalized = normalizeAliasText(expandSymbolAbbreviations(query));
  if (!normalized) return [];
  // Customers wrap the intention in framing: "I want to start selling",
  // "how do I save products", "please open a store". Strip the framing before
  // comparing, otherwise only the bare phrase ever matches.
  normalized = normalized
    .replace(/^(?:i (?:want|would like|need|'?d like) to|i (?:want|need)|how (?:do|can|would) i|where (?:do|can) i|can i|please|kindly|help me to|help me)\s+/, '')
    .replace(/\s+(?:please|now)$/, '')
    .trim();
  if (!normalized) return [];
  const concepts = PAGE_INTENT_CONCEPTS.filter((concept) =>
    concept.phrases.some((phrase) => {
      const candidate = normalizeAliasText(phrase);
      return candidate === normalized
        || normalized.startsWith(`${candidate} `)
        || normalized.endsWith(` ${candidate}`)
        || normalized.includes(` ${candidate} `);
    }));
  return concepts.map((concept) => concept.hrefPattern);
}
