import { prisma, withTenantId } from '../config/database.js';
import { aliasTokens, normalizeAliasText, editDistance } from './searchAlias.service.js';

/**
 * Learning from what customers actually type (§11 of the request, §17 of the docs).
 *
 * The rule that shapes everything here: **learning is aggregate and anonymous.**
 * We read counts over `search_analytics` and never a person's message. Nothing in
 * this module can see who asked, and nothing it produces is public knowledge — it
 * produces *candidates* for a human to accept, because a single odd query should
 * not silently become a synonym for a whole category.
 *
 * Three signals are mined:
 *   • zero-result queries — what customers ask for that the site cannot find,
 *   • frequent queries — what wording they prefer over the official name,
 *   • near-miss queries — spellings one or two edits from a real alias.
 */

export interface QueryInsight {
  query: string;
  count: number;
  zeroResultCount: number;
  /** A real record this query could plausibly mean, when one is close enough. */
  suggestion?: { title: string; entityType: string; entityId: number; reason: 'prefix' | 'typo' | 'alias' };
}

/** Queries typed at least this often are worth reviewing. */
const MIN_OCCURRENCES = 2;
/** Cap so a noisy day cannot produce thousands of suggestions. */
const MAX_INSIGHTS = 40;

export interface QueryInsightOptions {
  limit?: number;
  sinceDays?: number;
  minOccurrences?: number;
}

/**
 * Aggregate anonymised query statistics, and attach a verified candidate record
 * where one exists. Only aggregates leave this function — no user or session id.
 */
export async function getQueryInsights(options: QueryInsightOptions = {}): Promise<QueryInsight[]> {
  const limit = Math.min(Math.max(options.limit ?? 20, 1), MAX_INSIGHTS);
  const minOccurrences = Math.max(options.minOccurrences ?? MIN_OCCURRENCES, 1);
  const since = new Date(Date.now() - (options.sinceDays ?? 30) * 24 * 60 * 60 * 1000);

  const rows = await prisma.searchAnalytics.groupBy({
    by: ['query'],
    where: { created_at: { gte: since } },
    _count: { _all: true },
    _min: { results_count: true },
    orderBy: { _count: { query: 'desc' } },
    take: 200,
  }).catch(() => [] as Array<{ query: string; _count: { _all: number }; _min: { results_count: number | null } }>);

  // Zero-result counts need a second pass: groupBy cannot filter per row.
  const zeroRows = await prisma.searchAnalytics.groupBy({
    by: ['query'],
    where: { created_at: { gte: since }, results_count: 0 },
    _count: { _all: true },
  }).catch(() => [] as Array<{ query: string; _count: { _all: number } }>);
  const zeroByQuery = new Map(zeroRows.map((row) => [normalizeAliasText(row.query), row._count._all]));

  const insights: QueryInsight[] = [];
  for (const row of rows) {
    const count = row._count._all;
    if (count < minOccurrences) continue;
    const insight: QueryInsight = {
      query: row.query,
      count,
      zeroResultCount: zeroByQuery.get(normalizeAliasText(row.query)) ?? 0,
    };
    insights.push(insight);
  }

  // Attach a candidate record for the queries that had no results — those are the
  // ones where a synonym would actually help.
  const needCandidate = insights.filter((insight) => insight.zeroResultCount > 0).slice(0, limit);
  for (const insight of needCandidate) {
    insight.suggestion = await suggestRecordForQuery(insight.query);
  }

  return insights
    .sort((a, b) => (b.zeroResultCount - a.zeroResultCount) || (b.count - a.count))
    .slice(0, limit);
}

/** Find a real indexed record a query plausibly means, using aliases already built. */
async function suggestRecordForQuery(query: string): Promise<QueryInsight['suggestion']> {
  const tokens = aliasTokens(query);
  if (!tokens.length) return undefined;
  const longest = [...tokens].sort((a, b) => b.length - a.length)[0];
  const prefix = longest.slice(0, Math.max(3, Math.min(5, longest.length - 1)));

  const rows = await prisma.searchIndex.findMany({
    where: { is_active: true, aliases: { hasSome: [...tokens, prefix] } },
    select: { title: true, entity_type: true, entity_id: true, aliases: true },
    take: 25,
  }).catch(() => [] as Array<{ title: string | null; entity_type: string; entity_id: number; aliases: string[] }>);

  for (const row of rows) {
    if (!row.title) continue;
    const aliasSet = new Set(row.aliases.map(normalizeAliasText));
    if (aliasSet.has(normalizeAliasText(query))) {
      return { title: row.title, entityType: row.entity_type, entityId: row.entity_id, reason: 'alias' };
    }
    const pool = new Set<string>();
    for (const alias of aliasSet) for (const token of alias.split(' ')) pool.add(token);
    if ([...pool].some((token) => token.startsWith(prefix))) {
      return { title: row.title, entityType: row.entity_type, entityId: row.entity_id, reason: 'prefix' };
    }
    const nearMiss = tokens.some((token) => token.length >= 5 && [...pool].some((candidate) => editDistance(token, candidate, 2) <= (token.length >= 8 ? 2 : 1)));
    if (nearMiss) {
      return { title: row.title, entityType: row.entity_type, entityId: row.entity_id, reason: 'typo' };
    }
  }
  return undefined;
}

