import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MARKETPLACE_CATEGORIES, categorySlug } from '../prisma/marketplace-categories.js';

const mocks = vi.hoisted(() => ({ categories: vi.fn(), products: vi.fn(), counts: vi.fn(), search: vi.fn() }));
vi.mock('../src/config/database.js', () => ({
  getServiceContext: vi.fn(), withTenantId: (value: unknown) => value,
  withTenantContext: vi.fn(),
  withFreshTenantContext: (_: unknown, callback: (db: unknown) => unknown) => callback({
    productCategory: { findMany: mocks.categories },
    product: { groupBy: mocks.counts, findMany: mocks.products },
    page: { findMany: vi.fn().mockResolvedValue([]) }, helpArticle: { findMany: vi.fn().mockResolvedValue([]) },
    faqItem: { findMany: vi.fn().mockResolvedValue([]) }, blogPost: { findMany: vi.fn().mockResolvedValue([]) },
    forumTopic: { findMany: vi.fn().mockResolvedValue([]) }, forumPost: { findMany: vi.fn().mockResolvedValue([]) },
    communityPost: { findMany: vi.fn().mockResolvedValue([]) },
  }),
}));
vi.mock('../src/services/discovery.service.js', () => ({ searchDiscovery: mocks.search, relatedServiceBookings: vi.fn() }));

import { retrieveMarketplaceCategories, retrieveMarketplaceCategoryDetail } from '../src/services/assistantKnowledge.service.js';
import { publicAssistantTurn } from '../src/services/aiPlatformAssistant.service.js';

const rows = MARKETPLACE_CATEGORIES.flatMap(([name, slug, children], index) => {
  const id = index + 1;
  return [{ id, name, slug, parent_id: null as number | null }, ...children.split('|').map((child, n) => ({
    id: 1000 + index * 100 + n, name: child, slug: `${slug}--${categorySlug(child)}`, parent_id: id as number | null,
  }))];
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.categories.mockImplementation(({ where }: { where: { parent_id?: null } }) => Promise.resolve(where.parent_id === null ? rows.filter(row => row.parent_id === null) : rows));
  mocks.counts.mockResolvedValue([]); mocks.products.mockResolvedValue([]); mocks.search.mockResolvedValue({ items: [] });
});

