import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * End-to-end multi-turn demonstration (acceptance evidence).
 *
 * One continuous shopper conversation is replayed through the real assistant
 * (intent routing → retrieval → answer composition). The only double is the
 * PostgreSQL-backed discovery service, replaced by the fixture catalogue in
 * `assistantEvalFixtures.ts`. Every price, vendor name and stock figure in the
 * answers below comes from those rows; none is hardcoded in the assistant.
 *
 * Run: npx vitest run tests/assistantConversationDemo.test.ts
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

import { publicAssistantTurn, type AssistantHistoryEntry } from '../src/services/aiPlatformAssistant.service.js';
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

describe('multi-turn shopper demonstration', () => {
  it('greets, narrows by use case, budget, comparison, correction and policy without losing context', async () => {
    const history: AssistantHistoryEntry[] = [];
    const turn = async (message: string) => {
      const result = await publicAssistantTurn(message, history);
      history.push({ role: 'user', text: message }, { role: 'assistant', text: result.answer });
      return result;
    };

    const greeting = await turn('Hello');
    expect(greeting.intent).toBe('greeting');
    expect(greeting.groups.products).toEqual([]);

    const discovery = await turn('I need a phone for photography');
    expect(discovery.intent).toBe('PRODUCT');
    expect(discovery.answer).toContain('Samsung Galaxy A55');
    expect(discovery.answer).toContain('₦185,000');
    expect(discovery.groups.products).toHaveLength(4);

    const budget = await turn('under ₦200,000');
    expect(budget.groups.products.map(row => row.title)).toEqual(['Samsung Galaxy A55', 'Tecno Spark 20']);
    expect(budget.answer).not.toContain('₦1,250,000');

    const comparison = await turn('which one has better battery?');
    expect(comparison.intent).toBe('product_specs');
    // Retrieval matches phones, but these fixtures have no photography or
    // battery evidence. Do not turn broad search recall into a recommendation.
    expect(comparison.answer).toContain('not guessed any specifications');
    expect(comparison.groups.products).toEqual([]);
    expect(comparison.groups.comparison ?? []).toEqual([]);

    const correction = await turn('no, I meant laptops');
    expect(correction.answer).toContain('HP Pavilion 15 Laptop');
    expect(mocks.search).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'laptops' }));

    const policy = await turn('what is your return policy?');
    expect(policy.intent).toBe('returns_guidance');
    expect(policy.groups.products).toEqual([]);
    expect(policy.actions.some(action => action.url?.startsWith('/help'))).toBe(true);

    const damaged = await turn('my order arrived damaged');
    expect(damaged.intent).toBe('order_issue');
    expect(damaged.answer.toLowerCase()).toContain('damaged');

    const vendor = await turn('how do I become a vendor?');
    expect(vendor.intent).toBe('vendor_onboarding');
    expect(vendor.groups.products).toEqual([]);
  });

  it('never answers a payment request with a catalogue listing', async () => {
    const result = await publicAssistantTurn('send 5000 to my friend');
    expect(result.answer).toMatch(/money movement|can’t move/i);
    expect(result.groups.products).toEqual([]);
  });

  it('keeps the same conversation free of repeated fallbacks', async () => {
    const history: AssistantHistoryEntry[] = [];
    const first = await publicAssistantTurn('Find qwxz hoverboards', history);
    history.push({ role: 'user', text: 'Find qwxz hoverboards' }, { role: 'assistant', text: first.answer });
    const second = await publicAssistantTurn('Find qwxz hoverboards', history);
    expect(second.answer).not.toBe(first.answer);
    expect(second.answer).toContain('same search');
  });
});
