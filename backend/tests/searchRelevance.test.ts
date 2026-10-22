import { describe, it, expect } from 'vitest';
import { expandMarketplaceQuery, levenshteinAtMostOne, relevanceScore, sortByRelevance } from '../src/services/search.service.js';

const base = {
  tags: [],
  category: null,
  vendor: null,
  average_rating: 0,
  rating_count: 0,
  sales_count: 0,
  created_at: new Date('2026-01-01'),
};

describe('Search relevance boosting', () => {
  it('ranks exact title above partial title', () => {
    const exact = { ...base, name: 'Wireless Headphones', description: '', tags: [] };
    const partial = { ...base, name: 'Headphones with Wireless Case', description: '', tags: [] };
    expect(relevanceScore(exact, 'wireless headphones')).toBeGreaterThan(relevanceScore(partial, 'wireless headphones'));
  });

  it('ranks title prefix and token matches above description-only matches', () => {
    const prefix = { ...base, name: 'Android Phone', description: '', tags: [] };
    const desc = { ...base, name: 'Charger', description: 'works with android phone', tags: [] };
    expect(relevanceScore(prefix, 'android')).toBeGreaterThan(relevanceScore(desc, 'android'));
  });

  it('boosts exact tags and category matches', () => {
    const tagged = { ...base, name: 'Mystery Item', description: '', tags: ['sneakers'] };
    const categorized = { ...base, name: 'Mystery Item', description: '', tags: [], category: { name: 'Sneakers' } };
    expect(relevanceScore(tagged, 'sneakers')).toBeGreaterThan(0);
    expect(relevanceScore(categorized, 'sneakers')).toBeGreaterThan(0);
  });

  it('expands natural service intent with server-side synonyms and tolerates a one-character autocomplete typo', () => {
    expect(expandMarketplaceQuery('someone to build my online shop')).toContain('ecommerce development');
    expect(expandMarketplaceQuery('plumbers near me')).toContain('plumbing');
    expect(levenshteinAtMostOne('photographer', 'photograper')).toBe(true);
    expect(levenshteinAtMostOne('photographer', 'electrician')).toBe(false);
  });

  it('sorts by score, rating, sales, recency', () => {
    const a = { ...base, name: 'Coffee Mug', sales_count: 10, average_rating: 4, created_at: new Date('2026-01-02') };
    const b = { ...base, name: 'Coffee Machine', sales_count: 50, average_rating: 5, created_at: new Date('2026-01-01') };
    const c = { ...base, name: 'Tea Cup', sales_count: 100, average_rating: 5, created_at: new Date('2026-02-01') };
    const ranked = sortByRelevance([c, b, a], 'coffee').map((p) => p.name);
    expect(ranked.slice(0, 2)).toEqual(expect.arrayContaining(['Coffee Mug', 'Coffee Machine']));
    expect(ranked[2]).toBe('Tea Cup');
  });
});
