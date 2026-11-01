import { withFreshTenantContext } from '../config/database.js';
import { pageBuilderPlatformContext } from './pageBuilder.service.js';
import { learnedAliasVariants } from './searchLearning.service.js';
import { aliasMatchTier, aliasTokens, damerauDistance, normalizeAliasText, singularize, tokenVariants, type AliasMatchTier } from './searchAlias.service.js';

/**
 * "The customer searches using the name they know; the AI answers with the name
 * the website uses."
 *
 * This resolves a customer phrase against records that already exist, using the
 * aliases built in searchAlias.service.ts. It is a *lookup*, not a generator: it
 * can only ever return a row that is in the index and active, and it never
 * synthesises a name, price or product.
 *
 * Evidence tiers (see aliasMatchTier): exact name → all tokens present → partial
 * name → abbreviation expansion → typo tolerance. Ties are reported as ambiguity
 * instead of being broken arbitrarily, because silently picking one of nineteen
 * "baby" categories is how a shopper ends up somewhere they never asked for.
 */

export interface NameMatch {
  entityType: string;
  entityId: number;
  title: string;
  canonicalUrl: string | null;
  tier: AliasMatchTier;
  score: number;
  matchedAlias: string;
  /**
   * Who may open the page. Public pages can be linked outright; AUTHENTICATED
   * pages exist but need a signed-in account, and ROLE_RESTRICTED records are
   * filtered out before they reach a customer-facing caller (§11 security).
   */
  visibility?: 'PUBLIC' | 'AUTHENTICATED' | 'ROLE_RESTRICTED';
  /** One-line purpose of the record, when the index carries it — §4 asks for
   *  what the page is used for, not only its name. */
  excerpt?: string;
}

export interface NameResolution {
  query: string;
  /** Tokens after abbreviation/synonym expansion, for diagnostics. */
  expandedTokens: string[];
  matches: NameMatch[];
  /** True when several records are equally good — the caller must ask. */
  ambiguous: boolean;
  /** 'resolved' | 'ambiguous' | 'none' */
  status: 'resolved' | 'ambiguous' | 'none';
  /** Why this is ambiguous, in words that can be shown to a customer. */
  reason?: string;
}

const DEFAULT_TYPES = ['PRODUCT_CATEGORY', 'PRODUCT', 'VENDOR_STORE', 'STATIC_PAGE', 'WEBSITE_PAGE', 'FAQ_ITEM', 'STATIC_HELP_ARTICLE', 'BLOG_POST', 'EVENT', 'ANNOUNCEMENT', 'PROMOTION'];

/** Names that are so generic they must never drive a lookup alone. */
const GENERIC_SINGLE_TOKENS = new Set(['all', 'new', 'sale', 'best', 'top', 'show', 'get', 'find', 'need', 'want', 'the']);


/**
 * The alias vocabulary the index actually holds, cached for a minute.
 *
 * Used only to correct misspellings: a token that matches no stored alias is
 * compared against every alias token within a small Damerau distance. Bounded
 * (length >= 4, distance 1, or 2 for 8+ letters) so short words are never fuzzed
 * and the cost stays trivial at this catalogue size.
 */
const VOCABULARY_TTL_MS = 60_000;
let vocabularyCache: { at: number; tokens: string[] } | null = null;

export async function aliasVocabulary(): Promise<string[]> {
  const now = Date.now();
  if (vocabularyCache && now - vocabularyCache.at < VOCABULARY_TTL_MS) return vocabularyCache.tokens;
  const rows = await withFreshTenantContext(pageBuilderPlatformContext(), (db) =>
    db.searchIndex.findMany({ where: { is_active: true }, select: { aliases: true }, take: 4000 })
  ).catch(() => [] as Array<{ aliases: string[] }>);
  // Raw words, NOT aliasTokens: the token filter drops stopwords like "about"
  // and "my", which are exactly the words in page names such as "About WMPC" and
  // "My orders". Without them "Aobut" had no candidate to correct to.
  const tokens = [...new Set(
    rows.flatMap((row) => row.aliases ?? [])
      .flatMap((alias) => alias.toLowerCase().split(/[^a-z0-9]+/))
      .filter((word) => word.length >= 3),
  )];
  vocabularyCache = { at: now, tokens };
  return tokens;
}