describe('marketplace category knowledge', () => {
  it('retrieves every active department, even when it has no products', async () => {
    const categories = await retrieveMarketplaceCategories();
    expect(categories).toHaveLength(31);
    expect(mocks.categories).toHaveBeenCalledWith(expect.objectContaining({ where: { is_active: true, parent_id: null } }));
  });

  it('resolves every full department and subcategory name from the curated taxonomy', async () => {
    for (const row of rows) {
      const detail = await retrieveMarketplaceCategoryDetail(`Tell me about ${row.name} category`);
      expect(detail?.name, row.name).toBe(row.name);
    }
  });

  it('answers the full directory and detailed subcategory requests without inventing listings', async () => {
    const directory = await publicAssistantTurn('List all marketplace categories');
    expect(directory.grounding.source).toBe('website.category_directory');
    expect(directory.answer).toContain('31 active marketplace departments');
    expect(directory.answer).toContain('More Finds');
    const detail = await publicAssistantTurn('What are the subcategories in Electronics?');
    expect(detail.answer).toContain('15 subcategories in Electronics');
    expect(detail.answer).toContain('Mobile Phones & Accessories');
    expect(detail.answer).toContain('Chargers, Cables & Batteries');
    expect(detail.answer).toContain('No listing is published');
    expect(detail.grounding.source).toBe('website.category');
  });

  it('understands homepage aliases and long department names', async () => {
    const phones = await publicAssistantTurn('What is the Phones category?');
    expect(phones.answer).toContain('Mobile Phones & Accessories');
    const industrial = await publicAssistantTurn('Tell me about Industrial, Commercial & Scientific Equipment category');
    expect(industrial.answer).toContain('Industrial, Commercial & Scientific Equipment');
    expect(industrial.grounding.source).toBe('website.category');
  });

  it('handles all 31 supplied departments through the public assistant', async () => {
    for (const [name] of MARKETPLACE_CATEGORIES) {
      const result = await publicAssistantTurn(`Tell me about ${name} category`);
      expect(result.grounding.source, name).toBe('website.category');
      expect(result.answer, name).toContain(name);
    }
  });

  it('recognizes a bare category name without treating a product query as a category', async () => {
    const result = await publicAssistantTurn('Solar Street Lights');
    expect(result.grounding.source).toBe('website.category');
    expect(result.answer).toContain('Solar Street Lights');
    const productQuery = await publicAssistantTurn('solar street lights under 10000');
    expect(productQuery.grounding.source).not.toBe('website.category');
  });

  it('recognizes categories after previous turns, including a failed product search', async () => {
    const history = [
      { role: 'user' as const, text: 'hi' },
      { role: 'assistant' as const, text: 'Hello! How can I help?' },
      { role: 'user' as const, text: 'Find Solar Street Lights' },
      { role: 'assistant' as const, text: 'I couldn’t find a matching product right now. Would you like to try another product name or explore a similar category?' },
    ];
    const retried = await publicAssistantTurn('Find Solar Street Lights', history);
    expect(retried.answer).toContain('Solar Street Lights is a marketplace subcategory in Energy, Solar & Electrical');
    expect(retried.actions.some(action => action.label === 'Browse Solar Street Lights')).toBe(true);
    const result = await publicAssistantTurn('Solar Street Lights', history);
    expect(result.grounding.source).toBe('website.category');
    expect(result.answer).toContain('Energy, Solar & Electrical');
    expect(result.actions.some(action => action.label === 'Browse Solar Street Lights')).toBe(true);
  });

  it('offers the exact live category after an empty find search, without replacing product results', async () => {
    const result = await publicAssistantTurn('find Solar Street Lights');
    expect(result.answer).toContain('Solar Street Lights is a marketplace subcategory in Energy, Solar & Electrical');
    expect(result.actions.some(action => action.label === 'Browse Solar Street Lights')).toBe(true);
    const ambiguous = await publicAssistantTurn('find Baby Clothing');
    expect(ambiguous.answer).toContain('more than one department');
    expect(ambiguous.actions).toHaveLength(2);
    const clarification = await publicAssistantTurn('Fashion & Clothing', [
      { role: 'user', text: 'find Baby Clothing' },
      { role: 'assistant', text: ambiguous.answer },
    ]);
    expect(clarification.answer).toContain('It belongs to Fashion & Clothing');
    const unknown = await publicAssistantTurn('find imaginary product');
    expect(unknown.answer).not.toContain('marketplace subcategory');
    const constrained = await publicAssistantTurn('find Solar Street Lights under 10000');
    expect(constrained.answer).not.toContain('marketplace subcategory');
    mocks.search.mockResolvedValue({ items: [{ entityType: 'PRODUCT', id: 1, title: 'Solar Street Light', url: '/products/1', currency: 'NGN' }] });
    const products = await publicAssistantTurn('find Solar Street Lights');
    expect(products.groups.products).toHaveLength(1);
    expect(products.grounding.toolCalls).not.toContain('catalogue.categories');
  });

  it.each(['category', 'find category', 'show me the categories'])('opens the full category directory for %s', async message => {
    const result = await publicAssistantTurn(message);
    expect(result.grounding.source).toBe('website.category_directory');
    expect(result.answer).toContain('31 active marketplace departments');
  });

  it('disambiguates repeated subcategory names and respects an explicit parent', async () => {
    const ambiguous = await publicAssistantTurn('Tell me about Baby Clothing category');
    expect(ambiguous.answer).toContain('more than one department');
    expect(ambiguous.answer).toContain('Fashion & Clothing');
    expect(ambiguous.answer).toContain('Baby, Kids & Toys');
    expect(ambiguous.actions).toHaveLength(2);
    const reply = await publicAssistantTurn('Fashion & Clothing', [
      { role: 'user', text: 'Tell me about Baby Clothing category' },
      { role: 'assistant', text: ambiguous.answer },
    ]);
    expect(reply.answer).toContain('It belongs to Fashion & Clothing');
    const scoped = await publicAssistantTurn('Tell me about Baby Clothing in Fashion & Clothing category');
    expect(scoped.answer).toContain('It belongs to Fashion & Clothing');
    expect(scoped.answer).not.toContain('more than one department');
  });

  it('does not expose categories hidden directly or by a hidden parent', async () => {
    await retrieveMarketplaceCategoryDetail('Electronics category');
    expect(mocks.categories).toHaveBeenCalledWith(expect.objectContaining({ where: { is_active: true, OR: [{ parent_id: null }, { parent: { is_active: true } }] } }));
  });
});
