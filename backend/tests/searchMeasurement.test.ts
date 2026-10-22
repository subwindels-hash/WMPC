import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createSearchTrackingToken, normalizeMeasuredQuery, parseSearchTrackingToken, summarizeSearchMeasurements } from '../src/services/searchMeasurement.service.js';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

describe('search measurement', () => {
  it('normalizes query language without retaining excess whitespace', () => {
    expect(normalizeMeasuredQuery('  Ankara   Bags ')).toBe('ankara bags');
  });

  it('signs opaque click-attribution tokens and rejects tampering', () => {
    const token = createSearchTrackingToken(42, [101, 102]);
    expect(parseSearchTrackingToken(token)).toEqual({ id: 42, resultIds: new Set([101, 102]) });
    expect(parseSearchTrackingToken(`${token.slice(0, -1)}x`)).toBeNull();
    expect(parseSearchTrackingToken('v1.42.invalid')).toBeNull();
  });

  it('computes observed zero-result, click-through, latency, and query metrics', () => {
    const summary = summarizeSearchMeasurements([
      { query: 'Shoes', normalized_query: 'shoes', results_count: 4, clicked_position: 2, duration_ms: 120 },
      { query: ' shoes ', normalized_query: 'shoes', results_count: 3, clicked_position: null, duration_ms: 80 },
      { query: 'rare item', normalized_query: 'rare item', results_count: 0, clicked_position: null, duration_ms: 100 },
    ]);
    expect(summary).toMatchObject({ totalSearches: 3, zeroResultSearches: 1, zeroResultRate: 33.33, clickedSearches: 1, clickThroughRate: 33.33, averageDurationMs: 100 });
    expect(summary.topQueries[0]).toEqual({ query: 'shoes', searches: 2, zeroResults: 0, clicks: 1 });
    expect(summary.zeroResultQueries[0].query).toBe('rare item');
  });

  it('connects the search request, click endpoint, and protected dashboard', () => {
    const controller = read('backend/src/controllers/search.controller.ts');
    const routes = read('backend/src/routes/search.routes.ts');
    const page = read('frontend/src/app/search/page.tsx');
    const catalog = read('frontend/src/components/search/UnifiedSearchResults.tsx');
    const dashboard = read('frontend/src/app/dashboard/admin/search-quality/page.tsx');
    expect(controller).toContain('recordSearchMeasurement');
    expect(routes).toContain("router.post('/click'");
    expect(routes).toContain("'/measurement', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN')");
    expect(page).toContain('<UnifiedSearchResults');
    expect(catalog).toContain("api.post('/search/click'");
    expect(catalog).toContain('onProductClick={track}');
    expect(dashboard).toContain("api.get('/search/measurement'");
  });
});
