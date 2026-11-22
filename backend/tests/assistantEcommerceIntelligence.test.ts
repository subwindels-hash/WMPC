import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ search: vi.fn(), help: vi.fn(), faq: vi.fn(), blog: vi.fn(), page: vi.fn(), forum: vi.fn(), reply: vi.fn(), community: vi.fn() }));
vi.mock('../src/services/discovery.service.js', () => ({ searchDiscovery: mocks.search, relatedServiceBookings: vi.fn() }));
vi.mock('../src/config/database.js', () => ({ getServiceContext: vi.fn(), withFreshTenantContext: (_: unknown, fn: (db: unknown) => unknown) => fn({ productCategory: { findMany: vi.fn().mockResolvedValue([]) }, helpArticle: { findMany: mocks.help }, faqItem: { findMany: mocks.faq }, blogPost: { findMany: mocks.blog }, page: { findMany: mocks.page }, forumTopic: { findMany: mocks.forum }, forumPost: { findMany: mocks.reply }, communityPost: { findMany: mocks.community } }) }));
import { publicAssistantTurn } from '../src/services/aiPlatformAssistant.service.js';
import { understand, replayConversation } from '../src/services/assistantConversation.js';

const phone = { entityType: 'PRODUCT', id: 11, title: 'Samsung Galaxy A55', price: 185000, currency: 'NGN', url: '/products/11', rating: 4.5, ratingCount: 9, image: '/img/a55.jpg', stock: 4, vendorName: 'Lagos Phones', category: 'Phones' };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.search.mockResolvedValue({ items: [] });
  for (const fn of [mocks.page, mocks.forum, mocks.reply, mocks.community, mocks.faq, mocks.blog, mocks.help]) fn.mockResolvedValue([]);
});

describe('everyday language intent routing (§14 groups)', () => {
  it.each([
    ['Maybe', 'uncertain_response', 'conversation'],
    ["I don't understand", 'explanation_request', 'conversation'],
    ['Can you explain that?', 'explanation_request', 'conversation'],
    ['What do you mean?', 'explanation_request', 'conversation'],
    ['Can you help me with something else?', 'help_other', 'general_assistance'],
    ["You're welcome", 'casual', 'conversation'],
  ])('routes %s conversationally without retrieval', (message, intent, group) => {
    const decision = understand(message, undefined, { lastAssistantMessage: 'I found 2 products. Would you like cheaper ones?' });
    expect(decision.intent).toBe(intent);
    expect(decision.group).toBe(group);
    expect(decision.knowledge).toBeUndefined();
  });

  it.each([
    ['What payment methods do you accept?', 'checkout_guidance', 'checkout_payments'],
    ['Can I pay with my wallet?', 'checkout_guidance', 'checkout_payments'],
    ['How do I place an order?', 'checkout_guidance', 'checkout_payments'],
    ['Can I use a coupon?', 'checkout_guidance', 'checkout_payments'],
    ['How do I get an invoice?', 'checkout_guidance', 'checkout_payments'],
    ['Why did my payment fail?', 'payment_problem', 'checkout_payments'],
    ['I was charged twice', 'payment_problem', 'checkout_payments'],
    ['How long does delivery take?', 'shipping_guidance', 'shipping_tracking'],
    ['How much is shipping?', 'shipping_guidance', 'shipping_tracking'],
    ['Do you deliver to my location?', 'shipping_guidance', 'shipping_tracking'],
    ['My order is delayed', 'order_issue', 'returns_disputes'],
    ['I received the wrong item', 'order_issue', 'returns_disputes'],
    ['Part of my order is missing', 'order_issue', 'returns_disputes'],
    ['Can I cancel my order?', 'order_cancellation', 'returns_disputes'],
    ['What is your return policy?', 'returns_guidance', 'returns_disputes'],
    ['How do I open a dispute?', 'dispute_guidance', 'returns_disputes'],
    ['The seller refuses to refund me', 'dispute_guidance', 'returns_disputes'],
    ['How do I become a vendor?', 'vendor_onboarding', 'vendor_onboarding'],
    ['How do I list a product?', 'vendor_listings', 'vendor_onboarding'],
    ['What are the seller fees?', 'vendor_fees', 'vendor_onboarding'],
    ['How do commissions work?', 'vendor_fees', 'vendor_onboarding'],
    ['How do I withdraw my earnings?', 'vendor_fees', 'vendor_onboarding'],
    ['I forgot my password', 'account_support', 'account_navigation'],
    ['How do I change my email?', 'account_support', 'account_navigation'],
    ['How do I create an account?', 'account_support', 'account_navigation'],
    ['How do I report fraud?', 'safety_reviews', 'safety_reviews'],
    ['Is this product genuine?', 'safety_reviews', 'safety_reviews'],
    ['How do I leave a review?', 'safety_reviews', 'safety_reviews'],
    ['What should I do if a seller asks me to pay outside WMPC?', 'safety_reviews', 'safety_reviews'],
    ['How do I book an appointment?', 'booking_digital', 'booking_digital'],
    ['How do I download my digital purchase?', 'digital_access', 'booking_digital'],
    ['Where is my event ticket?', 'tickets_courses', 'booking_digital'],
    ['When does my subscription expire?', 'tickets_courses', 'booking_digital'],
  ])('routes "%s" to %s (%s), not to catalogue search', (message, intent, group) => {
    const decision = understand(message);
    expect(decision.intent).toBe(intent);
    expect(decision.group).toBe(group);
    expect(decision.knowledge).toBeTruthy();
  });

  it('answers support questions from published sources without searching the catalogue', async () => {
    for (const message of ['Why did my payment fail?', 'How long does delivery take?', 'How do I become a vendor?', 'How do commissions work?', 'I forgot my password', 'How do I report fraud?']) {
      vi.clearAllMocks(); mocks.search.mockResolvedValue({ items: [] });
      const result = await publicAssistantTurn(message);
      expect(mocks.search, message).not.toHaveBeenCalled();
      expect(result.answer.length, message).toBeGreaterThan(20);
      expect(result.answer, message).not.toContain('matching product right now');
    }
  });
});

