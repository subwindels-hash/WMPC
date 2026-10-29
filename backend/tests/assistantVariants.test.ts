import { beforeEach, describe, expect, it, vi } from 'vitest';
import { composeVariantAnswer, judgeRequest, parseVariantRequest, readVariantOptions, rowsFor } from '../src/services/assistantVariants.js';
import { understand } from '../src/services/assistantConversation.js';

/**
 * VARIANT SELECTION (§6).
 *
 * The brief lists "select variants" among the AI-assisted shopping capabilities.
 * What the platform can support is narrower than the phrase suggests, and this
 * suite pins the honest version:
 *
 *  • options come from `Product.variant_options`, parsed with the same schema
 *    the order flow validates against;
 *  • **stock is shared across the product** — a size is not separately stocked,
 *    so "size 42 is in stock" would be a fabrication;
 *  • options are chosen at ORDER time; the cart line has no variant, so the
 *    assistant must never imply the cart remembers a choice;
 *  • an option the listing does not offer is reported as not offered — never as
 *    out of stock, never silently substituted.
 */

const options = (over: Record<string, unknown> = {}) => ({ colors: ['black', 'brown'], sizes: ['40', '41', '42'], weights: [], ...over });

describe('reading the stored definition', () => {
  it('parses a valid definition with the order-flow schema', () => {
    expect(readVariantOptions(options())).toMatchObject({ colors: ['black', 'brown'], sizes: ['40', '41', '42'] });
  });

  it('parses weights with their real price adjustment', () => {
    const parsed = readVariantOptions({ colors: [], sizes: [], weights: [{ label: '5 kg', kg: 5, priceAdjustment: 2000 }] });
    expect(parsed?.weights[0]).toMatchObject({ label: '5 kg', priceAdjustment: 2000 });
  });

  it('rejects a definition the order flow would reject', () => {
    // Empty everything fails the schema's own refine.
    expect(readVariantOptions({ colors: [], sizes: [], weights: [] })).toBeNull();
    expect(readVariantOptions({ colors: 'black' })).toBeNull();
  });

  it('treats a missing definition as no options rather than inventing any', () => {
    expect(readVariantOptions(null)).toBeNull();
    expect(readVariantOptions(undefined)).toBeNull();
  });
});

describe('what the shopper asked for', () => {
  it('reads an explicit size, colour and weight', () => {
    expect(parseVariantRequest('do you have it in size 42')).toMatchObject({ size: '42' });
    expect(parseVariantRequest('is this available in colour brown')).toMatchObject({ color: 'brown' });
    expect(parseVariantRequest('any in 5kg?')).toMatchObject({ weight: '5' });
  });

  it('does not read a product name as a colour request', () => {
    // "Black Oxford Shoes" must not become a request for the colour black.
    expect(parseVariantRequest('show me the Black Oxford Shoes').color).toBeUndefined();
    expect(parseVariantRequest('add the black shoes to my cart').color).toBeUndefined();
  });

  it('returns nothing for a question with no option in it', () => {
    expect(parseVariantRequest('which one is cheapest?')).toEqual({});
  });
});

describe('judging a request against the real options', () => {
  it('accepts an offered size and lists nothing as missing', () => {
    const verdict = judgeRequest(options() as never, { size: '42' });
    expect(verdict.matched).toEqual(['42']);
    expect(verdict.missing).toEqual([]);
  });

  it('matches case-insensitively', () => {
    expect(judgeRequest(options() as never, { color: 'BROWN' }).matched).toEqual(['brown']);
  });

  it('reports an unoffered size as not offered, with its dimension', () => {
    const verdict = judgeRequest(options() as never, { size: '46' });
    expect(verdict.matched).toEqual([]);
    expect(verdict.missing).toEqual([{ dimension: 'size', value: '46' }]);
  });

  it('picks up the real weight surcharge', () => {
    const verdict = judgeRequest({ colors: [], sizes: [], weights: [{ label: '5 kg', kg: 5, priceAdjustment: 2000 }] } as never, { weight: '5' });
    expect(verdict.matched).toEqual(['5 kg']);
    expect(verdict.priceAdjustment).toBe(2000);
  });
});

