import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

/**
 * Module 14 — the search-index catalog is platform-level (indexes span all
 * tenants; the admin panel reads them across tenants). Post-FORCE an
 * unscoped base read would return zero rows for a platform super-admin
 * (NULL GUC). Constructed directly — the ambient request context always
 * wins inside getServiceContext.
 */
export function searchIndexPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'searchIntelligence.index',
    requestId: undefined,
  };
}

// ============================================================
// Session 19 Step 171 — Search Intelligence Platform (AI Knowledge Base, v4.7 merge)
// Full-text/semantic/vector/hybrid search; autocomplete, spell correction,
// synonyms, suggestions, faceted search, saved/personalized/trending searches,
// search merchandising, AI ranking, multi-language; analytics on success rate,
// zero-result queries, popular queries, conversion, CTR. NL enterprise search
// spans documents/policies/vendors/orders/contracts/conversations/tickets via
// their existing owning modules (Steps 145/151/184/186/126/188) — no new tables.
// ============================================================

export const SEARCHABLE_ENTITIES = ['product','vendor','document','policy','contract','conversation','ticket','order','category','brand'];

export function normalizeQuery(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function tokenize(raw: string): string[] {
  return normalizeQuery(raw).split(' ').filter(Boolean);
}

export function expandSynonyms(term: string, synonymMap: Record<string, string[]>): string[] {
  const t = normalizeQuery(term);
  const out = new Set<string>([t]);
  for (const [k, vals] of Object.entries(synonymMap)) {
    if (t === normalizeQuery(k) || vals.some(v => t === normalizeQuery(v))) {
      out.add(normalizeQuery(k));
      vals.forEach(v => out.add(normalizeQuery(v)));
    }
  }
  return [...out];
}

export function spellCheck(term: string, dictionary: string[]): { corrected: string | null; suggestions: string[] } {
  const t = normalizeQuery(term);
  if (dictionary.some(d => normalizeQuery(d) === t)) return { corrected: null, suggestions: [] };
  const scores = dictionary.map(d => ({ word: d, dist: levenshtein(t, normalizeQuery(d)) }));
  scores.sort((a, b) => a.dist - b.dist);
  const suggestions = scores.slice(0, 3).map(s => s.word);
  const best = scores[0];
  if (best && best.dist <= 2) return { corrected: best.word, suggestions };
  return { corrected: null, suggestions };
}

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(dp[i-1][j] + 1, dp[i][j-1] + 1, dp[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
    }
  }
  return dp[m][n];
}

export function hybridScore(query: string, content: string, title: string | null | undefined, opts: { semanticBoost?: number; titleBoost?: number } = {}): { score: number; matchedTerms: string[]; fullText: number; semantic: number } {
  const qTokens = tokenize(query);
  const contentLower = content.toLowerCase();
  const titleLower = (title ?? '').toLowerCase();
  const matchedTerms = qTokens.filter(t => contentLower.includes(t));
  const fullText = contentLower.includes(normalizeQuery(query)) ? 1 : matchedTerms.length / Math.max(1, qTokens.length);
  const titleHits = qTokens.filter(t => titleLower.includes(t)).length;
  const semantic = titleHits / Math.max(1, qTokens.length);
  const titleBoost = opts.titleBoost ?? 0.25;
  const semanticBoost = opts.semanticBoost ?? 0.3;
  const score = Math.min(100, Math.round((fullText * 0.6 + semantic * semanticBoost + titleHits * titleBoost) * 100));
  return { score, matchedTerms, fullText: Math.round(fullText * 100) / 100, semantic: Math.round(semantic * 100) / 100 };
}

export function rankResults(query: string, results: Array<{ entity_type: string; entity_id: number; content: string; title?: string | null }>): Array<{ entity_type: string; entity_id: number; score: number }> {
  return results
    .map(r => ({ entity_type: r.entity_type, entity_id: r.entity_id, ...hybridScore(query, r.content, r.title) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
}

export function successRate(clicks: number[], impressions: number[]): { ctr: number; success: number; zeroResultRate: number } {
  const totalImp = impressions.reduce((a, b) => a + b, 0);
  const zeroResult = impressions.filter(i => i === 0).length;
  return {
    ctr: totalImp ? Math.round((clicks.reduce((a, b) => a + b, 0) / totalImp) * 1000) / 1000 : 0,
    success: totalImp ? Math.round(((totalImp - zeroResult) / totalImp) * 100) : 0,
    zeroResultRate: totalImp ? Math.round((zeroResult / totalImp) * 100) : 0,
  };
}

export function popularQueries(rows: Array<{ query: string; count: number }>): Array<{ query: string; count: number }> {
  return [...rows].sort((a, b) => b.count - a.count).slice(0, 10);
}

export function autocompleteSuggest(prefix: string, dictionary: string[], max = 5): string[] {
  const p = normalizeQuery(prefix);
  if (!p) return [];
  return dictionary.filter(d => normalizeQuery(d).startsWith(p)).slice(0, max);
}

// ---- Prisma wrappers ----

export async function indexEntity(entityType: string, entityId: number, content: string, title?: string, locale = 'en') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('searchIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.searchIndex.findFirst({ where: { entity_type: entityType, entity_id: entityId } });
  if (existing) {
    return prisma.searchIndex.update({ where: { id: existing.id }, data: { content, title, locale, last_indexed_at: new Date() } });
  }
  return prisma.searchIndex.create({ data: withTenantId({ entity_type: entityType, entity_id: entityId, content, title, locale, is_active: true, last_indexed_at: new Date() }) });
  });}

export async function listSearchIndexes(entityType?: string) {
  // Module 14 — platform-level index catalog read.
  return withTenantContext(searchIndexPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.searchIndex.findMany({ where: entityType ? { entity_type: entityType } : {}, orderBy: { updated_at: 'desc' }, take: 50 });
  });
}

export async function createSynonym(term: string, synonyms: string[], locale = 'en') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('searchIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.searchSynonym.create({ data: withTenantId({ term, synonyms, locale }) });
  });}

export async function createSuggestion(query: string, suggestion: string, weight = 0, locale = 'en') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('searchIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.searchSuggestion.create({ data: withTenantId({ query, suggestion, weight, locale }) });
  });}

export async function saveSearch(userId: number, name: string, query: string, filters?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('searchIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.savedSearch.create({ data: withTenantId({ user_id: userId, name, query, filters: (filters ?? {}) as any }) });
  });}

export async function recordSearchAnalytics(input: { query: string; userId?: number; resultsCount?: number; clickCount?: number; conversion?: boolean; sessionId?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('searchIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.searchAnalytics.create({ data: withTenantId({ query: input.query, user_id: input.userId, results_count: input.resultsCount ?? 0, click_count: input.clickCount ?? 0, conversion: input.conversion ?? false, session_id: input.sessionId }) });
  });}
