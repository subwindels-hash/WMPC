import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ search: vi.fn(), help: vi.fn(), faq: vi.fn(), blog: vi.fn(), page: vi.fn(), forum: vi.fn(), reply: vi.fn(), community: vi.fn() }));
vi.mock('../src/services/discovery.service.js', () => ({ searchDiscovery: mocks.search, relatedServiceBookings: vi.fn() }));
vi.mock('../src/config/database.js', () => ({ getServiceContext: vi.fn(), withFreshTenantContext: (_: unknown, fn: (db: unknown) => unknown) => fn({ productCategory: { findMany: vi.fn().mockResolvedValue([]) }, helpArticle: { findMany: mocks.help }, faqItem: { findMany: mocks.faq }, blogPost: { findMany: mocks.blog }, page: { findMany: mocks.page }, forumTopic: { findMany: mocks.forum }, forumPost: { findMany: mocks.reply }, communityPost: { findMany: mocks.community } }) }));
import { publicAssistantTurn } from '../src/services/aiPlatformAssistant.service.js';
import { understand, replayConversation } from '../src/services/assistantConversation.js';
import { summarizeSource, searchWebsiteHelp, knowledgeRelevance } from '../src/services/assistantKnowledge.service.js';

const unrelatedGuidance = [{ title: 'Booking services and appointments', body: 'Review the service listing and any available booking options before confirming your appointment.', slug: 'booking' }, { title: 'Reporting missing, delayed or damaged deliveries', body: 'Check My orders for the latest recorded status of a damaged delivery.', slug: 'damaged' }];

beforeEach(() => {
  vi.resetAllMocks();
  mocks.search.mockResolvedValue({ items: [] });
  for (const fn of [mocks.page, mocks.forum, mocks.reply, mocks.community, mocks.faq, mocks.blog]) fn.mockResolvedValue([]);
  mocks.help.mockResolvedValue([]);
});

describe('conversational intent classification (regression: "ok" bug)', () => {
  // 1. "OK" after a product-search conversation.
  it('treats "OK" after a product search as conversation, not a new search', async () => {
    const result = await publicAssistantTurn('ok', [
      { role: 'user', text: 'Help me find products.' },
      { role: 'assistant', text: 'Of course! What products are you looking for?' },
      { role: 'user', text: 'Shoes.' },
      { role: 'assistant', text: 'I found 2 published products on WMPC: shoes.' },
    ]);
    expect(result.intent).toBe('acknowledgement');
    expect(result.answer).toContain('anything else');
    expect(result.groups.products).toEqual([]);
    expect(mocks.search).not.toHaveBeenCalled();
    expect(mocks.help).not.toHaveBeenCalled();
  });

  // 2. "Okay" as a standalone message.
  it.each(['Okay', 'ok', 'OK!', 'Alright', 'Got it', 'Understood', 'Cool', 'Great'])('treats standalone "%s" conversationally', async (message) => {
    const result = await publicAssistantTurn(message);
    expect(result.intent).toBe('acknowledgement');
    expect(mocks.search).not.toHaveBeenCalled();
    expect(mocks.help).not.toHaveBeenCalled();
  });

  // 3. "Sure" following a yes/no question.
  it('interprets "Sure" as an answer to the assistant\'s yes/no question', () => {
    const decision = understand('Sure', replayConversation(['Find shoes']), { lastAssistantMessage: 'I couldn’t find a matching product right now. Would you like to try another product name or explore a similar category?' });
    expect(decision.intent).toBe('affirmative_response');
    expect(decision.answer).toContain('another product name');
    expect(decision.state?.query).toBe('shoes');
  });

  // 4. "Thanks" after receiving an answer.
  it('answers "Thanks" naturally and keeps the search context', async () => {
    const result = await publicAssistantTurn('Thanks', [{ role: 'user', text: 'Find shoes' }, { role: 'assistant', text: 'I found 2 published products on WMPC.' }]);
    expect(result.intent).toBe('thanks');
    expect(result.answer).toContain('You’re welcome');
    expect(mocks.search).not.toHaveBeenCalled();
  });

  // 5. "Yes" and "No" in contextual conversations.
  it('interprets Yes/No against the pending question, never as searches', () => {
    const state = replayConversation(['Find shoes']);
    const yes = understand('Yes', state, { lastAssistantMessage: 'Would you like to see cheaper options?' });
    expect(yes.intent).toBe('affirmative_response');
    expect(yes.state).toMatchObject({ query: 'shoes', sort: 'price_asc' });
    const no = understand('No', state, { lastAssistantMessage: 'Would you like to see cheaper options?' });
    expect(no.intent).toBe('negative_response');
    expect(no.answer).toContain('Let me know');
    // Yes cannot answer an open question — the assistant keeps asking, in context.
    const open = understand('Yes', state, { lastAssistantMessage: 'What products are you looking for?' });
    expect(open.intent).toBe('clarify');
    expect(open.state?.query).toBe('shoes');
  });

  it('greets without a search', () => {
    for (const message of ['Hello', 'Hi', 'How are you?']) expect(understand(message).state?.query).toBeUndefined();
    expect(understand('Hello').intent).toBe('greeting');
    expect(understand('How are you?').intent).toBe('casual');
  });
});

