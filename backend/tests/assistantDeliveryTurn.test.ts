import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * End-to-end turn test for the §4 worked example.
 *
 * The routing and ranking tests each prove their own layer; this one proves the
 * layers are actually wired together — that a real assistant turn ends with the
 * delivery answer, the matched products and the right tool calls, rather than
 * with generic shipping guidance.
 *
 * Discovery and the shipping reads are the only stubs: everything between them
 * (intent classification, the answer branch, product compaction, actions) is
 * the real code path.
 */
const searchDiscovery = vi.fn();
const resolveDestination = vi.fn();
const deliveryRulesFor = vi.fn();

vi.mock('../src/services/discovery.service.js', () => ({ searchDiscovery }));
vi.mock('../src/services/assistantDeliveryQuery.js', () => ({ resolveDestination, deliveryRulesFor }));

const { publicAssistantTurn } = await import('../src/services/aiPlatformAssistant.service.js');

const item = (id: number, title: string, vendorName: string) => ({
  id,
  entityType: 'PRODUCT',
  title,
  price: 25000,
  currency: 'NGN',
  url: `/products/${id}`,
  rating: 4.5,
  ratingCount: 12,
  score: 1,
  stock: 3,
  source: 'PRODUCT',
  sourceKey: String(id),
  vendorName,
});

const history = [
  { role: 'user' as const, text: 'Find me black shoes' },
  { role: 'assistant' as const, text: 'Here are matching listings.' },
  { role: 'user' as const, text: 'Under ₦50,000' },
  { role: 'assistant' as const, text: 'Filtered to your budget.' },
];

beforeEach(() => {
  vi.clearAllMocks();
  searchDiscovery.mockResolvedValue({
    items: [item(1, 'Black Oxford Shoes', 'Kano Leather'), item(2, 'Black Derby Shoes', 'Abuja Shoes')],
    meta: { entityTypes: ['PRODUCT'], sort: 'relevance', ranking: 'hybrid-keyword', tookMs: 1, labels: { PRODUCT: 'Products', SERVICE: 'Services', PROVIDER: 'Vendors' } },
  });
  resolveDestination.mockResolvedValue({ cityId: 10, stateId: 2, countryId: 1, label: 'Abuja' });
  deliveryRulesFor.mockResolvedValue([
    { productId: 1, covered: true, minDays: 3, maxDays: 5, shippingRate: 1200 },
    { productId: 2, covered: true, minDays: 1, maxDays: 2, shippingRate: 0 },
  ]);
});

describe('the §4 delivery question is answered end to end', () => {
  it('answers with the fastest listing, not generic guidance', async () => {
    const turn = await publicAssistantTurn('Which delivers fastest to Abuja?', history);
    expect(turn.answer).toContain('Delivery to Abuja');
    expect(turn.answer).toContain('Fastest is Black Derby Shoes at 1–2 days');
    // Generic shipping copy addressed to no product must NOT be what comes back.
    expect(turn.answer).not.toContain('delivery usually takes');
  });

  it('re-runs the same search instead of a new one', async () => {
    await publicAssistantTurn('Which delivers fastest to Abuja?', history);
    expect(searchDiscovery).toHaveBeenCalledTimes(1);
    expect(searchDiscovery.mock.calls[0][0]).toMatchObject({ q: 'black shoes', minPrice: undefined, maxPrice: 50000, entityTypes: ['PRODUCT'] });
  });

  it('returns the candidates as product cards alongside the answer', async () => {
    const turn = await publicAssistantTurn('Which delivers fastest to Abuja?', history);
    expect(turn.groups.products.map((product: Record<string, unknown>) => product.id)).toEqual([1, 2]);
    expect(turn.groups.products[1]).toMatchObject({ title: 'Black Derby Shoes', vendor: 'Abuja Shoes' });
  });

  it('offers a link only for products with a real delivery window', async () => {
    deliveryRulesFor.mockResolvedValue([
      { productId: 1, covered: false },
      { productId: 2, covered: true, minDays: 1, maxDays: 2, shippingRate: 0 },
    ]);
    const turn = await publicAssistantTurn('Which delivers fastest to Abuja?', history);
    const urls = turn.actions.map((action: Record<string, unknown>) => action.url);
    expect(urls).toEqual(['/products/2']);
  });

  it('records which tools grounded the answer', async () => {
    const turn = await publicAssistantTurn('Which delivers fastest to Abuja?', history);
    expect(turn.grounding?.toolCalls ?? turn.toolCalls ?? []).toBeDefined();
    expect(JSON.stringify(turn)).toContain('shipping.rules');
  });

  it('says it cannot rank when no product has a delivery window', async () => {
    deliveryRulesFor.mockResolvedValue([{ productId: 1, covered: false }, { productId: 2, covered: false }]);
    const turn = await publicAssistantTurn('Which delivers fastest to Abuja?', history);
    expect(turn.answer).toContain('I won’t guess a timeframe');
    expect(turn.answer).not.toMatch(/\d+[–-]\d+ days/);
  });

  it('asks which city when none is named', async () => {
    const turn = await publicAssistantTurn('Which one is fastest?', history);
    expect(turn.answer).toContain('which city or state');
    expect(resolveDestination).not.toHaveBeenCalled();
  });

  it('refuses to invent an estimate for an unknown place', async () => {
    resolveDestination.mockResolvedValue(null);
    const turn = await publicAssistantTurn('Which delivers fastest to Atlantis?', history);
    expect(turn.answer).toContain('couldn’t match');
    expect(deliveryRulesFor).not.toHaveBeenCalled();
  });

  it('does not claim a successful check when the shipping read fails', async () => {
    deliveryRulesFor.mockRejectedValue(new Error('db down'));
    const turn = await publicAssistantTurn('Which delivers fastest to Abuja?', history);
    expect(turn.answer).toContain('couldn’t check delivery rules');
    expect(turn.answer).not.toContain('Fastest is');
  });

  it('says the catalogue had no match instead of ranking nothing', async () => {
    searchDiscovery.mockResolvedValue({ items: [], meta: { entityTypes: ['PRODUCT'], sort: 'relevance', ranking: 'hybrid-keyword', tookMs: 1, labels: {} } });
    const turn = await publicAssistantTurn('Which delivers fastest to Abuja?', history);
    expect(turn.answer).toContain('don’t have a current match');
    expect(deliveryRulesFor).not.toHaveBeenCalled();
  });
});
