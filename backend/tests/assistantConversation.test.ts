import { describe, expect, it } from 'vitest';
import { understand, replayConversation } from '../src/services/assistantConversation.js';

describe('marketplace conversation orchestration', () => {
  it.each(['Hello!', 'HI', 'Good morning', 'helo'])('greets %s without a search', message => {
    expect(understand(message).intent).toBe('greeting');
    expect(understand(message).state).toBeUndefined();
  });
  it('handles social conversation', () => expect(understand('How are you doing?').intent).toBe('casual'));
  it.each(['Help me find products.', 'I want to buy something.', 'Can you help me shop?'])('asks for the missing item: %s', message => {
    expect(understand(message).answer).toContain('What products');
  });
  it('browses services independently of products', () => {
    expect(understand('What services do you offer?').state?.kind).toBe('SERVICE');
    expect(understand('I need a website developer').state).toMatchObject({ kind: 'SERVICE', query: 'website developer' });
  });
  it('asks for nearby location', () => expect(understand('Find a vendor near me').answer).toContain('city'));
  it('replays product intent and applies a structured budget', () => {
    const state = replayConversation(['Help me find products', 'Shoes']);
    expect(understand('under ₦50,000', state).state).toMatchObject({ kind: 'PRODUCT', query: 'shoes', maxPrice: 50000 });
  });
  it('distinguishes instructions from a private order request', () => {
    expect(understand('How do I track my order?').intent).toBe('tracking_help');
    expect(understand('Track my order').intent).toBe('order_tracking');
  });
  it.each(['What is your return policy?', 'Where is my wallet?', 'Summarize this post'])('routes knowledge to published sources: %s', message => expect(understand(message).knowledge).toBeTruthy());
});

describe('natural phrasing acceptance', () => {
  it.each([
    ['Hey, how are you doing?', 'casual'],
    ['Can you help me find something?', 'PRODUCT'],
    ["I'm searching for a good phone.", 'PRODUCT'],
    ['I need somebody to design my website.', 'SERVICE'],
    ['Who sells this item?', 'product_vendor'],
    ['Can you tell me what this post is about?', 'knowledge'],
    ['Where do I change my account details?', 'navigation'],
  ])('understands %s', (message, intent) => expect(understand(message).intent).toBe(intent));
  it('does not discard context when cheaper occurs later in the sentence', () => {
    expect(understand('Show me something cheaper.', replayConversation(['Find shoes'])).state).toMatchObject({ query: 'shoes', sort: 'price_asc' });
  });
});

it('resets the entity on a new search even when it includes a budget', () => {
  expect(understand('Find phones under ₦200,000', replayConversation(['Find shoes'])).state).toMatchObject({ query: 'phones', maxPrice: 200000 });
});

describe('slot-oriented language regression', () => {
  it.each([
    ['Hello, could you find shoes?', { kind: 'PRODUCT', query: 'shoes' }],
    ['Please recommend some shoes', { kind: 'PRODUCT', query: 'shoes' }],
    ['Find prodcuts shoes', { kind: 'PRODUCT', query: 'shoes' }],
    ['I need a plumer', { kind: 'SERVICE', query: 'plumer' }],
    ['Find shoes under NGN 50k', { query: 'shoes', maxPrice: 50000 }],
    ['Show shoes up to ₦50,000', { query: 'shoes', maxPrice: 50000 }],
    ['Find delivery services', { kind: 'SERVICE' }],
  ])('resolves intent and slots for %s', (message, state) => expect(understand(message).state).toMatchObject(state));
  it.each(['Only those in stock', 'What about in Lagos?', 'Tomorrow please', 'Show me cheaper options', 'Under 50k'])('refines the existing subject: %s', message => {
    const state = understand(message, replayConversation(['Find website developer services'])).state;
    expect(state).toMatchObject({ kind: 'SERVICE', query: 'website developer' });
  });
  it('accumulates compatible filters across intervening social turns', () => {
    expect(replayConversation(['Find shoes', 'under ₦50,000', 'Thank you', 'What about in Lagos?', 'Only those in stock'])).toMatchObject({ kind: 'PRODUCT', query: 'shoes', maxPrice: 50000, city: 'Lagos', inStockOnly: true });
  });
  it('asks for the missing subject rather than returning a broad catalogue', () => {
    for (const text of ['Under 50k', 'Only those in stock', 'Tomorrow please']) expect(understand(text).intent).toBe('clarify');
  });
  it('does not infer location or an ambiguous referent', () => {
    expect(understand('Find shoes around me').answer).toContain('city');
    expect(understand('that one').intent).toBe('clarify');
    expect(understand('Find shoes and track my order').intent).toBe('clarify');
  });
  it('clarifies a contradictory range and preserves the previous valid state', () => {
    const previous = replayConversation(['Find shoes under ₦50,000']);
    const result = understand('above ₦60,000', previous);
    expect(result.intent).toBe('clarify'); expect(result.state).toEqual(previous);
  });
  it('changes entity type without losing the current subject when explicitly requested', () => {
    expect(understand('vendors instead', replayConversation(['Find shoes'])) .state).toMatchObject({ kind: 'PROVIDER', query: 'shoes' });
  });
  it('does not carry an old budget or location into an explicitly new subject', () => {
    expect(understand('Find phones', replayConversation(['Find shoes under ₦50,000 in Lagos'])).state).toEqual({ kind: 'PRODUCT', query: 'phones' });
  });
});