describe('retrieval relevance and result mixing', () => {
  // 6. Product search with no matching results.
  it('reports an empty product result honestly', async () => {
    const result = await publicAssistantTurn('Find zqxjk shoes');
    expect(result.answer).toContain('I couldn’t find a matching product right now. Would you like to try another product name or explore a similar category?');
    expect(result.grounding.source).toBe('discovery.public');
  });

  // 7. Product search where Help articles exist but are unrelated.
  it('never substitutes unrelated Help articles for missing products', async () => {
    mocks.help.mockResolvedValue(unrelatedGuidance);
    const result = await publicAssistantTurn('Find zqxjk shoes');
    expect(result.answer).not.toContain('published guidance instead');
    expect(result.answer).not.toContain('Booking services and appointments');
    expect(result.answer).not.toContain('damaged deliveries');
    expect(result.actions).toEqual([]);
    expect(mocks.help).not.toHaveBeenCalled();
  });

  // 8. A policy question that should retrieve a relevant Help article.
  it('retrieves the relevant Help article for a policy question', async () => {
    mocks.help.mockResolvedValue([{ title: 'Returns and refunds', body: 'Contact your seller before returning an item. Keep your order number ready.', slug: 'returns' }]);
    const result = await publicAssistantTurn('What is your return policy?');
    expect(result.answer).toContain('Contact your seller');
    expect(mocks.help).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ is_published: true }) }));
    expect(mocks.search).not.toHaveBeenCalled();
  });

  // 9. A request to summarize a specific post.
  it('summarizes the specific requested post, with its link', async () => {
    const body = `# How to shop safely on WMPC\n\n${'Shop safely by checking verified vendors before you pay. '.repeat(20)}Always keep your order number.`;
    mocks.blog.mockResolvedValue([{ id: 7, title: 'How to shop safely on WMPC', body, slug: 'shop-safely' }]);
    const result = await publicAssistantTurn('Summarize this post /blog/shop-safely');
    expect(result.answer).toContain('How to shop safely on WMPC');
    expect(result.answer).not.toContain('#');
    expect(result.actions.some(action => action.url === '/blog/shop-safely')).toBe(true);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  // 10. A search failure must not be presented as an empty result set.
  it('reports a search failure as temporary unavailability, not "no products"', async () => {
    mocks.search.mockRejectedValue(new Error('database down'));
    const result = await publicAssistantTurn('Find shoes');
    expect(result.answer).toContain('temporarily unavailable');
    expect(result.answer).not.toContain('couldn’t find a matching product');
    expect(result.grounding.source).toBe('retrieval_error');
  });

  // 11. "Show me cheaper ones" retains the original product category.
  it('refines the existing search for "show me cheaper ones"', async () => {
    await publicAssistantTurn('Show me cheaper ones', ['Find shoes']);
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ q: 'shoes', entityTypes: ['PRODUCT'], sort: 'price_asc' }));
  });

  it('enforces a whole-word relevance threshold ("ok" matches nothing)', () => {
    expect(knowledgeRelevance({ title: 'Booking services and appointments', body: 'Review the booking options on that listing.' }, 'ok')).toBe(0);
    expect(searchWebsiteHelp('ok')).toEqual([]);
    expect(searchWebsiteHelp('tracking orders').length).toBeGreaterThan(0);
  });
});

describe('article summary formatting', () => {
  // 12. Correct formatting of retrieved article summaries and links.
  it('strips markdown, keeps whole sentences, bounds length and links the source', () => {
    const body = `# Heading\n\n**Bold claim** about safe shopping. ${'Check the vendor rating and reviews carefully before paying for any item online today. '.repeat(12)}Final sentence here.`;
    const result = summarizeSource({ type: 'blog', id: 1, title: 'Safe shopping', body, url: '/blog/safe-shopping' }, 'summarize this post');
    expect(result).not.toContain('#');
    expect(result).not.toContain('**');
    expect(result.length).toBeLessThan(700);
    expect(result).toContain('/blog/safe-shopping');
    // A truncated excerpt must say so rather than pose as the full article.
    expect(result).toContain('Read more:');
  });
});
