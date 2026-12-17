import { shoppingBrand, type ConversationState } from './assistantConversation.js';
import type { DiscoveryItem } from './discoveryIntent.js';
import { aliasTokens, normalizeAliasText, tokenVariants } from './searchAlias.service.js';
/**
 * Assistant grounding, comparison and evaluation primitives (no I/O).
 *
 * The evaluation suite measures what the acceptance criteria ask for —
 * retrieval relevance, factual accuracy, task success, latency and error rate —
 * rather than "the endpoint returned a string". Keeping the scoring here makes
 * the test suite and any future nightly harness score a run identically.
 *
 * Deliberately NOT a second retrieval system: the suite feeds the real
 * `publicAssistantTurn` / `understand` code paths and scores their output.
 */

export interface RetrievalItem {
  entityType?: string;
  id?: number | string;
  title?: string;
  price?: number | null;
  currency?: string | null;
  [key: string]: unknown;
}

/**
 * Precision@k for a result list against the ids the fixture catalogue says are
 * relevant. Empty results score `null` (nothing was retrieved — that is a
 * recall problem, not a precision one) so the two are never conflated.
 */
export function retrievalPrecision(items: RetrievalItem[], relevantIds: Array<number | string>): number | null {
  if (!items.length) return null;
  const wanted = new Set(relevantIds.map(String));
  const hits = items.filter(item => wanted.has(String(item.id))).length;
  return hits / items.length;
}

/** Recall over the relevant fixture ids. */
export function retrievalRecall(items: RetrievalItem[], relevantIds: Array<number | string>): number | null {
  if (!relevantIds.length) return null;
  const found = new Set(items.map(item => String(item.id)));
  const hits = relevantIds.filter(id => found.has(String(id))).length;
  return hits / relevantIds.length;
}

// Match explicit currencies, never arbitrary numbers in prose. Keep currency
// paired with amount: NGN 500 cannot justify a claim of USD 500.
const MONEY_PATTERN = /(?:₦|\$|£|€|\b(?:NGN|USD|GBP|EUR|CAD|AUD|GHS|KES|ZAR|AED|INR|CHF|JPY|CNY)\s*)\s*\d[\d,]*(?:\.\d{1,2})?/gi;
const CURRENCY_SYMBOLS: Record<string, string> = { '₦': 'NGN', '$': 'USD', '£': 'GBP', '€': 'EUR' };
const MONEY_FIELD = /^(?:price|amount|balance|total|subtotal|fee|cost|discount|shipping|tax|denomination|(?:min|max|unit|original|sale|base|total|shipping|delivery|service|discount|tax|available|pending|wallet)[_-]?(?:price|amount|fee|cost|balance|total))$/i;

function normalizedAmount(value: unknown): string | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  const text = String(value).trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)) return undefined;
  const numeric = Number(text.replaceAll(',', ''));
  return Number.isFinite(numeric) ? String(numeric) : undefined;
}

/** Read structured monetary fields, never ids, descriptions or substrings.
 * Missing currency retains the marketplace's legacy NGN default.
 */
function groundedAmounts(grounding: unknown): Set<string> {
  const amounts = new Set<string>();
  const walk = (value: unknown, inheritedCurrency = 'NGN') => {
    if (Array.isArray(value)) { value.forEach(item => walk(item, inheritedCurrency)); return; }
    if (!value || typeof value !== 'object') return;
    const row = value as Record<string, unknown>;
    const currency = typeof row.currency === 'string' ? row.currency.trim().toUpperCase() : inheritedCurrency;
    for (const [key, field] of Object.entries(row)) {
      if (MONEY_FIELD.test(key)) {
        const amount = normalizedAmount(field);
        if (amount !== undefined) amounts.add(`${currency}:${amount}`);
      }
      if (field && typeof field === 'object') walk(field, currency);
    }
  };
  walk(grounding);
  return amounts;
}

/** Every stated currency amount must match a complete, structured money value.
 * This is a conservative guard, not proof that a price belongs to the right item.
 */
