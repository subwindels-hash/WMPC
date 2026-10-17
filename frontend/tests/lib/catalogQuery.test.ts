import { describe, expect, it } from 'vitest';
import { catalogQuery } from '@/components/marketplace/catalogQuery';
import { formatMoney } from '@/components/marketplace/formatMoney';

describe('server catalog query contract', () => {
  it('uses bounded server pagination and only supported filters', () => {
    expect(catalogQuery(new URLSearchParams('q=bolts&categoryId=4&page=3&limit=999&sort=price_asc&verified=1&wholesale=1'))).toEqual({ q: 'bolts', categoryId: 4, vendorId: undefined, minPrice: undefined, maxPrice: undefined, sort: 'price_asc', page: 3, limit: 24 });
  });
  it('keeps supplier scope even if a URL requests a different supplier', () => {
    expect(catalogQuery(new URLSearchParams('vendorId=999'), 7).vendorId).toBe(7);
  });
  it.each(['page=NaN&categoryId=-1&vendorId=1.5', 'page=0&categoryId=Infinity&vendorId=9007199254740992'])('rejects invalid identifiers: %s', query => {
    expect(catalogQuery(new URLSearchParams(query))).toMatchObject({ page: 1, categoryId: undefined, vendorId: undefined });
  });
  it('rejects non-finite or negative prices, preserves zero and bounds search', () => {
    expect(catalogQuery(new URLSearchParams(`minPrice=0&maxPrice=-5&sort=unsupported&q=${'a'.repeat(250)}`))).toMatchObject({ minPrice: 0, maxPrice: undefined, sort: 'relevance', q: 'a'.repeat(200) });
    expect(catalogQuery(new URLSearchParams('minPrice=Infinity&maxPrice=NaN'))).toMatchObject({ minPrice: undefined, maxPrice: undefined });
  });
});

describe('truthful currency presentation', () => {
  it('uses listing currency, not an implied exchange conversion', () => {
    expect(formatMoney('12.5', 'USD')).toContain('12.50');
    expect(formatMoney('12.5', 'USD')).not.toContain('₦');
  });
  it('does not manufacture a price for invalid values', () => {
    expect(formatMoney('not-a-number')).toBe('Price unavailable');
  });
});
