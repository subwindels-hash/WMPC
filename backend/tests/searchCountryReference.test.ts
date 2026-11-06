import { describe, expect, it } from 'vitest';
import { countryReferenceWhere } from '../src/services/search.service.js';

describe('search country references', () => {
  it.each(['GB', 'gb', 'US', 'NG'])('resolves %s as an ISO2 country reference', (code) => {
    expect(countryReferenceWhere(code)).toEqual({
      OR: [
        { name: { equals: code, mode: 'insensitive' } },
        { iso2: { equals: code.toUpperCase(), mode: 'insensitive' } },
      ],
    });
  });

  it('retains full country-name compatibility and supports ISO3', () => {
    expect(countryReferenceWhere('United Kingdom')).toEqual({
      OR: [{ name: { equals: 'United Kingdom', mode: 'insensitive' } }],
    });
    expect(countryReferenceWhere('gbr')).toEqual({
      OR: [
        { name: { equals: 'gbr', mode: 'insensitive' } },
        { iso3: { equals: 'GBR', mode: 'insensitive' } },
      ],
    });
  });
});