export function inventedAmounts(answer: string, grounding: unknown): string[] {
  const allowed = groundedAmounts(grounding);
  const unsupported: string[] = [];
  for (const match of answer.matchAll(MONEY_PATTERN)) {
    const raw = match[0].trim();
    const prefix = raw.match(/^(?:[₦$£€]|[a-z]{3})/i)![0];
    const currency = CURRENCY_SYMBOLS[prefix] ?? prefix.toUpperCase();
    // A comma immediately following a price may just be sentence punctuation.
    const amount = normalizedAmount(raw.slice(prefix.length).trim().replace(/,$/, ''));
    if (amount === undefined || !allowed.has(`${currency}:${amount}`)) unsupported.push(raw);
  }
  return [...new Set(unsupported)];
}

/** Stock claims need a structured stock count, not a matching id or price. */
export function ungroundedStockClaims(answer: string, grounding: unknown): string[] {
  const stocks = new Set<number>();
  const walk = (value: unknown) => {
    if (Array.isArray(value)) { value.forEach(walk); return; }
    if (!value || typeof value !== 'object') return;
    for (const [key, field] of Object.entries(value)) {
      if (/^(?:stock|stock_quantity|stockQuantity)$/.test(key) && (typeof field === 'number' || typeof field === 'string') && String(field).trim() !== '') {
        const count = Number(field);
        if (Number.isInteger(count) && count >= 0) stocks.add(count);
      }
      if (field && typeof field === 'object') walk(field);
    }
  };
  walk(grounding);
  const claims: string[] = [];
  for (const match of answer.matchAll(/\b(?:(\d+)\s+(?:left(?: in stock)?|in stock|available)|in stock|left in stock)\b/gi)) {
    if (match[1] ? !stocks.has(Number(match[1])) : ![...stocks].some(count => count > 0)) claims.push(match[0]);
  }
  return [...new Set(claims)];
}

export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

export interface EvaluationRecord {
  /** Scenario + turn identity, for the failure report. */
  id: string;
  category: string;
  /** Whether routing put the turn in the expected intent/group. */
  intentOk: boolean | null;
  retrievalPrecision: number | null;
  retrievalRecall: number | null;
  /** No invented money, no ungrounded stock claims, no contradiction. */
  factual: boolean;
  invented: string[];
  taskOk: boolean | null;
  latencyMs: number;
  error?: string;
}

export function average(values: Array<number | null>): number | null {
  const usable = values.filter((value): value is number => value != null);
  if (!usable.length) return null;
  return Math.round((usable.reduce((sum, value) => sum + value, 0) / usable.length) * 1000) / 1000;
}

export interface EvaluationSummary {
  turns: number;
  errors: number;
  errorRate: number;
  intentAccuracy: number | null;
  meanPrecision: number | null;
  meanRecall: number | null;
  factualAccuracy: number | null;
  taskSuccess: number | null;
  latencyP50: number | null;
  latencyP95: number | null;
  latencyMax: number | null;
  byCategory: Record<string, { turns: number; intentAccuracy: number | null; taskSuccess: number | null; factualAccuracy: number | null }>;
}

export function summarize(records: EvaluationRecord[]): EvaluationSummary {
  const ratio = (values: boolean[]) => (values.length ? Math.round((values.filter(Boolean).length / values.length) * 1000) / 1000 : null);
  const categories = [...new Set(records.map(record => record.category))];
  const byCategory: EvaluationSummary['byCategory'] = {};
  for (const category of categories) {
    const rows = records.filter(record => record.category === category);
    byCategory[category] = {
      turns: rows.length,
      intentAccuracy: ratio(rows.filter(row => row.intentOk != null).map(row => Boolean(row.intentOk))),
      taskSuccess: ratio(rows.filter(row => row.taskOk != null).map(row => Boolean(row.taskOk))),
      factualAccuracy: ratio(rows.map(row => row.factual)),
    };
  }
  const latencies = records.map(record => record.latencyMs);
  return {
    turns: records.length,
    errors: records.filter(record => record.error).length,
    errorRate: records.length ? Math.round((records.filter(record => record.error).length / records.length) * 1000) / 1000 : 0,
    intentAccuracy: ratio(records.filter(record => record.intentOk != null).map(record => Boolean(record.intentOk))),
    meanPrecision: average(records.map(record => record.retrievalPrecision)),
    meanRecall: average(records.map(record => record.retrievalRecall)),
    factualAccuracy: ratio(records.map(record => record.factual)),
    taskSuccess: ratio(records.filter(record => record.taskOk != null).map(record => Boolean(record.taskOk))),
    latencyP50: percentile(latencies, 50),
    latencyP95: percentile(latencies, 95),
    latencyMax: latencies.length ? Math.max(...latencies) : null,
    byCategory,
  };
}


