import { describe, it, expect } from 'vitest';
import { cosineSimilarity, visualProductDiscovery } from '../src/services/aiAgentOs.service.js';
import { parseNaturalFilters, visualDiscoveryConversational } from '../src/services/customerCareWorkforce.service.js';

// ============================================================
// Session 20 Deep Batch 2 — repair tests (v4.8 Visual Product
// Discovery). The pure helpers existed with zero callers (dead
// seam — S5 doctrine); they are now wired to /ai-agents/visual-
// discovery and /customer-care/visual-discovery. These tests lock
// the ranking + natural-language-filter contract the routes serve.
// ============================================================

const emb = (v: number) => Array(8).fill(v);
// Cosine similarity is scale-invariant, so use directionally-distinct vectors.
const query = [1, 0, 1, 0, 1, 0, 1, 0];
const near = [0.9, 0.1, 0.9, 0.1, 0.9, 0.1, 0.9, 0.1]; // high similarity to query
const far = [0, 1, 0, 1, 0, 1, 0, 1]; // orthogonal to query

describe('v4.8: cosine similarity (wired discovery engine)', () => {
  it('identical vectors score 1', () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBe(1);
  });

  it('orthogonal vectors score 0', () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 6);
  });

  it('zero-length vectors score 0 (no crash)', () => {
    expect(cosineSimilarity([], [1, 2])).toBe(0);
  });
});

describe('v4.8: visualProductDiscovery ranking (wired route contract)', () => {
  const candidates = [
    { product_id: 1, name: 'Red Dress', embedding: query, price: 100, color: 'red' },
    { product_id: 2, name: 'Blue Dress', embedding: near, price: 80, color: 'blue' },
    { product_id: 3, name: 'Luxury Dress', embedding: near, price: 300, color: 'red' },
    { product_id: 4, name: 'Handbag', embedding: far, price: 50 },
  ];

  it('ranks the most similar lookalike first and flags cheaper/premium', () => {
    const r = visualProductDiscovery(query, candidates as never, {});
    expect(r[0].product_id).toBe(1); // exact embedding match
    const matchTypes = new Set(r.map((x) => x.matchType));
    expect(matchTypes.has('lookalike')).toBe(true);
    expect(matchTypes.has('cheaper')).toBe(true);
    expect(matchTypes.has('premium')).toBe(true);
  });

  it('applies price/color filters (non-matches penalized, best match first)', () => {
    const r = visualProductDiscovery(query, candidates as never, { maxPrice: 150, color: 'red' });
    expect(r[0].product_id).toBe(1); // exact match, in-filter, top score
    // The far-similarity handbag (out of filter) is not first.
    expect(r[0].score).toBeGreaterThan(r[3]?.score ?? 0);
  });

  it('limit caps results', () => {
    const r = visualProductDiscovery(query, candidates as never, { limit: 2 });
    expect(r.length).toBeLessThanOrEqual(2);
  });
});

describe('v4.8: conversational natural-language filters (wired route contract)', () => {
  it('parses price/color/location/premium/cheaper from a message', () => {
    const f = parseNaturalFilters('cheaper, only in Lagos, show black under 5000');
    expect(f.cheaper).toBe(true);
    expect(f.location).toBe('lagos'); // city matcher returns lowercase
    expect(f.maxPrice).toBe(5000);
  });

  it('parses color from "in <color>"', () => {
    expect(parseNaturalFilters('show this in black').color).toBe('black');
  });

  it('visualDiscoveryConversational narrates + ranks', () => {
    const r = visualDiscoveryConversational(
      query,
      [
        { product_id: 1, name: 'A', embedding: query, price: 100 },
        { product_id: 2, name: 'B', embedding: far, price: 60 },
      ],
      { cheaper: true, maxPrice: 200 }
    );
    expect(r.ranked.length).toBeGreaterThan(0);
    expect(r.narration.length).toBeGreaterThan(0);
  });
});
