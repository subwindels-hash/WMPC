import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ resolve: vi.fn(), search: vi.fn(), help: vi.fn(), faq: vi.fn(), blog: vi.fn(), page: vi.fn(), forum: vi.fn(), reply: vi.fn(), community: vi.fn() }));
vi.mock('../src/services/nameResolution.service.js', () => ({ resolveName: mocks.resolve, labelForType: () => 'help articles' }));
vi.mock('../src/services/discovery.service.js', () => ({ searchDiscovery: mocks.search, relatedServiceBookings: vi.fn() }));
vi.mock('../src/config/database.js', () => ({ getServiceContext: vi.fn(), withFreshTenantContext: (_: unknown, fn: (db: unknown) => unknown) => fn({ productCategory: { findMany: vi.fn().mockResolvedValue([]) }, helpArticle: { findMany: mocks.help }, faqItem: { findMany: mocks.faq }, blogPost: { findMany: mocks.blog }, page: { findMany: mocks.page }, forumTopic: { findMany: mocks.forum }, forumPost: { findMany: mocks.reply }, communityPost: { findMany: mocks.community } }) }));
import { publicAssistantTurn } from '../src/services/aiPlatformAssistant.service.js';
import { understand, classifyFeedback, replayConversation } from '../src/services/assistantConversation.js';

const shoe = { entityType: 'PRODUCT', id: 5, title: 'Running Shoes', price: 42000, currency: 'NGN', url: '/products/5', rating: 4.2, ratingCount: 3, image: null, stock: 7, vendorName: 'ShoeHub', location: { city: 'Lagos' } };
const EMPTY_SEARCH_ANSWER = 'I couldn’t find a matching product right now. Would you like to try another product name or explore a similar category?';
const afterFailedSearch: Array<{ role: 'user' | 'assistant'; text: string }> = [
  { role: 'user', text: 'Find shoes' },
  { role: 'assistant', text: EMPTY_SEARCH_ANSWER },
];

beforeEach(() => {
  vi.resetAllMocks();
  mocks.resolve.mockResolvedValue({ status: 'none', matches: [] });
  mocks.search.mockResolvedValue({ items: [] });
  for (const fn of [mocks.page, mocks.forum, mocks.reply, mocks.community, mocks.faq, mocks.blog, mocks.help]) fn.mockResolvedValue([]);
});

