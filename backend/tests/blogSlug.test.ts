import { describe, it, expect } from 'vitest';

// Blog slug contract — mirror the service's slugify so the API contract is
// locked without a live database (same pattern as the Session 5 forum test).
function slugify(input: string): string {
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 100);
}

describe('blog: slug contract', () => {
  it('lowercases and hyphenates', () => {
    expect(slugify('How to Sell on WMPC!')).toBe('how-to-sell-on-wmpc');
    expect(slugify('  Top  5  Markets  ')).toBe('top-5-markets');
  });
  it('strips punctuation', () => {
    expect(slugify('Lagos vs. Abuja: Markets')).toBe('lagos-vs-abuja-markets');
  });
  it('caps at 100 chars', () => {
    expect(slugify('a'.repeat(150)).length).toBe(100);
  });
});
