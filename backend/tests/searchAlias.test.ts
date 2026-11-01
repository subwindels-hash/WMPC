import { expandMarketplaceQuery } from '../src/services/search.service.js';
import { describe, expect, it } from 'vitest';
import {
  ABBREVIATIONS,
  aliasMatchTier,
  aliasTokens,
  buildSearchAliases,
  editDistance,
  normalizeAliasText,
  pluralize,
  singularize,
  tokenVariants,
} from '../src/services/searchAlias.service.js';

/**
 * Contracts for §16 — "the customer searches using the name they know".
 *
 * The property that matters most here is the one that is easy to lose: an alias
 * must be derivable from the record's own name (a word window, a plural form, or
 * an explicit dictionary mapping). The moment aliases become free text, a record
 * starts answering to names that describe something it is not.
 */

const BABY = 'Baby Clothing, Shoes & Accessories';
const TELEVISIONS = 'Televisions & Home Entertainment';
const VENDOR_REG = 'Vendor registration';

describe('alias generation', () => {
  it('always includes the official name, never a rewritten version of it', () => {
    const aliases = buildSearchAliases(BABY);
    expect(aliases).toContain(normalizeAliasText(BABY));
    // The official name is preserved verbatim, ampersand expanded to "and".
    expect(normalizeAliasText(BABY)).toBe('baby clothing shoes and accessories');
    expect(aliases).toContain('baby clothing');
  });

  it('covers each way the spec says customers type a category', () => {
    const aliases = buildSearchAliases(BABY);
    for (const phrase of ['baby', 'baby clothes', 'baby shoes', 'baby accessories', 'children clothes', 'kids clothing', 'infant clothing']) {
      expect(aliasMatchTier(phrase, aliases, BABY), `expected "${phrase}" to match ${BABY}`).not.toBeNull();
    }
  });

  it('keeps every alias traceable to the name (no invented names)', () => {
    const aliases = buildSearchAliases(BABY);
    const nameTokens = new Set(aliasTokens(BABY).map((token) => singularize(token)));
    // Every alias must be built from tokens that are in the name, OR from a
    // dictionary-provided synonym/abbreviation of one of those tokens.
    const allowed = new Set<string>();
    for (const token of nameTokens) {
      allowed.add(token);
      for (const variant of tokenVariants(token)) allowed.add(singularize(variant));
    }
    for (const alias of aliases) {
      for (const token of aliasTokens(alias)) {
        expect(allowed.has(singularize(token)), `alias "${alias}" introduced the token "${token}"`).toBe(true);
      }
    }
  });

  it('expands abbreviations in both directions', () => {
    const tvAliases = buildSearchAliases(TELEVISIONS);
    expect(tvAliases).toContain('tv');
    expect(aliasMatchTier('tv', tvAliases, TELEVISIONS)?.tier).toBe(1);
    expect(aliasMatchTier('television', tvAliases, TELEVISIONS)?.tier).toBe(1);

    const vendorAliases = buildSearchAliases(VENDOR_REG);
    expect(vendorAliases).toContain('signup');
    expect(aliasMatchTier('vendor signup', vendorAliases, VENDOR_REG)).not.toBeNull();
  });

  it('handles singular and plural in both directions', () => {
    expect(singularize('shoes')).toBe('shoe');
    expect(singularize('accessories')).toBe('accessory');
    expect(pluralize('television')).toBe('televisions');
    const aliases = buildSearchAliases('Televisions & Home Entertainment');
    expect(aliasMatchTier('televisions', aliases, 'Televisions & Home Entertainment')?.tier).toBe(1);
    expect(aliasMatchTier('television', aliases, 'Televisions & Home Entertainment')?.tier).toBe(1);
  });

  it('is deterministic — the same name always yields the same aliases', () => {
    expect(buildSearchAliases(BABY)).toEqual(buildSearchAliases(BABY));
  });

  it('returns nothing for a name with no usable words', () => {
    expect(buildSearchAliases('')).toEqual([]);
    expect(buildSearchAliases('   &  ')).toEqual([]);
  });
});