describe('the answer', () => {
  const row = (over: Record<string, unknown> = {}) => rowsFor([{ id: 1, title: 'Black Oxford Shoes', vendor: 'Kano Leather', raw: options(over) }])[0];

  it('lists the real options and confirms the match', () => {
    const { answer, matchedProducts } = composeVariantAnswer([row()], { size: '42' });
    expect(answer).toContain('sizes: 40, 41, 42');
    expect(answer).toContain('colours: black, brown');
    expect(answer).toContain('✓ 42 is offered');
    expect(matchedProducts).toEqual([1]);
  });

  it('says plainly when an option is not offered', () => {
    const { answer } = composeVariantAnswer([row()], { size: '46' });
    expect(answer).toContain('✗ 46 is not offered as a size');
    // It may only ever DENY a per-option stock claim, never assert one.
    expect(answer).not.toMatch(/(?:size|colour) \w+ is (?:available|in stock)/i);
  });

  it('never claims per-variant stock — stock is held against the product', () => {
    const { answer } = composeVariantAnswer([row()], { size: '42' });
    expect(answer).toContain('Stock is held against the product');
    expect(answer).toMatch(/can’t promise a specific option is in stock/);
  });

  it('never implies the cart remembers the choice', () => {
    const { answer } = composeVariantAnswer([row()], { size: '42' });
    expect(answer).toMatch(/your cart holds the product, not the choice/i);
  });

  it('states the real weight surcharge per unit', () => {
    const { answer } = composeVariantAnswer([rowsFor([{ id: 1, title: 'Rice', vendor: null, raw: { colors: [], sizes: [], weights: [{ label: '5 kg', kg: 5, priceAdjustment: 2000 }] } }])[0]], { weight: '5' });
    expect(answer).toContain('+₦2,000 per unit');
    expect(answer).toContain('adds ₦2,000 per unit on top of the listed price');
  });

  it('says so when a listing publishes no options at all', () => {
    const { answer } = composeVariantAnswer([rowsFor([{ id: 1, title: 'Plain Mug', vendor: null, raw: null }])[0]], { size: '42' });
    expect(answer).toMatch(/couldn’t read any variant options|no colour, size or weight options/i);
  });

  it('reports a withdrawn listing instead of describing its options', () => {
    const withdrawn = rowsFor([{ id: 2, title: 'Old Boots', vendor: null, raw: options(), found: false }]);
    const { answer } = composeVariantAnswer(withdrawn, { size: '42' });
    expect(answer).toContain('Old Boots is no longer listed');
    expect(answer).not.toContain('sizes: 40, 41, 42');
  });

  it('says the options were unreadable rather than guessing them', () => {
    const bad = rowsFor([{ id: 3, title: 'Broken Listing', vendor: null, raw: { colors: 'nope' } }]);
    const { answer, described } = composeVariantAnswer(bad, { size: '42' });
    expect(described).toBe(0);
    expect(answer).toMatch(/couldn’t read any variant options/i);
  });
});

describe('routing a variant question over the current search', () => {
  const withContext = (message: string) => understand(message, { kind: 'PRODUCT', query: 'black shoes' } as never);

  it.each([
    'do you have these in size 42?',
    'is this available in colour brown?',
    'are there other sizes?',
    'do they come in black?',
  ])('routes %s to variant availability', message => {
    expect(withContext(message).intent).toBe('variant_availability');
    expect(withContext(message).state?.query).toBe('black shoes');
  });

  it.each(['which is cheapest?', 'show me more', 'add it to my cart'])('leaves %s alone', message => {
    expect(withContext(message).intent).not.toBe('variant_availability');
  });

  it('does not fire without a product in context', () => {
    expect(understand('do you have these in size 42?').intent).not.toBe('variant_availability');
  });
});

describe('end to end through the capture surface', () => {
  // The service path is covered in assistantVariantsTurn.test.ts; here we make
  // sure the wording the user sees never asserts stock per option.
  it('keeps the honesty caveats in every answer shape', () => {
    const shipped = rowsFor([{ id: 1, title: 'Shoes', vendor: 'V', raw: options() }]);
    for (const request of [{ size: '42' }, { size: '99' }, { color: 'brown' }, {}]) {
      expect(composeVariantAnswer(shipped, request).answer).toContain('confirmed at checkout');
    }
  });
});