describe('shopping journeys with conversation memory (§3, §4, §14)', () => {
  it('runs greeting → discovery → budget → brand → acknowledgement without losing filters', async () => {
    mocks.search.mockResolvedValue({ items: [phone] });
    const history: Array<{ role: 'user' | 'assistant'; text: string }> = [];
    const turn = async (message: string) => { const r = await publicAssistantTurn(message, history); history.push({ role: 'user', text: message }, { role: 'assistant', text: r.answer }); return r; };

    expect((await turn('Hello')).intent).toBe('greeting');
    expect(mocks.search).not.toHaveBeenCalled();

    const ask = await turn('Help me find products.');
    expect(ask.answer).toContain('Of course! What products are you looking for?');
    expect(mocks.search).not.toHaveBeenCalled();

    const found = await turn('Phones');
    expect(found.groups.products[0]).toMatchObject({ title: 'Samsung Galaxy A55', price: 185000 });
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ q: 'phones', entityTypes: ['PRODUCT'] }));

    await turn('Under ₦200,000');
    expect(mocks.search).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'phones', maxPrice: 200000 }));

    await turn('Show me Samsung phones');
    expect(mocks.search).toHaveBeenLastCalledWith(expect.objectContaining({ q: expect.stringContaining('samsung'), maxPrice: 200000 }));

    vi.clearAllMocks();
    const ok = await turn('Okay.');
    expect(ok.intent).toBe('acknowledgement');
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it('asks budget/use for a recommendation, then applies the budget answer', () => {
    const ask = understand('Which phone should I buy?');
    expect(ask.intent).toBe('recommendation');
    expect(ask.answer).toContain('budget');
    const state = replayConversation(['Which phone should I buy?']);
    expect(understand('Under ₦200,000', state).state).toMatchObject({ query: 'phone', maxPrice: 200000 });
  });

  it('compares against the live search context instead of inventing facts', async () => {
    mocks.search.mockResolvedValue({ items: [phone] });
    const result = await publicAssistantTurn('Which one is better?', ['Find phones']);
    expect(result.intent).toBe('comparison');
    expect(result.answer).toContain('only one matching listing');
    expect(result.answer).toContain('not independently verified quality, durability');
    expect(result.groups.comparison).toEqual([expect.objectContaining({ id: 11, price: 185000, url: '/products/11' })]);
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ q: 'phones' }));
  });

  it('never invents variant/stock answers for an unidentified product', () => {
    expect(understand('Do you have this in a different size?').answer).toContain('share the product name');
    expect(understand('Do you have this in stock?').intent).toBe('product_question');
    expect(understand('I need a gift for my wife').answer).toContain('Who is the gift for');
  });

  it('searches trusted vendors with the verified-only structured filter', async () => {
    await publicAssistantTurn('Find a trusted seller');
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ entityTypes: ['PROVIDER'], verifiedOnly: true }));
  });

  it('keeps vendor, service and product discovery in their own lanes', async () => {
    await publicAssistantTurn('Show me electronics vendors');
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ entityTypes: ['PROVIDER'], q: expect.stringContaining('electronics') }));
    await publicAssistantTurn('I need a website developer');
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ entityTypes: ['SERVICE'], q: 'website developer' }));
  });
});

describe('privacy and failure handling (§15, §17)', () => {
  it('never retrieves private order data for a guest', async () => {
    const result = await publicAssistantTurn('Where is my order?');
    expect(result.answer).toContain('Sign in');
    expect(mocks.search).not.toHaveBeenCalled();
  });
  it('distinguishes search failure from an empty catalogue', async () => {
    mocks.search.mockRejectedValue(new Error('database down'));
    const failed = await publicAssistantTurn('Find phones');
    expect(failed.grounding.source).toBe('retrieval_error');
    expect(failed.answer).toContain('temporarily unavailable');
    mocks.search.mockResolvedValue({ items: [] });
    const empty = await publicAssistantTurn('Find zqxjk phones');
    expect(empty.grounding.source).toBe('discovery.public');
    expect(empty.answer).toContain('couldn’t find a matching product');
    expect(empty.actions).toEqual([]);
  });
});
