import { withFreshTenantContext } from '../config/database.js';
import { pageBuilderPlatformContext } from './pageBuilder.service.js';
import { learnedAliasVariants } from './searchLearning.service.js';
import { aliasMatchTier, aliasTokens, normalizeAliasText, tokenVariants, type AliasMatchTier } from './searchAlias.service.js';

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

export async function resolveName(
  query: string,
  options: { entityTypes?: string[]; limit?: number; ambiguousMargin?: number; allowSingleToken?: boolean } = {},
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

  const types = options.entityTypes?.length ? options.entityTypes : DEFAULT_TYPES;
  const select = { entity_type: true, entity_id: true, title: true, aliases: true, embedding: true };
  const rows = await withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    const exact = await db.searchIndex.findMany({
      where: { is_active: true, entity_type: { in: types }, aliases: { hasSome: [...expanded] } },
      select,
      take: 120,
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
    return [...exact, ...near.filter((row) => !seen.has(`${row.entity_type}:${row.entity_id}`))];
  }).catch(() => [] as Array<{ entity_type: string; entity_id: number; title: string | null; aliases: string[]; embedding: unknown }>);

  const scored: NameMatch[] = [];
  for (const row of rows) {
    const title = row.title ?? '';
    if (!title) continue;
    const match = aliasMatchTier(query, row.aliases ?? [], title, { queryVariants: learned });
    if (!match) continue;
    const meta = (row.embedding ?? {}) as { canonicalUrl?: string; visibility?: string; allowedRoles?: string[] };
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
    });
  }

  // Rank: evidence tier, then coverage, then a specificity bonus for records whose
  // name is a closer match to the query length (so "Baby Food" beats a long
  // category name when the customer says "baby food").
  const queryLength = tokens.length;
  const ranked = scored
    .map((match) => {
      const nameLength = aliasTokens(match.title).length;
      const specificity = queryLength / Math.max(nameLength, 1);
      const exactName = normalizeAliasText(match.title) === normalizeAliasText(query) ? 1 : 0;
      return { ...match, rank: match.tier * 1000 + exactName * 500 + Math.round(specificity * 40) - match.score };
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ rank: _rank, ...match }) => match);

  if (!ranked.length) return { ...empty, expandedTokens: [...expanded] };

  const limit = Math.min(Math.max(options.limit ?? 6, 1), 20);
  const margin = options.ambiguousMargin ?? 0.05;
  const best = ranked[0];
  const contenders = ranked.filter((match) => match.tier === best.tier && Math.abs(match.score - best.score) <= margin);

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