export interface AcceptAliasInput {
  term: string;
  synonyms: string[];
  actorId: number;
  reason?: string;
}

/**
 * Accept a learned alias into the synonym table — a human decision, recorded with
 * who made it and why. This is the only path from observation to behaviour.
 */
export async function acceptLearnedAlias(input: AcceptAliasInput): Promise<{ term: string; synonyms: string[]; created: boolean }> {
  const term = normalizeAliasText(input.term);
  const synonyms = [...new Set(input.synonyms.map(normalizeAliasText).filter((value) => value.length >= 2))];
  if (!term || !synonyms.length) throw new Error('A term and at least one synonym are required');

  const existing = await prisma.searchSynonym.findFirst({ where: { term, locale: 'en' } });
  if (existing) {
    const merged = [...new Set([...(existing.synonyms ?? []), ...synonyms])];
    await prisma.searchSynonym.update({ where: { id: existing.id }, data: { synonyms: merged, is_active: true } });
    console.log(`[search-learning] alias accepted by ${input.actorId}: "${term}" → ${merged.join(', ')} (${input.reason ?? 'no reason given'})`);
    return { term, synonyms: merged, created: false };
  }
  await prisma.searchSynonym.create({ data: withTenantId({ term, synonyms, locale: 'en', is_active: true }) });
  console.log(`[search-learning] alias created by ${input.actorId}: "${term}" → ${synonyms.join(', ')} (${input.reason ?? 'no reason given'})`);
  return { term, synonyms, created: true };
}

/** Active learned synonyms, for the console. */
export async function listLearnedAliases(limit = 50) {
  return prisma.searchSynonym.findMany({
    where: { is_active: true },
    select: { id: true, term: true, synonyms: true, locale: true, created_at: true },
    orderBy: { created_at: 'desc' },
    take: Math.min(Math.max(limit, 1), 200),
  }).catch(() => []);
}

/**
 * Learned synonyms as query-expansion variants.
 *
 * Cached for a minute: these are read on the hot path of name resolution, and an
 * operator accepting a new alias should not require a restart to see it work.
 */
let learnedCache: { at: number; map: Map<string, string[]> } | null = null;

export async function learnedAliasVariants(): Promise<Map<string, string[]>> {
  const now = Date.now();
  if (learnedCache && now - learnedCache.at < 60_000) return learnedCache.map;
  const rows = await prisma.searchSynonym.findMany({
    where: { is_active: true, locale: 'en' },
    select: { term: true, synonyms: true },
  }).catch(() => [] as Array<{ term: string; synonyms: string[] }>);
  const map = new Map<string, string[]>();
  for (const row of rows) {
    const key = normalizeAliasText(row.term);
    if (!key) continue;
    const values = (row.synonyms ?? []).map(normalizeAliasText).filter(Boolean);
    if (values.length) map.set(key, values);
  }
  learnedCache = { at: now, map };
  return map;
}

export function resetLearnedAliasCacheForTest(): void {
  learnedCache = null;
}

/**
 * Record a query that found nothing, anonymously.
 *
 * Only the parsed search term is stored — never the customer's message, never an
 * id. Digits are refused outright so an order or phone number cannot leak into an
 * analytics row that later gets reviewed.
 */
export async function recordZeroResultQuery(query: string): Promise<void> {
  const term = normalizeAliasText(query).slice(0, 80);
  if (term.length < 2 || /\d/.test(term)) return;
  // A whole sentence is not a search term; keep the feed to short phrases.
  if (term.split(' ').length > 8) return;
  await prisma.searchAnalytics.create({
    // Every tenant-bound write carries the tenant, or FORCE RLS would reject it
    // the moment this table is cut over.
    data: withTenantId({ query: term, results_count: 0, click_count: 0, conversion: false, session_id: null, user_id: null }),
  }).catch(() => undefined);
}