async function spelledCorrections(tokens: string[], known: Set<string>): Promise<Map<string, string[]>> {
  // Four letters is the floor: "trms", "odrer", "cart" are typos people make.
  // Below that the candidate space is too dense to be safe.
  const unknown = tokens.filter((token) => token.length >= 4 && !known.has(token));
  if (!unknown.length) return new Map();
  const vocabulary = await aliasVocabulary();
  const knownTokens = new Set(vocabulary);
  const out = new Map<string, string[]>();
  for (const token of unknown) {
    if (knownTokens.has(token)) continue;
    const maxDistance = token.length >= 8 ? 2 : 1;
    const fixes = vocabulary.filter((candidate) =>
      Math.abs(candidate.length - token.length) <= maxDistance
      // At four letters only a dropped letter counts ("trms" → "terms"). Allowing
      // a swap between two four-letter words turned ordinary short queries into
      // confident corrections to unrelated pages.
      && (token.length > 4 || candidate.length > token.length)
      && damerauDistance(token, candidate, maxDistance) <= maxDistance);
    if (fixes.length) out.set(token, fixes.slice(0, 4));
  }
  return out;
}

export async function resolveName(
  query: string,
  options: {
    entityTypes?: string[];
    limit?: number;
    ambiguousMargin?: number;
    allowSingleToken?: boolean;
    /**
     * §19 — when the whole query is a known page intent ("pay", "my orders"), the
     * concept's own page wins over a record that merely contains the word.
     */
    preferHrefPatterns?: RegExp[];
  } = {},
): Promise<NameResolution> {
  const empty: NameResolution = { query, expandedTokens: [], matches: [], ambiguous: false, status: 'none' };
  const tokens = aliasTokens(query);
  if (!tokens.length) return empty;
  if (tokens.length === 1 && GENERIC_SINGLE_TOKENS.has(tokens[0]) && !options.allowSingleToken) return empty;

  const expanded = new Set<string>();
  for (const token of tokens) for (const variant of tokenVariants(token)) expanded.add(variant);
  // Aliases an operator has accepted from the learning loop (§11): a term the
  // static dictionary does not know, promoted because real customers used it.
  const learned = await learnedAliasVariants().catch(() => new Map<string, string[]>());
  for (const token of tokens) {
    for (const synonym of learned.get(token) ?? []) expanded.add(synonym);
  }
  // §19 — a misspelt word must still find its rows. Alias lookup is an exact
  // match, so "Trems" never loaded the Terms page at all and the typo tier inside
  // aliasMatchTier had nothing to fuzz. The corrections below are added to BOTH
  // the candidate fetch and the tier comparison, so the row is found and then
  // scored as a typo rather than an exact hit.
  // "Known" must mean an ALTERNATIVE spelling/expansion, never the token itself —
  // expanded starts from tokenVariants, which includes the raw token, so passing
  // it directly made every token look known and skipped spelling entirely.
  const knownVariants = new Set([...expanded].filter((variant) => !tokens.includes(variant)));
  const corrections = await spelledCorrections(tokens, knownVariants).catch(() => new Map<string, string[]>());
  for (const token of tokens) {
    for (const fix of corrections.get(token) ?? []) expanded.add(fix);
  }
  const variantsForTiers = new Map<string, string[]>(learned);
  for (const [token, fixes] of corrections) {
    variantsForTiers.set(token, [...new Set([...(variantsForTiers.get(token) ?? []), ...fixes])]);
  }

  const types = options.entityTypes?.length ? options.entityTypes : DEFAULT_TYPES;
  const select = { entity_type: true, entity_id: true, title: true, aliases: true, embedding: true };
  const correctedWords = [...new Set(tokens.flatMap((token) => corrections.get(token) ?? []))];
  const rows = await withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    const exact = await db.searchIndex.findMany({
      where: { is_active: true, entity_type: { in: types }, aliases: { hasSome: [...expanded] } },
      select,
      // Wider than before: after a spelling correction a common word can be
      // shared by many rows, and the row the customer actually named must not be
      // cut off by an unordered limit.
      take: 300,
    });
    if (exact.length >= 2) return exact;

    // Typo recovery. A misspelt query ("macboo", "vendr") shares no alias with the
    // record, so `aliases hasSome` cannot find it — the edit-distance comparison
    // happens later, in application code, and needs a candidate to compare. A
    // prefix probe on the longest token supplies that candidate without scanning
    // the whole index.
    const longest = [...tokens].sort((a, b) => b.length - a.length)[0];
    const prefix = longest.slice(0, Math.max(4, Math.min(5, longest.length - 1)));
    const near = await db.searchIndex.findMany({
      where: { is_active: true, entity_type: { in: types }, title: { contains: prefix, mode: 'insensitive' } },
      select,
      take: 40,
    });
    const seen = new Set(exact.map((row) => `${row.entity_type}:${row.entity_id}`));
    const collected = [...exact, ...near.filter((row) => !seen.has(`${row.entity_type}:${row.entity_id}`))];
    // Spelling recovery: a corrected word that appears in a page's own TITLE is
    // the record the customer meant ("Aobut" → about → "About WMPC"), and that
    // word may not survive in the alias list (stopwords are filtered there).
    for (const word of correctedWords) {
      if (collected.length >= 200) break;
      const hits = await db.searchIndex.findMany({
        where: { is_active: true, entity_type: { in: types }, title: { contains: word, mode: 'insensitive' } },
        select,
        take: 20,
      });
      for (const row of hits) {
        const key = `${row.entity_type}:${row.entity_id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        collected.push(row);
      }
    }
    return collected;
  }).catch(() => [] as Array<{ entity_type: string; entity_id: number; title: string | null; aliases: string[]; embedding: unknown }>);

  const scored: NameMatch[] = [];
  for (const row of rows) {
    const title = row.title ?? '';
    if (!title) continue;
    const match = aliasMatchTier(query, row.aliases ?? [], title, { queryVariants: variantsForTiers });
    if (!match) continue;
    const meta = (row.embedding ?? {}) as { canonicalUrl?: string; visibility?: string; allowedRoles?: string[]; excerpt?: string };
    // Role-restricted records are not customer-facing knowledge (§11 security).
    if (meta.visibility === 'ROLE_RESTRICTED' && !(meta.allowedRoles ?? []).includes('CUSTOMER')) continue;
    scored.push({
      entityType: row.entity_type,
      entityId: row.entity_id,
      title,
      canonicalUrl: meta.canonicalUrl ?? null,
      tier: match.tier,
      score: match.score,
      matchedAlias: match.matchedAlias,
      visibility: (meta.visibility as 'PUBLIC' | 'AUTHENTICATED' | 'ROLE_RESTRICTED' | undefined) ?? undefined,
      excerpt: typeof meta.excerpt === 'string' && meta.excerpt.trim() ? meta.excerpt.trim() : undefined,
    });
  }

  // Rank: evidence tier, then coverage, then a specificity bonus for records whose
  // name is a closer match to the query length (so "Baby Food" beats a long
  // category name when the customer says "baby food").
  const queryLength = tokens.length;
  const rankedAll = scored
    .map((match) => {
      const nameLength = aliasTokens(match.title).length;
      const specificity = queryLength / Math.max(nameLength, 1);
      const exactName = normalizeAliasText(match.title) === normalizeAliasText(query) ? 1 : 0;
      // A corrected spelling that lands in the record's own NAME is the record the
      // customer meant: "Pirvacy" belongs to "Privacy policy", not to whichever
      // help article also happens to mention privacy.
      const nameWords = new Set(aliasTokens(match.title).map((word) => singularize(word)));
      const correctionInName = correctedWords.some((word) => nameWords.has(singularize(word))) ? 1 : 0;
      return { ...match, rank: match.tier * 1000 + exactName * 500 + correctionInName * 260 + Math.round(specificity * 40) - match.score };
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ rank: _rank, ...match }) => match);

  // One destination per URL. The index also stores the links that appear inside a
  // page ("Contact us", "Contact support", "Talk to sales" all pointing at
  // /contact); treating them as separate answers produced a fake "which one did
  // you mean?" listing four names for one page. The best-scoring title wins.
  const seenUrls = new Set<string>();
  const ranked = rankedAll.filter((match) => {
    const destination = match.canonicalUrl ?? `${match.entityType}:${match.entityId}`;
    if (seenUrls.has(destination)) return false;
    seenUrls.add(destination);
    return true;
  });

  if (!ranked.length) return { ...empty, expandedTokens: [...expanded] };

  /**
   * §19 — a whole-query intent phrase outranks an incidental word match. "pay"
   * is the checkout concept's own phrasing, but it is also the first word of the
   * real page "Buy now, pay later"; without this the shopper asking to pay was
   * sent to the instalments page, while the concept's page sat one rank below.
   */
  const preferred = options.preferHrefPatterns?.length
    ? ranked.filter((match) => match.canonicalUrl && options.preferHrefPatterns!.some((pattern) => pattern.test(match.canonicalUrl!.split('?')[0])))
    : [];
  // §4 — when several pages serve the same intent but only one of them is
  // reachable without an account, the reachable one is the destination. ("open a
  // store" matches the public Sell on WMPC page and the vendor registration form,
  // which needs an account.) If more than one is public the tie stays a tie, and
  // the caller asks.
  const preferredPublic = preferred.filter((match) => (match.visibility ?? 'PUBLIC') === 'PUBLIC');
  const preferredForChoice = preferredPublic.length === 1 ? preferredPublic : preferred;
  const rankedForChoice = preferred.length ? preferredForChoice : ranked;

  const limit = Math.min(Math.max(options.limit ?? 6, 1), 20);
  const margin = options.ambiguousMargin ?? 0.05;
  const best = rankedForChoice[0];
  const contenders = rankedForChoice.filter((match) => match.tier === best.tier && Math.abs(match.score - best.score) <= margin);

  // An exact official-name match is decisive even if other records share a token.
  const exactOfficial = contenders.filter((match) => normalizeAliasText(match.title) === normalizeAliasText(query));
  const distinctContenders = new Set(contenders.map((match) => `${match.entityType}:${match.entityId}`));

  if (exactOfficial.length === 1) {
    return { query, expandedTokens: [...expanded], matches: [exactOfficial[0]], ambiguous: false, status: 'resolved' };
  }

  if (distinctContenders.size > 1 && contenders.length > 1) {
    const chosen = contenders.slice(0, limit);
    const types = [...new Set(chosen.map((match) => labelForType(match.entityType)))];
    return {
      query,
      expandedTokens: [...expanded],
      matches: chosen,
      ambiguous: true,
      status: 'ambiguous',
      reason: `“${query}” matches ${chosen.length} different ${types.length === 1 ? types[0] : 'records'} — which one did you mean?`,
    };
  }

  return { query, expandedTokens: [...expanded], matches: [best], ambiguous: false, status: 'resolved' };
}

/** Human label for an entity type, used when asking a customer to disambiguate. */
export function labelForType(entityType: string): string {
  switch (entityType) {
    case 'PRODUCT_CATEGORY': return 'categories';
    case 'PRODUCT': return 'products';
    case 'VENDOR_STORE': return 'vendors';
    case 'STATIC_PAGE':
    case 'WEBSITE_PAGE':
    case 'LANDING_PAGE':
    case 'BUILDER_PAGE': return 'pages';
    case 'FAQ_ITEM': return 'FAQs';
    case 'STATIC_HELP_ARTICLE':
    case 'HELP_ARTICLE': return 'help articles';
    case 'BLOG_POST': return 'blog posts';
    case 'EVENT': return 'events';
    case 'ANNOUNCEMENT': return 'announcements';
    case 'PROMOTION': return 'promotions';
    default: return 'records';
  }
}