/* ---------------------- evidence-backed comparison composition ---------------------- */
/** Pure, read-only comparison composition. Each sentence is built from one
 * retrieved row; a valid price on a different item can never justify it. */

export interface ShoppingComparisonRow {
  [key: string]: unknown;
  id: number;
  sourceKey: string;
  title: string;
  url: string;
  price: number | null;
  currency: string;
  priceUnit: string | null;
  rating: number | null;
  ratingCount: number;
  stock: number | null;
  verified: boolean;
  vendor: string | null;
  city: string | null;
  reasons: string[];
  caveats: string[];
  specifications?: Record<string, string>;
}

const numeric = (value: unknown): number | null => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return value;
};
const formatMoney = (value: number, currency: string) => `${currency === 'NGN' ? '₦' : currency + ' '}${value.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;

/** Only public, same-origin listing URLs can become comparison sources. */
export function isComparisonSource(url: unknown): url is string {
  // Public listing links are either path-addressed (/products/123) or — for
  // the specialized gift-card catalogue — query-addressed
  // (/gift-cards?currency=…&denominationId=…). Both are genuine public
  // listing pages; the traversal/encoding guards below still apply.
  return typeof url === 'string' && /^\/(?:products|services\/listings|store|stores|gift-cards)(?:\/|\?)[a-z0-9][a-z0-9/_?=&%.-]*$/i.test(url)
    && !/%(?:2f|5c|2e|25|0[ad])/i.test(url) && !/(?:^|\/)\.{1,2}(?:\/|$)/.test(url);
}

export function matchesShoppingSubject(item: DiscoveryItem, query: string): boolean {
  // Reuse marketplace aliases rather than a second synonym dictionary. All
  // requested terms must have evidence in public listing fields; popularity or
  // a single incidental word is not enough for a recommendation.
  const pair = query.match(/^(phones?|laptops?|tablets?|cameras?|shoes|dresses)\s+(phones?|laptops?|tablets?|cameras?|shoes|dresses)$/i);
  if (pair && pair[1] !== pair[2]) return matchesShoppingSubject(item, pair[1]) || matchesShoppingSubject(item, pair[2]);
  const queryWords = aliasTokens(query);
  const requestedAccessory = /\b(?:case|cover|charger|cable|protector|guide|manual|ebook|course|repair|stand|holder|battery|parts?|accessor(?:y|ies))\b/i.test(query);
  const deviceRequest = /\b(?:phones?|smartphones?|mobiles?|laptops?|computers?|tablets?|televisions?|tvs?|cameras?)\b/i.test(query);
  // Public title/type contradictions override an incidental category match.
  // A "Samsung phone case" is not a Samsung phone, even in a Phones category.
  if (item.entityType === 'PRODUCT' && deviceRequest && !requestedAccessory && (
    /\b(?:case|cover|charger|cable|protector|guide|manual|ebook|course|repair|stand|holder|replacement|accessor(?:y|ies))\b/i.test(item.title)
    || /^(?:EBOOK|COURSE|DIGITAL_DOWNLOAD)$/i.test(item.productType ?? '')
  )) return false;
  if (!queryWords.length) return false;
  const words = new Set(aliasTokens([item.title, item.category, ...(item.skills ?? [])].filter(Boolean).join(' ')));
  return queryWords.every(token => tokenVariants(token).some(variant => aliasTokens(variant).every(word => words.has(word))));
}

/** Recheck explicit constraints when fuzzy discovery recall is too broad. */
export function eligibleShoppingItems(items: DiscoveryItem[], state: ConversationState): DiscoveryItem[] {
  const requestedCurrency = state.currency ?? 'NGN';
  return items.filter(item => shoppingRejectionReasons(item, state, requestedCurrency).length === 0);
}

export function shoppingRejectionReasons(item: DiscoveryItem, state: ConversationState, requestedCurrency = state.currency ?? 'NGN'): string[] {
  const reasons: string[] = [];
  if (item.entityType !== state.kind || !isComparisonSource(item.url)) reasons.push('unsupported listing type or source');
  if (state.selectedListingUrls?.length
    ? !state.selectedListingUrls.includes(item.url)
    // An empty query is a browse ("all available products"): no subject was
    // named, so no listing can contradict it — subject evidence is only
    // required when the request actually named one. Same empty-token guard
    // as the excluded-terms check below.
    : aliasTokens(state.query).length > 0 && !matchesShoppingSubject(item, state.query)) reasons.push('not the requested product or service');
  if (state.excludedListingUrls?.includes(item.url) || state.excludedTerms?.some(term => aliasTokens(term).length > 0 && aliasTokens(term).every(token => aliasTokens([item.title, item.category, ...(item.skills ?? [])].join(' ')).includes(token)))) reasons.push('explicitly excluded');
  const price = numeric(item.price);
  if (state.currency && item.currency !== state.currency) reasons.push('different currency');
  if (state.minPrice != null || state.maxPrice != null) {
    if (price == null) reasons.push('price missing');
    else if (item.currency !== requestedCurrency) reasons.push('different currency');
    else if ((state.minPrice != null && price < state.minPrice) || (state.maxPrice != null && price > state.maxPrice)) reasons.push('outside your budget');
  }
  if (state.verifiedOnly && item.verified !== true) reasons.push('vendor not marked verified');
  if (state.inStockOnly && !(numeric(item.stock) != null && item.stock! > 0)) reasons.push(item.stock === 0 ? 'out of stock' : 'stock unknown');
  // Structured availability (a configured gift-card offer carries
  // availabilityStatus instead of stock) is confirmed availability — the
  // same rule the catalogue query applies: non-physical goods do not need
  // a positive stock count.
  if (state.availableOnly && item.entityType === 'PRODUCT' && !(numeric(item.stock) != null && item.stock! > 0) && !item.availabilityStatus) reasons.push('availability not confirmed');
  if (state.city && normalizeAliasText(item.location?.city ?? '') !== normalizeAliasText(state.city)) reasons.push(item.location?.city ? 'different listed location' : 'vendor location unknown');
  return reasons;
}

/** Observations about the checked public pool, never claims about the entire marketplace. */
export function explainShoppingShortfall(items: DiscoveryItem[], state: ConversationState): { reasons: Record<string, number>; answer: string } {
  const reasons: Record<string, number> = {};
  const unique = [...new Map(items.map(item => [item.sourceKey ?? `${item.entityType}:${item.id}`, item])).values()];
  for (const item of unique) for (const reason of shoppingRejectionReasons(item, state)) reasons[reason] = (reasons[reason] ?? 0) + 1;
  const lines = Object.entries(reasons).map(([reason, count]) => `${count} checked listing(s): ${reason}`);
  const next = reasons['vendor location unknown'] ? 'Choose whether to remove the vendor-location filter; delivery coverage is a separate check.'
    : reasons['outside your budget'] ? 'You can choose a different budget; I have not changed it automatically.'
    : reasons['not the requested product or service'] ? 'Try a precise model name or share a WMPC listing link.'
    : 'Try changing one filter or share specific WMPC listing links.';
  return { reasons, answer: `${lines.length ? 'In the bounded public results I checked:\n' + lines.join('\n') : 'No matching public listings were returned in the bounded search; I cannot tell whether more exist elsewhere.'}\n${next} Your requirements remain unchanged.` };
}

const SPEC_KEYS: Record<string, RegExp> = { battery: /^(?:battery|battery capacity|battery life)(?:\s*\([^)]*\))?$/i, camera: /^(?:camera|rear camera|front camera|main camera)(?:\s*\([^)]*\))?$/i, ram: /^(?:ram|memory|ram size)(?:\s*\([^)]*\))?$/i, storage: /^(?:storage|storage capacity|internal storage|rom)(?:\s*\([^)]*\))?$/i, warranty: /^(?:warranty|warranty info|warranty period)$/i };

export function publishedSpecifications(item: DiscoveryItem, requested: string[]): Record<string, string> {
  const specs: Record<string, string> = {};
  for (const [name, value] of Object.entries(item.specifications ?? {}).slice(0, 40)) {
    if (typeof value === 'string' && value.trim() && requested.some(key => SPEC_KEYS[key]?.test(name))) specs[name.slice(0, 80)] = value.slice(0, 300);
  }
  return specs;
}

export function composeSpecificationAnswer(items: DiscoveryItem[], requested: string[]): string {
  if (!items.length) return 'I could not retrieve an eligible public listing for that specification question. Share its WMPC listing link. I have not guessed any specifications.';
  return ['Published listing specifications (not independently tested):', ...items.slice(0, 5).map(item => {
    const specs = publishedSpecifications(item, requested);
    return `${item.title}\n${Object.entries(specs).map(([name, value]) => `• ${name}: ${value}`).join('\n') || '• No requested specifications supplied.'}\nMissing: ${requested.filter(key => !Object.keys(specs).some(name => SPEC_KEYS[key]?.test(name))).join(', ') || 'none of the requested fields'}.\nSource: ${item.url}`;
  }), 'Values are reproduced from public attributes. Different units, test conditions and missing fields prevent a reliable better-battery/camera or quality verdict. Warranty text is a listing claim; confirm its terms before purchase.'].join('\n');
}

export function buildShoppingComparison(items: DiscoveryItem[], state: ConversationState): { rows: ShoppingComparisonRow[]; answer: string } {
  const limit = Math.min(5, Math.max(2, Math.trunc(Number.isFinite(state.comparisonLimit) ? state.comparisonLimit! : 2)));
  const eligible = eligibleShoppingItems(items, state);
  const unique = [...new Map(eligible.map(item => [item.sourceKey ?? `${item.entityType}:${item.id}`, item])).values()];
  const hasRating = (item: DiscoveryItem) => item.ratingCount > 0 && item.rating >= 1 && item.rating <= 5 && Number.isFinite(item.rating);
  const comparable = new Set(unique.map(item => `${item.currency}:${item.priceUnit ?? 'ITEM'}`)).size <= 1;
  // Preserve retrieval order when prices have different currencies or units.
  const ranked = [...unique].sort((a, b) => state.sort === 'rating'
    ? (hasRating(b) ? b.rating : -1) - (hasRating(a) ? a.rating : -1)
    : state.sort === 'price_asc' && comparable ? (numeric(a.price) ?? Infinity) - (numeric(b.price) ?? Infinity) : 0);
  const rows = ranked.slice(0, limit).map(item => {
    const price = numeric(item.price);
    const rating = hasRating(item) ? item.rating : null;
    const stock = numeric(item.stock);
    const reasons = ['Listing title, category or tags support the search terms.'];
    const caveats: string[] = [];
    if (/WMPC demonstration listing|sample marketplace listing/i.test(item.description ?? '')) caveats.push('This listing is labelled as demonstration data; prices and stock are samples, not confirmed live inventory.');
    if (state.maxPrice != null && price != null) reasons.push('Within your stated maximum budget.');
    if (state.minPrice != null && price != null) reasons.push('Meets your stated minimum budget.');
    if (item.verified === true) reasons.push('Vendor is marked verified on WMPC.');
    else caveats.push('Vendor is not marked verified.');
    if (state.city) reasons.push(`Listed location: ${item.location!.city}.`);
    if (stock != null && stock > 0) reasons.push(`Listing reports ${stock} in stock.`);
    else if (item.entityType === 'PRODUCT') caveats.push(stock === 0 ? 'Listing reports out of stock.' : 'Stock count was not supplied.');
    if (price == null) caveats.push('Price was not supplied.');
    if (rating == null) caveats.push('No rated-review evidence was supplied.');
    if (!item.location?.city) caveats.push('Vendor city was not supplied.');
    return {
      id: item.id, sourceKey: item.sourceKey ?? `${item.entityType}:${item.id}`, title: item.title, url: item.url,
      price, currency: item.currency, priceUnit: item.priceUnit ?? null, rating, ratingCount: rating == null ? 0 : item.ratingCount,
      stock, verified: item.verified === true, vendor: item.vendorName ?? null, city: item.location?.city ?? null,
      reasons, caveats, specifications: publishedSpecifications(item, ['battery', 'camera', 'ram', 'storage', 'warranty']),
    };
  });
  if (!rows.length) return { rows, answer: 'I could not verify any comparison candidates against all your search requirements. I have not relaxed your budget, location or vendor filters. Try changing one requirement or share specific WMPC listing links.' };
  const heading = rows.length < 2 ? 'I could verify only one matching listing, so I cannot make a two-item comparison.'
    : `Here are ${rows.length} matching listings from the retrieved results${state.sort === 'rating' ? ', ordered by listed ratings where review counts are supplied' : state.sort === 'price_asc' && comparable ? ', lowest listed price first' : ', in search relevance order'}.`;
  const lines = [heading];
  for (const row of rows) {
    lines.push(`• ${row.title} — ${row.price == null ? 'price not supplied' : formatMoney(row.price, row.currency)}${row.priceUnit ? ` per ${row.priceUnit.toLowerCase()}` : ''}.`);
    if (row.rating != null) lines.push(`  Listed rating: ${row.rating.toFixed(1)}/5 from ${row.ratingCount} review(s).`);
    lines.push(`  Why shown: ${row.reasons.join(' ')}`);
    if (row.caveats.length) lines.push(`  Not verified here: ${row.caveats.join(' ')}`);
    lines.push(`  Source: ${row.url}`);
  }
  if (rows.length < limit && rows.length > 1) lines.push(`Only ${rows.length} eligible listings were returned; you requested ${limit}.`);
  if (!comparable && rows.length > 1) lines.push('Prices use different currencies or billing units, so I have not declared a cheapest option or calculated a price difference.');
  else if (rows.length === 2 && rows.every(row => row.price != null)) {
    if (rows[0].price === rows[1].price) lines.push('These two listings have the same listed price.');
    else {
      const [lower, higher] = rows[0].price! < rows[1].price! ? rows : [rows[1], rows[0]];
      lines.push(`“${lower.title}” has a lower listed price than “${higher.title}” in this comparison.`);
    }
  }
  lines.push('This compares published listing data, not independently verified quality, durability or delivery guarantees. Prices and availability may change; confirm them on the listing before checkout.');
  return { rows, answer: lines.join('\n') };
}


/** User-visible, editable representation of the exact active search constraints. */
export function shoppingControls(state: ConversationState): Array<{ key: string; label: string; removeCommand?: string; editCommand?: string }> {
  const chips = [{ key: 'subject', label: `Subject: ${state.query}`, editCommand: 'Find ' + state.query }];
  const brand = shoppingBrand(state);
  const optional: Array<{ key: string; label: string; removeCommand?: string; editCommand?: string }> = [];
  if (brand) optional.push({ key: 'brand', label: `Brand: ${brand}`, removeCommand: 'Remove brand filter', editCommand: 'Change brand to ' });
  if (state.maxPrice != null || state.minPrice != null) optional.push({ key: 'budget', label: `Budget: ${state.currency ?? 'NGN'} ${state.minPrice ?? 0}–${state.maxPrice ?? 'any'}`, removeCommand: 'Remove budget filter', editCommand: 'Set budget to ' });
  if (state.city) optional.push({ key: 'city', label: `Vendor location: ${state.city}`, removeCommand: 'Remove location filter', editCommand: 'Change city to ' });
  if (state.deliveryCity) optional.push({ key: 'delivery', label: `Delivery destination: ${state.deliveryCity}` });
  if (state.verifiedOnly) optional.push({ key: 'verified', label: 'Verified vendors only', removeCommand: 'Remove verification filter' });
  if (state.excludedTerms?.length || state.excludedListingUrls?.length) optional.push({ key: 'exclusions', label: `Excluded: ${state.excludedTerms?.join(', ') || ''}${state.excludedListingUrls?.length ? ' · ' + state.excludedListingUrls.length + ' listing(s)' : ''}`, removeCommand: 'Remove exclusions filter' });
  return [...chips, ...optional];
}