describe('conversational challenges and dissatisfaction (the "Is that all you got?" loop)', () => {
  // 1. The exact reported bug.
  it('"Is that all you got?" after a failed search is conversational, not a product search', async () => {
    const result = await publicAssistantTurn('Is that all you got?', afterFailedSearch);
    expect(result.intent).toBe('dissatisfaction');
    expect(result.answer).toContain('I can do more than search for exact product names');
    expect(result.answer).not.toContain('matching product right now');
    expect(result.groups.products).toEqual([]);
    expect(mocks.search).not.toHaveBeenCalled();
    expect(mocks.help).not.toHaveBeenCalled();
  });

  it('"Is that all you got?" standalone lists real capabilities', () => {
    const decision = understand('Is that all you got?');
    expect(decision.intent).toBe('capability_challenge');
    expect(decision.answer).toContain('Not at all!');
    expect(decision.answer).toContain('compare prices');
    expect(decision.state?.query).toBeUndefined();
  });

  // 2. "Can't you do better?" is not a product search.
  it.each(["Can't you do better?", 'Is that all you can do?', 'Can you do more than this?', "That's not helpful", "You're not understanding me", 'Why do you keep repeating yourself?', 'Be more helpful'])(
    'classifies "%s" as feedback, never discovery', async (message) => {
      const result = await publicAssistantTurn(message, afterFailedSearch);
      expect(['dissatisfaction', 'capability_challenge', 'improvement_request']).toContain(result.intent);
      expect(result.grounding.source).toBe('conversation');
      expect(mocks.search).not.toHaveBeenCalled();
      expect(mocks.help).not.toHaveBeenCalled();
    });

  // 3. "That's not what I asked" triggers a corrective response.
  it('"That\'s not what I asked" corrects course instead of repeating the fallback', async () => {
    const result = await publicAssistantTurn("That's not what I asked", afterFailedSearch);
    expect(result.intent).toBe('dissatisfaction');
    expect(result.answer).toContain('Sorry about that');
    expect(result.answer).not.toBe(EMPTY_SEARCH_ANSWER);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  // 4. "Give me more options" keeps explicit requirements and checks more rows.
  it('"Give me more options" checks more listings without dropping budget or city', async () => {
    mocks.search.mockResolvedValue({ items: [{ ...shoe, price: 9000 }] });
    const result = await publicAssistantTurn('Give me more options', [{ role: 'user', text: 'Find shoes under ₦10,000 in Lagos' }, { role: 'assistant', text: EMPTY_SEARCH_ANSWER }]);
    expect(result.intent).toBe('more_options');
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ q: 'shoes', minPrice: undefined, maxPrice: 10000, city: 'Lagos', limit: 12 }));
    expect(result.answer).toContain('keeping your existing');
    expect(result.groups.products[0]).toMatchObject({ title: 'Running Shoes' });
  });

  it.each(['More options', 'Try again'])('does not reinterpret %s as the name of unrelated website content', async message => {
    mocks.resolve.mockResolvedValue({ status: 'resolved', matches: [{ title: 'Understanding shipping options', entityType: 'HELP_ARTICLE', canonicalUrl: '/help/shipping-options', tier: 1 }] });
    const result = await publicAssistantTurn(message, [{ role: 'user', text: 'Find headsets under ₦10,000 in Lagos' }]);
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ q: 'headsets', maxPrice: 10000, city: 'Lagos' }));
    expect(result.answer).not.toContain('Understanding shipping options');
    expect(result.grounding.source).toBe('discovery.public');
    expect(mocks.resolve).not.toHaveBeenCalled();
  });

  it('preserves every explicit constraint and never mutates prior state', () => {
    const previous = { kind: 'PRODUCT' as const, query: 'phones', minPrice: 10000, maxPrice: 200000, city: 'Lagos', deliveryCity: 'Abuja', currency: 'NGN', inStockOnly: true, verifiedOnly: true };
    const decision = classifyFeedback('more options', previous);
    expect(decision?.state).toEqual({ ...previous, broaden: true });
    expect(previous).not.toHaveProperty('broaden');
  });

  it('explains an empty expanded search without claiming filters were removed', async () => {
    const result = await publicAssistantTurn('More options', [{ role: 'user', text: 'Find shoes under ₦10,000 in Lagos' }]);
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ maxPrice: 10000, city: 'Lagos', limit: 12 }));
    expect(result.answer).toContain('keeping your existing filters');
    expect(result.answer).not.toContain('removed');
  });

  it('"Give me more options" with no context asks what to widen, without searching', async () => {
    const result = await publicAssistantTurn('Give me more options');
    expect(result.answer).toContain('more options for what');
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it('"Try again" explicitly retries the preserved search', async () => {
    mocks.search.mockResolvedValue({ items: [shoe] });
    const result = await publicAssistantTurn('Try again', afterFailedSearch);
    expect(result.intent).toBe('retry_request');
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ q: 'shoes' }));
    expect(result.groups.products).toHaveLength(1);
  });

  // 5. Repeating a question does not trigger the same irrelevant fallback.
  it('repeating the challenge escalates instead of repeating the same answer', async () => {
    const first = await publicAssistantTurn('Is that all you got?', afterFailedSearch);
    const second = await publicAssistantTurn('Is that all you got?', [...afterFailedSearch, { role: 'user', text: 'Is that all you got?' }, { role: 'assistant', text: first.answer }]);
    expect(second.answer).not.toBe(first.answer);
    expect(second.answer).toContain('I repeated myself');
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it('repeating an identical failed search is acknowledged, not blindly rerun', async () => {
    const result = await publicAssistantTurn('Find shoes', afterFailedSearch);
    expect(result.answer).toContain('same search I just ran');
    expect(result.answer).not.toBe(EMPTY_SEARCH_ANSWER);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  // 6 + 7. Genuine empty results vs technical failure remain distinct.
  it('keeps genuine no-results helpful and failures technical', async () => {
    const empty = await publicAssistantTurn('Find zqxjk shoes');
    expect(empty.answer).toContain(EMPTY_SEARCH_ANSWER);
    expect(empty.answer).toContain('bounded search');
    mocks.search.mockRejectedValue(new Error('database down'));
    const failed = await publicAssistantTurn('Find shoes');
    expect(failed.grounding.source).toBe('retrieval_error');
    expect(failed.answer).toContain('temporarily unavailable');
    expect(failed.answer).not.toContain('couldn’t find a matching');
  });

  // 8. Feedback triggers no Help articles either (unit-level guard).
  it('classifyFeedback never yields a knowledge or discovery decision', () => {
    for (const message of ['is that all you got', 'can t you do better', 'that s not helpful', 'try again', 'show me more options']) {
      const decision = classifyFeedback(message, replayConversation(['Find shoes']), { lastAssistantMessage: EMPTY_SEARCH_ANSWER });
      expect(decision?.knowledge).toBeUndefined();
      expect(decision?.intent).not.toBe('PRODUCT');
    }
  });

  // 9. Existing WMPC context and functionality are preserved.
  it('keeps normal discovery, conversation and context working after feedback', async () => {
    mocks.search.mockResolvedValue({ items: [shoe] });
    const found = await publicAssistantTurn('Find shoes');
    expect(found.groups.products[0]).toMatchObject({ title: 'Running Shoes', price: 42000 });
    const cheaper = await publicAssistantTurn('Show me cheaper ones', ['Find shoes']);
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ q: 'shoes', sort: 'price_asc' }));
    const ok = await publicAssistantTurn('Okay', afterFailedSearch);
    expect(ok.intent).toBe('acknowledgement');
  });
});