describe('match tiers', () => {
  const aliases = buildSearchAliases(BABY);

  it('ranks an official-name match above an alias-expansion match', () => {
    const televisionName = buildSearchAliases(TELEVISIONS);
    const cctv = buildSearchAliases('CCTV Cameras');
    const viaName = aliasMatchTier('television', televisionName, TELEVISIONS);
    const viaExpansion = aliasMatchTier('television', cctv, 'CCTV Cameras');
    // Both may match ("closed circuit television"), but the record that actually
    // has the word in its name must score higher.
    expect(viaName?.score ?? 0).toBeGreaterThan(viaExpansion?.score ?? 0);
  });

  it('matches partial names from the first word only', () => {
    expect(aliasMatchTier('baby', aliases, BABY)).toMatchObject({ tier: 1 });
    expect(aliasMatchTier('baby c', aliases, BABY)).not.toBeNull();
    expect(aliasMatchTier('clot', aliases, BABY)?.tier).toBe(3);
  });

  it('tolerates typing mistakes proportional to word length', () => {
    expect(aliasMatchTier('babby', aliases, BABY)).toMatchObject({ tier: 5 });
    expect(aliasMatchTier('clothingg', aliases, BABY)).toMatchObject({ tier: 5 });
    // Short words are not fuzzed: "toy" must not match "tv".
    const toys = buildSearchAliases('Televisions & Home Entertainment');
    expect(aliasMatchTier('toy', toys, 'Televisions & Home Entertainment')).toBeNull();
  });

  it('ignores sentence framing so a whole sentence can match', () => {
    const vendor = buildSearchAliases(VENDOR_REG);
    expect(aliasMatchTier('I want to become a vendor', vendor, VENDOR_REG)).not.toBeNull();
    expect(aliasMatchTier('how do I register as a seller', vendor, VENDOR_REG)).not.toBeNull();
  });

  it('refuses to match an unrelated record', () => {
    expect(aliasMatchTier('grand piano', aliases, BABY)).toBeNull();
    expect(aliasMatchTier('solar inverter', aliases, BABY)).toBeNull();
  });
});

describe('edit distance', () => {
  it('counts single edits and gives up beyond the cap', () => {
    expect(editDistance('macboo', 'macbook')).toBe(1);
    expect(editDistance('vendr', 'vendor')).toBe(1);
    expect(editDistance('abc', 'xyz')).toBeGreaterThan(2);
  });
});

describe('abbreviation dictionary', () => {
  it('covers the marketplace terms the spec lists', () => {
    for (const term of ['hp', 'tv', 'ac', 'pc', 'ssd', 'hdd', 'usb', 'otp', 'smm']) {
      expect(ABBREVIATIONS[term], `missing abbreviation ${term}`).toBeTruthy();
    }
    expect(ABBREVIATIONS.hp).toContain('hewlett packard');
    expect(ABBREVIATIONS.otp).toContain('one time password');
  });

  it('expands one abbreviation into several candidate words', () => {
    expect(tokenVariants('tv')).toEqual(expect.arrayContaining(['television']));
    expect(tokenVariants('television')).toEqual(expect.arrayContaining(['tv']));
    expect(tokenVariants('refrigerator')).toEqual(expect.arrayContaining(['fridge']));
  });
});

// §3 — the SITE-WIDE search path. Every storefront search (and the assistant's
// catalogue search) goes through expandMarketplaceQuery, which now carries the
// same alias dictionary. These assertions are the contract that the search box
// understands a shopper's shorthand, not only the AI chat.
describe('search engine alias expansion', () => {
  it('expands abbreviations and synonyms into the query the database sees', () => {
    expect(expandMarketplaceQuery('tv')).toContain('television');
    expect(expandMarketplaceQuery('fridge')).toContain('refrigerator');
    expect(expandMarketplaceQuery('hp laptop')).toEqual(expect.arrayContaining(['hewlett', 'packard']));
  });

  it('keeps the original words so exact matches still rank first', () => {
    const expanded = expandMarketplaceQuery('television');
    expect(expanded[0]).toBe('television');
    expect(expanded).toContain('televisions');
  });

  it('never maps an unknown word onto another product', () => {
    const expanded = expandMarketplaceQuery('qwxzzv');
    // Only grammatical forms of what was typed — no dictionary word is invented.
    expect(expanded[0]).toBe('qwxzzv');
    expect(expanded.every((term) => term.startsWith('qwxzzv'))).toBe(true);
    expect(expanded).not.toContain('television');
  });
});
