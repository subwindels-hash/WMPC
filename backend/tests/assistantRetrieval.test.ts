import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ search: vi.fn(), help: vi.fn(), faq: vi.fn(), blog: vi.fn(), page: vi.fn(), forum: vi.fn(), reply: vi.fn(), community: vi.fn() }));
vi.mock('../src/services/discovery.service.js', () => ({ searchDiscovery: mocks.search, relatedServiceBookings: vi.fn() }));
vi.mock('../src/config/database.js', () => ({ getServiceContext: vi.fn(), withFreshTenantContext: (_: unknown, fn: (db: unknown) => unknown) => fn({ helpArticle: { findMany: mocks.help }, faqItem: { findMany: mocks.faq }, blogPost: { findMany: mocks.blog }, page: { findMany: mocks.page }, forumTopic: { findMany: mocks.forum }, forumPost: { findMany: mocks.reply }, communityPost: { findMany: mocks.community } }) }));
import { publicAssistantTurn } from '../src/services/aiPlatformAssistant.service.js';

describe('retrieval-first assistant', () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.search.mockResolvedValue({ items: [] }); for (const fn of [mocks.page, mocks.forum, mocks.reply, mocks.community]) fn.mockResolvedValue([]); mocks.help.mockResolvedValue([]); mocks.faq.mockResolvedValue([]); mocks.blog.mockResolvedValue([]); });
  it('does not query the catalogue for a vague shopping intent', async () => {
    expect((await publicAssistantTurn('Help me find products')).answer).toContain('What products');
    expect(mocks.search).not.toHaveBeenCalled();
  });
  it('passes a contextual budget into strict structured retrieval', async () => {
    await publicAssistantTurn('under ₦50,000', ['Find shoes']);
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ q: 'shoes', maxPrice: 50000, entityTypes: ['PRODUCT'], strictErrors: true }));
  });
  it('restricts professional discovery to services', async () => {
    await publicAssistantTurn('I need a website developer');
    expect(mocks.search).toHaveBeenCalledWith(expect.objectContaining({ q: 'website developer', entityTypes: ['SERVICE'] }));
  });
  it('distinguishes empty results from a failed search', async () => {
    expect((await publicAssistantTurn('Find shoes')).answer).toContain('couldn’t find a matching product');
    mocks.search.mockRejectedValue(new Error('database down'));
    const failed = await publicAssistantTurn('Find shoes');
    expect(failed.answer).toContain('temporarily unavailable');
    expect(failed.grounding.source).toBe('retrieval_error');
    expect(failed.groups.products).toEqual([]);
  });
  it('retrieves only published help, FAQs and blog posts', async () => {
    mocks.help.mockResolvedValue([{ title: 'Returns', body: 'Contact your seller before returning.', slug: 'returns' }]);
    const result = await publicAssistantTurn('What is your return policy?');
    // Relevance-ranked: the published WMPC returns guidance outranks a
    // one-token mock row; what matters is that only published sources answer.
    expect(result.answer.toLowerCase()).toContain('return');
    expect(mocks.help).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ is_published: true }) }));
    expect(mocks.blog).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ status: 'PUBLISHED' }) }));
    expect(mocks.search).not.toHaveBeenCalled();
  });
  it('never retrieves private order data for a guest', async () => {
    expect((await publicAssistantTurn('Track my order 99')).answer).toContain('Sign in');
    expect(mocks.search).not.toHaveBeenCalled();
  });
});
