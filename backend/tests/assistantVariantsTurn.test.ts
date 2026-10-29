import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * VARIANT SELECTION end to end (§6).
 *
 * The unit suite proves the parsing and wording; this proves the layers are
 * wired — that a real assistant turn reads `Product.variant_options` for the
 * products in context and answers from them, rather than with the old canned
 * "share the link" reply.
 *
 * Discovery and the product read are the only stubs.
 */
const searchDiscovery = vi.fn();
const variantOptionsFor = vi.fn();

vi.mock('../src/services/discovery.service.js', () => ({ searchDiscovery, relatedServiceBookings: vi.fn() }));
vi.mock('../src/services/assistantVariantsQuery.js', () => ({ variantOptionsFor }));
vi.mock('../src/config/database.js', () => ({
  getServiceContext: vi.fn(() => ({ tenantId: 1, serviceIdentity: 'test' })),
  withTenantContext: (_c: unknown, fn: (db: unknown) => unknown) => fn({}),
  withFreshTenantContext: (_c: unknown, fn: (db: unknown) => unknown) => fn({}),
  withTenantId: <T>(d: T) => d,
  runWithTenantContext: (_c: unknown, fn: () => unknown) => fn(),
}));

const { publicAssistantTurn } = await import('../src/services/aiPlatformAssistant.service.js');

const product = (id: number, title: string, vendor: string) => ({
  id, entityType: 'PRODUCT', title, price: 25000, currency: 'NGN', url: `/products/${id}`,
  rating: 4.4, ratingCount: 9, score: 1, stock: 5, source: 'PRODUCT', sourceKey: String(id), vendorName: vendor,
});

const history = [
  { role: 'user' as const, text: 'Find me black shoes' },
  { role: 'assistant' as const, text: 'Here are matching listings.' },
];

beforeEach(() => {
  vi.clearAllMocks();
  searchDiscovery.mockResolvedValue({ items: [product(1, 'Black Oxford Shoes', 'Kano Leather'), product(2, 'Black Derby Shoes', 'Abuja Shoes')], meta: {} });
  variantOptionsFor.mockResolvedValue([
    { id: 1, title: 'Black Oxford Shoes', vendor: 'Kano Leather', raw: { colors: ['black', 'brown'], sizes: ['40', '41', '42'], weights: [] }, found: true },
    { id: 2, title: 'Black Derby Shoes', vendor: 'Abuja Shoes', raw: { colors: ['black'], sizes: ['41', '43'], weights: [] }, found: true },
  ]);
});

describe('the variant question is answered from the listings', () => {
  it('confirms a size that the listing actually offers', async () => {
    const turn = await publicAssistantTurn('do you have these in size 42?', history);
    expect(turn.answer).toContain('sizes: 40, 41, 42');
    expect(turn.answer).toContain('✓ 42 is offered');
    expect(turn.answer).not.toContain('share the product name');
  });

  it('says a size is not offered on the listing that lacks it', async () => {
    const turn = await publicAssistantTurn('do you have these in size 42?', history);
    expect(turn.answer).toContain('✗ 42 is not offered as a size');
  });

  it('reads the real options for the products already in context', async () => {
    await publicAssistantTurn('are there other sizes?', history);
    expect(variantOptionsFor).toHaveBeenCalledWith([{ id: 1, title: 'Black Oxford Shoes', vendor: 'Kano Leather' }, { id: 2, title: 'Black Derby Shoes', vendor: 'Abuja Shoes' }]);
  });

  it('re-runs the same search instead of starting a new one', async () => {
    await publicAssistantTurn('do you have these in size 42?', history);
    expect(searchDiscovery).toHaveBeenCalledTimes(1);
    expect(searchDiscovery.mock.calls[0][0]).toMatchObject({ q: 'black shoes', entityTypes: ['PRODUCT'] });
  });

  it('returns the products as cards alongside the answer', async () => {
    const turn = await publicAssistantTurn('do you have these in size 42?', history);
    expect(turn.groups.products.map((row: Record<string, unknown>) => row.id)).toEqual([1, 2]);
  });
});

describe('the honesty caveats survive the wiring', () => {
  it('never promises per-option stock', async () => {
    const turn = await publicAssistantTurn('do you have these in size 42?', history);
    expect(turn.answer).toContain('Stock is held against the product');
  });

  it('does not imply the cart records the choice', async () => {
    const turn = await publicAssistantTurn('do you have these in size 42?', history);
    expect(turn.answer).toMatch(/cart holds the product, not the choice/i);
  });

  it('says the catalogue had no match instead of describing nothing', async () => {
    searchDiscovery.mockResolvedValue({ items: [], meta: {} });
    const turn = await publicAssistantTurn('do you have these in size 42?', history);
    expect(turn.answer).toContain('don’t have a current match');
    expect(variantOptionsFor).not.toHaveBeenCalled();
  });

  it('does not claim to have checked when the option read fails', async () => {
    variantOptionsFor.mockRejectedValue(new Error('db down'));
    const turn = await publicAssistantTurn('do you have these in size 42?', history);
    expect(turn.answer).toContain('couldn’t read the variant options');
    expect(turn.answer).not.toContain('✓');
  });

  it('reports a withdrawn listing rather than its old options', async () => {
    variantOptionsFor.mockResolvedValue([
      { id: 1, title: 'Black Oxford Shoes', vendor: 'Kano Leather', raw: null, found: false },
      { id: 2, title: 'Black Derby Shoes', vendor: 'Abuja Shoes', raw: null, found: false },
    ]);
    const turn = await publicAssistantTurn('do you have these in size 42?', history);
    expect(turn.answer).toContain('no longer listed');
  });
});
