import { createHmac, timingSafeEqual } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { withTenantContext, withTenantId } from '../config/database.js';
import { env } from '../config/env.js';
import { searchPlatformContext } from './search.service.js';

const TOKEN_VERSION = 'v1';

export interface SearchMeasurementRow {
  query: string;
  normalized_query: string | null;
  results_count: number;
  clicked_position: number | null;
  duration_ms: number | null;
}

export function normalizeMeasuredQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 200);
}

function signature(payload: string): string {
  return createHmac('sha256', env.JWT_ACCESS_SECRET).update(payload).digest('base64url');
}

export function createSearchTrackingToken(id: number, resultIds: number[] = []): string {
  const compactIds = [...new Set(resultIds.filter((value) => Number.isSafeInteger(value) && value > 0))].join(',');
  const payload = `${TOKEN_VERSION}.${id}.${compactIds}`;
  return `${payload}.${signature(payload)}`;
}

export function parseSearchTrackingToken(token: string): { id: number; resultIds: Set<number> } | null {
  const [version, rawId, rawResultIds, supplied] = token.split('.');
  if (version !== TOKEN_VERSION || !/^\d+$/.test(rawId ?? '') || !supplied) return null;
  const payload = `${version}.${rawId}.${rawResultIds ?? ''}`;
  const expected = signature(payload);
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const resultIds = new Set((rawResultIds ?? '').split(',').filter(Boolean).map(Number).filter((value) => Number.isSafeInteger(value) && value > 0));
  return { id, resultIds };
}

export async function recordSearchMeasurement(input: {
  query: string;
  userId?: number;
  resultsCount: number;
  durationMs: number;
  filters?: Record<string, unknown>;
  searchType?: string;
  resultIds?: number[];
}): Promise<string | null> {
  const normalized = normalizeMeasuredQuery(input.query);
  if (!normalized) return null;
  return withTenantContext(searchPlatformContext(), async (dbtx) => {
    const row = await dbtx.searchQuery.create({ data: withTenantId({
      query: input.query.trim().slice(0, 200),
      normalized_query: normalized,
      user_id: input.userId,
      results_count: Math.max(0, input.resultsCount),
      zero_results: input.resultsCount === 0,
      duration_ms: Math.max(0, input.durationMs),
      filters: (input.filters ?? {}) as Prisma.InputJsonValue,
      search_type: input.searchType ?? 'FULL_TEXT',
    }) });
    return createSearchTrackingToken(row.id, input.resultIds);
  });
}

export async function recordSearchClick(token: string, productId: number, position: number): Promise<boolean> {
  const attribution = parseSearchTrackingToken(token);
  if (!attribution || !attribution.resultIds.has(productId)) return false;
  return withTenantContext(searchPlatformContext(), async (dbtx) => {
    const product = await dbtx.product.findFirst({ where: { id: productId, status: 'ACTIVE' }, select: { id: true } });
    if (!product) return false;
    const updated = await dbtx.searchQuery.updateMany({
      where: { id: attribution.id, clicked_position: null },
      data: { clicked_position: Math.max(1, position), clicked_entity_type: 'product', clicked_entity_id: productId },
    });
    return updated.count === 1;
  });
}

export function summarizeSearchMeasurements(rows: SearchMeasurementRow[]) {
  const totalSearches = rows.length;
  const zeroResultSearches = rows.filter((row) => row.results_count === 0).length;
  const clickedSearches = rows.filter((row) => row.clicked_position != null).length;
  const measuredDurations = rows.map((row) => row.duration_ms).filter((value): value is number => value != null);
  const queryStats = new Map<string, { query: string; searches: number; zeroResults: number; clicks: number }>();
  for (const row of rows) {
    const key = row.normalized_query || normalizeMeasuredQuery(row.query);
    const current = queryStats.get(key) ?? { query: key, searches: 0, zeroResults: 0, clicks: 0 };
    current.searches += 1;
    if (row.results_count === 0) current.zeroResults += 1;
    if (row.clicked_position != null) current.clicks += 1;
    queryStats.set(key, current);
  }
  return {
    totalSearches,
    zeroResultSearches,
    zeroResultRate: totalSearches ? Math.round((zeroResultSearches / totalSearches) * 10_000) / 100 : 0,
    clickedSearches,
    clickThroughRate: totalSearches ? Math.round((clickedSearches / totalSearches) * 10_000) / 100 : 0,
    averageDurationMs: measuredDurations.length ? Math.round(measuredDurations.reduce((sum, value) => sum + value, 0) / measuredDurations.length) : 0,
    topQueries: [...queryStats.values()].sort((a, b) => b.searches - a.searches || a.query.localeCompare(b.query)).slice(0, 10),
    zeroResultQueries: [...queryStats.values()].filter((item) => item.zeroResults > 0).sort((a, b) => b.zeroResults - a.zeroResults || a.query.localeCompare(b.query)).slice(0, 10),
  };
}

export async function getSearchMeasurementSummary(days: number) {
  const since = new Date(Date.now() - days * 86_400_000);
  return withTenantContext(searchPlatformContext(), async (dbtx) => {
    const rows = await dbtx.searchQuery.findMany({
      where: { created_at: { gte: since } },
      select: { query: true, normalized_query: true, results_count: true, clicked_position: true, duration_ms: true },
      orderBy: { created_at: 'desc' },
      take: 10_000,
    });
    return { periodDays: days, since, sampleCapped: rows.length === 10_000, ...summarizeSearchMeasurements(rows) };
  });
}
