import { describe, expect, it } from 'vitest';
import {
  PAGE_INTENT_CONCEPTS,
  aliasTokens,
  damerauDistance,
  expandSymbolAbbreviations,
  pageIntentAliases,
  pageIntentPreference,
} from '../src/services/searchAlias.service.js';

/**
 * §19 — every page on the website must be reachable by the words customers
 * actually use. These tests pin the vocabulary that makes that true, and the
 * three rules that keep it honest:
 *
 *  1. intent phrases attach to a page's REAL url, so a renamed page keeps its
 *     vocabulary and an unpublished one resolves to nothing;
 *  2. abbreviations that are typed as symbols ("T&C") survive tokenising;
 *  3. misspellings are compared with transpositions counting as one edit.
 */
describe('page intent vocabulary', () => {
  it('gives a page the words customers use for it, not only its title', () => {
    const wishlist = pageIntentAliases('/wishlist', 'Wishlist', 'Saved products, price-drop alerts.');
    expect(wishlist).toEqual(expect.arrayContaining(['saved items', 'save products', 'favourites']));

    const selling = pageIntentAliases('/vendor/register', 'Vendor registration', '');
    expect(selling).toEqual(expect.arrayContaining(['start selling', 'sell here', 'open a store', 'become a vendor']));

    const terms = pageIntentAliases('/terms', 'Terms of service', '');
    // Aliases are stored normalised, so "t&c" is held as "t and c" — the form the
    // tokeniser sees once punctuation is stripped. Both reach the page.
    expect(terms).toEqual(expect.arrayContaining(['terms and conditions', 't and c', 'tnc']));
  });

  it('stores the phrase AND its words, so a word-shaped query can still find the page', () => {
    const privacy = pageIntentAliases('/privacy', 'Privacy policy', '');
    expect(privacy).toContain('data protection');
    expect(privacy).toContain('protection');
  });

  it('does not invent a vocabulary for a page nobody described', () => {
    // An unknown route inherits nothing: no concept matches it.
    expect(pageIntentAliases('/some-unmapped-route', 'Something Else', '')).toEqual([]);
  });

  it('attaches concepts by URL, so a rename keeps them and a new page inherits them', () => {
    // The same url always yields the concept phrases, whatever the title is.
    expect(pageIntentAliases('/orders', 'My purchases', '')).toEqual(expect.arrayContaining(['previous purchases']));
    expect(PAGE_INTENT_CONCEPTS.filter((concept) => concept.hrefPattern.test('/cart')).length).toBe(1);
  });
});

describe('whole-message intent recognition', () => {
  it('recognises a bare intent phrase', () => {
    expect(pageIntentPreference('my orders').length).toBeGreaterThan(0);
    expect(pageIntentPreference('save products').length).toBeGreaterThan(0);
    expect(pageIntentPreference('T&C').length).toBeGreaterThan(0);
  });

  it('recognises the same intent inside customer framing', () => {
    for (const message of ['I want to start selling', 'how do I start selling', 'please start selling', 'I would like to start selling']) {
      expect(pageIntentPreference(message).length, message).toBeGreaterThan(0);
    }
    for (const message of ['where are my previous purchases', 'how do I see my previous purchases']) {
      expect(pageIntentPreference(message).length, message).toBeGreaterThan(0);
    }
  });

  it('stays quiet when the message is a product search, not an intention', () => {
    expect(pageIntentPreference('wireless mouse')).toEqual([]);
    expect(pageIntentPreference('televisions')).toEqual([]);
    expect(pageIntentPreference('')).toEqual([]);
  });
});

describe('symbol abbreviations reach the resolver', () => {
  it('expands T&C / tnc / tos before tokenising', () => {
    expect(aliasTokens('T&C')).toEqual(['terms', 'conditions']);
    expect(aliasTokens('tnc')).toEqual(['terms', 'conditions']);
    expect(aliasTokens('tos')).toEqual(['terms', 'service']);
    // The parser may have stripped the ampersand already.
    expect(expandSymbolAbbreviations('t c')).toBe('terms and conditions');
  });

  it('leaves ordinary words alone', () => {
    expect(expandSymbolAbbreviations('wireless mouse')).toBe('wireless mouse');
    expect(aliasTokens('macbook')).toContain('macbook');
  });
});

describe('misspelling tolerance', () => {
  it('counts a swapped pair as one edit — the typo people actually make', () => {
    expect(damerauDistance('trems', 'terms')).toBe(1);
    expect(damerauDistance('pirvacy', 'privacy')).toBe(1);
    expect(damerauDistance('aobut', 'about')).toBe(1);
    expect(damerauDistance('vnedor', 'vendor')).toBe(1);
  });

  it('keeps unrelated words apart', () => {
    expect(damerauDistance('television', 'telephone')).toBeGreaterThan(1);
    expect(damerauDistance('cart', 'card')).toBe(1);
  });
});
