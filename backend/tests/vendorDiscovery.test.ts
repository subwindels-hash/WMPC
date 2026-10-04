import { describe, it, expect } from 'vitest';
import {
  summarizeRatings,
  vendorServesLocation,
  sortVendorCards,
} from '../src/services/vendorDiscovery.service.js';

// Customer Marketplace Experience §8 (vendor discovery) and §9 (nearby).

describe('vendor rating summary', () => {
  it('averages to one decimal place with a count', () => {
    expect(summarizeRatings([5, 4, 4])).toEqual({ average: 4.3, count: 3 });
  });

  it('reports no rating rather than zero for an unreviewed vendor', () => {
    expect(summarizeRatings([])).toEqual({ average: null, count: 0 });
  });
});

describe('vendor location scope (§9 — respect vendor restrictions)', () => {
  const base = {
    display_worldwide: false,
    display_rule_type: 'INCLUDE',
    display_countries: [1],
    display_states: [10],
    display_cities: [100],
  };

  it('serves everyone when the vendor is worldwide', () => {
    expect(vendorServesLocation({ ...base, display_worldwide: true }, {})).toBe(true);
  });

  it('serves a vendor with no declared scope', () => {
    expect(vendorServesLocation(null, { countryId: 99 })).toBe(true);
  });

  it('matches on country, state or city id', () => {
    expect(vendorServesLocation(base, { countryId: 1 })).toBe(true);
    expect(vendorServesLocation(base, { stateId: 10 })).toBe(true);
    expect(vendorServesLocation(base, { cityId: 100 })).toBe(true);
  });

  it('excludes a location the vendor does not serve', () => {
    expect(vendorServesLocation(base, { countryId: 2, stateId: 20, cityId: 200 })).toBe(false);
  });

  it('inverts the test for an EXCLUDE rule', () => {
    const exclude = { ...base, display_rule_type: 'EXCLUDE' };
    expect(vendorServesLocation(exclude, { countryId: 1 })).toBe(false);
    expect(vendorServesLocation(exclude, { countryId: 2 })).toBe(true);
  });

  it('never leaks a restricted vendor to an unknown location', () => {
    expect(vendorServesLocation(base, {})).toBe(false);
  });
});

describe('vendor directory ordering (§8)', () => {
  const card = (over: Partial<Parameters<typeof sortVendorCards>[0][number]>) => ({
    name: 'Vendor',
    rating: 4 as number | null,
    reviewCount: 1,
    createdAt: new Date('2026-01-01'),
    isFeatured: false,
    ...over,
  });

  it('puts promoted vendors first regardless of sort', () => {
    const sorted = sortVendorCards([card({ name: 'A', rating: 5 }), card({ name: 'B', rating: 1, isFeatured: true })], 'RATING');
    expect(sorted[0].name).toBe('B');
  });

  it('sorts unrated vendors last, not as zero-rated', () => {
    const sorted = sortVendorCards([card({ name: 'Unrated', rating: null }), card({ name: 'Poor', rating: 1 })], 'RATING');
    expect(sorted.map((c) => c.name)).toEqual(['Poor', 'Unrated']);
  });

  it('supports review-count, newest and name orderings', () => {
    const cards = [
      card({ name: 'Zeta', reviewCount: 1, createdAt: new Date('2026-05-01') }),
      card({ name: 'Alpha', reviewCount: 9, createdAt: new Date('2026-01-01') }),
    ];
    expect(sortVendorCards(cards, 'REVIEWS')[0].name).toBe('Alpha');
    expect(sortVendorCards(cards, 'NEWEST')[0].name).toBe('Zeta');
    expect(sortVendorCards(cards, 'NAME')[0].name).toBe('Alpha');
  });

  it('does not mutate the caller array', () => {
    const cards = [card({ name: 'A', rating: 1 }), card({ name: 'B', rating: 5 })];
    sortVendorCards(cards, 'RATING');
    expect(cards.map((c) => c.name)).toEqual(['A', 'B']);
  });
});
