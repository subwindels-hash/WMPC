import { describe, expect, it } from 'vitest';
import { findFuzzyMatchedProductIds, levenshteinAtMostOne } from '../src/services/search.service.js';

/**
 * Typo tolerance contract (search bar copy: "Partial matches, typos and
 * natural-language phrases all work").
 *
 * Substring matching finds "samsun" inside "Samsung" but misses the classic
 * one-edit typo "samsang". searchProducts widens an EMPTY strict result with
 * the one-edit candidates this helper finds, so a misspelled query still
 * lands on the real listing instead of a dead end.
 */

const PRODUCTS = [
  { id: 1, name: 'Samsung Galaxy S24 Ultra', tags: ['demo', 'smartphones'] },
  { id: 2, name: 'Wireless Earbuds Pro', tags: ['audio'] },
  { id: 3, name: 'Premium Leather Bag', tags: ['fashion'] },
  { id: 4, name: 'Sony WH-1000XM5', tags: ['audio'] },
];

function stubPrisma() {
  return {
    product: {
      findMany: async (args: { where?: unknown; select?: unknown; orderBy?: unknown; take?: number }) => {
        expect(args).toMatchObject({
          where: { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' } },
          take: 500,
        });
        return PRODUCTS;
      },
    },
  };
}

describe('one-edit typo tolerance', () => {
  it('accepts single-edit misspellings of a word', () => {
    expect(levenshteinAtMostOne('samsang', 'samsung')).toBe(true); // substitution
    expect(levenshteinAtMostOne('samsung', 'samsung')).toBe(true); // exact
    expect(levenshteinAtMostOne('samsun', 'samsung')).toBe(true); // deletion
    expect(levenshteinAtMostOne('sonyy', 'sony')).toBe(true); // insertion
    expect(levenshteinAtMostOne('lether', 'leather')).toBe(true);
  });

  it('rejects two-edit or longer differences', () => {
    expect(levenshteinAtMostOne('saxxung', 'samsung')).toBe(false); // two substitutions
    expect(levenshteinAtMostOne('sadung', 'samsung')).toBe(false); // substitution + deletion
    expect(levenshteinAtMostOne('nokia', 'samsung')).toBe(false);
    expect(levenshteinAtMostOne('bag', 'leather')).toBe(false);
  });

  it('finds the product whose name/tag words are within one edit of the query token', async () => {
    const ids = await findFuzzyMatchedProductIds(stubPrisma() as never, 'samsang');
    expect(ids).toContain(1);
    expect(ids).not.toContain(3);
  });

  it('matches against tag words too', async () => {
    const ids = await findFuzzyMatchedProductIds(stubPrisma() as never, 'smartphone');
    expect(ids).toContain(1);
  });

  it('ignores short tokens and empty queries', async () => {
    expect(await findFuzzyMatchedProductIds(stubPrisma() as never, 'ab cd')).toEqual([]);
    expect(await findFuzzyMatchedProductIds(stubPrisma() as never, '   ')).toEqual([]);
  });

  it('returns nothing for unrelated misspellings (no noise)', async () => {
    expect(await findFuzzyMatchedProductIds(stubPrisma() as never, 'xyzzies')).toEqual([]);
  });
});
