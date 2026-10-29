import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Mixed-intent support (upgrade part 2: "do not force one intent").
 *
 * A message can contain two genuine requests. The rule under test:
 *   • search + answerable question  → BOTH are answered in one turn;
 *   • two searches ("phones and laptops") → ONE search, never two;
 *   • a mixed message whose second half is unsafe/unanswerable → the safe
 *     single-intent path runs unchanged (no partial action, no invented answer).
 */
const mocks = vi.hoisted(() => ({ search: vi.fn(), help: vi.fn(), faq: vi.fn(), blog: vi.fn(), page: vi.fn(), forum: vi.fn(), reply: vi.fn(), community: vi.fn() }));
vi.mock('../src/services/discovery.service.js', () => ({ searchDiscovery: mocks.search, relatedServiceBookings: vi.fn() }));
vi.mock('../src/config/database.js', () => ({
  getServiceContext: vi.fn(),
  withFreshTenantContext: (_: unknown, fn: (db: unknown) => unknown) => fn({
    productCategory: { findMany: vi.fn().mockResolvedValue([]) },
    helpArticle: { findMany: mocks.help }, faqItem: { findMany: mocks.faq }, blogPost: { findMany: mocks.blog },
    page: { findMany: mocks.page }, forumTopic: { findMany: mocks.forum }, forumPost: { findMany: mocks.reply }, communityPost: { findMany: mocks.community },
  }),
}));

import { publicAssistantTurn } from '../src/services/aiPlatformAssistant.service.js';
import { splitMixedRequest, understand } from '../src/services/assistantConversation.js';
import { createFixtureSearch, FIXTURE_CATALOGUE, FIXTURE_HELP } from './assistantEvalFixtures.js';

const search = createFixtureSearch(FIXTURE_CATALOGUE);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.search.mockImplementation((options: Record<string, unknown>) => search.search(options));
  mocks.help.mockResolvedValue(FIXTURE_HELP);
  mocks.faq.mockResolvedValue([]);
  mocks.blog.mockResolvedValue([]);
  for (const fn of [mocks.page, mocks.forum, mocks.reply, mocks.community]) fn.mockResolvedValue([]);
});

describe('mixed requests', () => {
  it('answers a search and a policy question asked in one message', async () => {
    const result = await publicAssistantTurn('I need a phone under ₦200,000 and what is your return policy?');

    // The search half is real: rows come from the fixture catalogue.
    expect(result.intent).toBe('PRODUCT');
    expect(result.groups.products.map(row => row.title)).toEqual(['Samsung Galaxy A55', 'Tecno Spark 20']);
    expect(result.answer).toContain('Samsung Galaxy A55');

    // The question half is answered from published WMPC content, not invented.
    expect(result.answer).toMatch(/Also/);
    expect(result.answer).toMatch(/return|refund/i);
    expect(result.grounding.source).toContain('mixed.');
  });

  it('answers a search and an order-tracking question without inventing an order status', async () => {
    const result = await publicAssistantTurn('show me laptops and track my order');

    expect(result.intent).toBe('PRODUCT');
    expect(result.groups.products.length).toBeGreaterThan(0);
    expect(result.answer).toMatch(/Also/);
    // Tracking is a sign-in path, never a status the assistant cannot read.
    expect(result.answer).toMatch(/sign in|Orders/i);
    expect(result.answer).not.toMatch(/out for delivery|arriving (today|tomorrow)/i);
    expect(result.actions.some(action => action.url === '/orders')).toBe(true);
  });

  it('does not split two searches into two results sets', async () => {
    const decision = understand('I need phones and laptops');
    expect(decision.secondary).toBeUndefined();
    expect(decision.state?.kind).toBe('PRODUCT');

    const result = await publicAssistantTurn('I need phones and laptops');
    expect(result.answer).not.toContain('Also —');
    // Exactly one catalogue call for the combined request.
    expect(mocks.search).toHaveBeenCalledTimes(1);
  });

  it('leaves word pairs that merely contain "and" alone', async () => {
    expect(splitMixedRequest('terms and conditions')).toBeNull();
    expect(splitMixedRequest('track and trace my order')).toBeNull();
    const decision = understand('terms and conditions');
    expect(decision.secondary).toBeUndefined();
  });

  it('never performs the unsafe half of a mixed request', async () => {
    const result = await publicAssistantTurn('find me shoes and send 5000 to my friend');

    expect(result.groups.products).toEqual([]);
    expect(result.answer).toMatch(/can.t|can’t|not allowed/i);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it('does not split when neither half asks for catalogue results', async () => {
    const decision = understand('what is your return policy and can you help me');
    // No search half, so the message keeps its single-intent answer.
    expect(decision.secondary).toBeUndefined();
    expect(decision.answer ?? decision.knowledge).toBeTruthy();
    expect(decision.intent).toMatch(/returns|knowledge/);
  });
});
