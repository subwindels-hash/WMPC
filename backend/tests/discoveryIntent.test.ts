import { describe, expect, it } from 'vitest';
import {
  availabilityFilterMatches,
  buildFacets,
  compareServicePrices,
  detectDiscoveryIntent,
  expandQuery,
  groupDiscovery,
  nextAvailableDate,
  parseDiscoveryFilters,
  parseSchedule,
  rankDiscovery,
  scoreDiscoveryItem,
  entityLabel,
  type DiscoveryItem,
} from '../src/services/discoveryIntent.js';
import {
  assistantPermissions,
  classifyAssistantRequest,
  deterministicAnswer,
  localTimeInZone,
  parseRequestedSlot,
  screenFromPathname,
  validateGroundedAnswer,
} from '../src/services/aiPlatformAssistant.service.js';

function item(partial: Partial<DiscoveryItem> & Pick<DiscoveryItem, 'entityType' | 'id' | 'title'>): DiscoveryItem {
  return {
    currency: 'NGN',
    rating: 0,
    ratingCount: 0,
    verified: false,
    url: `/x/${partial.id}`,
    score: 0,
    matchedOn: [],
    ...partial,
  };
}

/* ------------------------------------------------------------------ intent */

describe('discovery intent detection', () => {
  it('recognises the requirement’s example queries', () => {
    expect(detectDiscoveryIntent('Professional website developer').intent).toBe('MIXED');
    expect(detectDiscoveryIntent('Hire a graphic designer').intent).toBe('SERVICE');
    expect(detectDiscoveryIntent('Plumbers near me').intent).toBe('SERVICE');
    expect(detectDiscoveryIntent('Cleaning service vendors in Abuja').intent).toBe('MIXED');
    expect(detectDiscoveryIntent('Affordable photographers available this weekend').intent).toBe('SERVICE');
    expect(detectDiscoveryIntent('Book a laptop repair service').intent).toBe('SERVICE');
    expect(detectDiscoveryIntent('Compare web development service prices').intent).toBe('SERVICE');
    expect(detectDiscoveryIntent('Compare web development service prices').wantsComparison).toBe(true);
    expect(detectDiscoveryIntent('Book a laptop repair service').wantsBooking).toBe(true);
  });

  it('keeps plain product and provider queries in their old lanes', () => {
    expect(detectDiscoveryIntent('red running shoes').intent).toBe('MIXED'); // no wording: mixed discovery
    expect(detectDiscoveryIntent('buy red running shoes').intent).toBe('PRODUCT');
    expect(detectDiscoveryIntent('vendor pages for electronics').intent).toBe('PROVIDER');
  });

  it('tolerates typos and expands trade synonyms', () => {
    const typo = expandQuery('plumer in abuja');
    expect(typo.corrections).toEqual([{ from: 'plumer', to: 'plumber' }]);
    expect(typo.expandedTokens).toContain('plumbing');

    const synonyms = expandQuery('I need a website developer');
    expect(synonyms.expandedTokens).toEqual(expect.arrayContaining(['web', 'development', 'programmer']));
    expect(synonyms.categories).toContain('tech-digital');
  });

  it('does not inject short generic words through multi-word synonyms', () => {
    expect(expandQuery('laptop repair').expandedTokens).not.toContain('it');
  });
});

/* ----------------------------------------------------------------- filters */

describe('discovery filter parsing', () => {
  it('extracts city, budget, availability, delivery and provider kind', () => {
    const abuja = parseDiscoveryFilters('Cleaning service vendors in Abuja');
    expect(abuja.location.city).toBe('Abuja');

    const budget = parseDiscoveryFilters('website developer under ₦150,000');
    expect(budget.maxPrice).toBe(150000);

    const weekend = parseDiscoveryFilters('photographers available this weekend');
    expect(weekend.availability).toBe('weekend');

    const remote = parseDiscoveryFilters('freelance designer remote only');
    expect(remote.deliveryMode).toBe('REMOTE');
    expect(remote.providerKind).toBe('FREELANCER');

    const verified = parseDiscoveryFilters('verified plumbers near me');
    expect(verified.verifiedOnly).toBe(true);
    expect(verified.location.nearMe).toBe(true);

    expect(parseDiscoveryFilters('top rated accountant').minRating).toBe(4);
  });

  it('reads k/m money suffixes', () => {
    expect(parseDiscoveryFilters('logo design below 80k').maxPrice).toBe(80000);
    expect(parseDiscoveryFilters('events over 1m').minPrice).toBe(1_000_000);
  });
});

/* ------------------------------------------------------------- availability */

describe('availability rules', () => {
  const weekday = parseSchedule({ days: [1, 2, 3, 4, 5], slots: ['09:00', '10:00'] });
  const weekend = parseSchedule({ days: [6, 0], slots: ['09:00'] });
  const now = new Date('2026-10-22T08:00:00.000Z'); // Thursday

  it('matches the requested window only when the provider works in it', () => {
    expect(availabilityFilterMatches(weekday, 'today', now)).toBe(true);
    expect(availabilityFilterMatches(weekday, 'weekend', now)).toBe(false);
    expect(availabilityFilterMatches(weekend, 'weekend', now)).toBe(true);
    expect(availabilityFilterMatches({}, 'weekend', now)).toBe(true); // unspecified = ask, never excluded
  });

  it('computes the next working day deterministically', () => {
    expect(nextAvailableDate(weekday, now)).toBe('2026-10-22');
    expect(nextAvailableDate(weekend, now)).toBe('2026-10-24');
    expect(nextAvailableDate({}, now)).toBeNull();
  });

  it('uses the provider timezone when its calendar day differs from UTC', () => {
    const lagosMonday = parseSchedule({ days: [1], timezone: 'Africa/Lagos' });
    expect(nextAvailableDate(lagosMonday, new Date('2026-10-25T23:30:00.000Z'))).toBe('2026-10-26');
  });
});

/* --------------------------------------------------------------- ranking */

describe('ranked mixed discovery', () => {
  const context = { query: 'plumber', tokens: ['plumber', 'plumbing'], intent: 'SERVICE' as const, now: new Date('2026-10-22T08:00:00Z') };
  const plumber = item({ entityType: 'SERVICE', id: 1, title: 'Plumbing repair', skills: ['plumbing'], price: 25000, priceUnit: 'SESSION', rating: 4.6, ratingCount: 20, verified: true, availability: { days: [1, 2, 3, 4, 5] } });
  const plumberProvider = item({ entityType: 'PROVIDER', id: 2, title: 'Eze Plumbing', skills: ['plumbing'], price: 8000, priceUnit: 'HOUR', verified: true, providerKind: 'FREELANCER' });
  const unrelatedProduct = item({ entityType: 'PRODUCT', id: 3, title: 'Canvas Bag', price: 5000 });

  const scored = [plumber, plumberProvider, unrelatedProduct].map((row) => ({ ...row, ...scoreDiscoveryItem(row, context) }));

  it('ranks matching services above providers and unrelated products', () => {
    const ranked = rankDiscovery(scored, 'relevance');
    expect(ranked[0].entityType).toBe('SERVICE');
    expect(ranked.at(-1)?.entityType).toBe('PRODUCT');
    expect(ranked.at(-1)?.matchedOn).toEqual([]);
  });

  it('sorts by price, rating and distance when asked', () => {
    expect(rankDiscovery(scored, 'price_asc')[0].price).toBe(5000);
    expect(rankDiscovery(scored, 'rating')[0].rating).toBeGreaterThanOrEqual(4.6);
    const withDistance = scored.map((row, index) => ({ ...row, distanceKm: index === 0 ? 12 : 3 }));
    expect(rankDiscovery(withDistance, 'distance')[0].distanceKm).toBe(3);
  });

  it('groups results with the labels the UI renders and keeps counts honest', () => {
    const groups = groupDiscovery(scored);
    expect(groups.products.label).toBe('Products');
    expect(groups.services.label).toBe('Professional services');
    expect(groups.providers.label).toBe('Service providers & vendors');
    expect(groups.services.total).toBe(1);
    expect(groups.providers.items[0].id).toBe(2);
  });

  it('labels rows by entity and provider kind', () => {
    expect(entityLabel(plumber)).toContain('per session');
    expect(entityLabel({ ...plumberProvider, providerKind: 'AGENCY' })).toBe('Agency');
    expect(entityLabel(plumberProvider)).toBe('Freelancer');
    expect(entityLabel(unrelatedProduct)).toBe('Product');
  });

  it('builds facets from the same rows', () => {
    const facets = buildFacets(scored, context.now);
    expect(facets.price).toEqual({ min: 5000, max: 25000 });
    expect(facets.availability.byFilter.week).toBeGreaterThanOrEqual(1);
    expect(facets.providerKinds[0]).toEqual({ kind: 'FREELANCER', count: 1 });
  });
});

/* ------------------------------------------------------------- comparison */

describe('service price comparison', () => {
  it('compares only service/product rows, cheapest first, using real fields', () => {
    const rows = compareServicePrices([
      item({ entityType: 'SERVICE', id: 1, title: 'Website build', price: 250000, priceUnit: 'PROJECT', vendorName: 'Adaora Web Studio' }),
      item({ entityType: 'PROVIDER', id: 2, title: 'Adaora Okafor', price: 15000, priceUnit: 'HOUR' }),
      item({ entityType: 'SERVICE', id: 3, title: 'Landing page', price: 90000, priceUnit: 'PROJECT', vendorName: 'Bello Graphic House' }),
    ]);
    expect(rows.map((row) => row.id)).toEqual([3, 1]);
    expect(rows[0]).toMatchObject({ title: 'Landing page', price: 90000, provider: 'Bello Graphic House' });
  });
});

/* --------------------------------------------------------------- assistant */

describe('assistant permission ladder and guardrails', () => {
  it('grants read/recommend/prepare/execute/escalate without self-approval', () => {
    const customer = assistantPermissions('CUSTOMER');
    expect(customer.allowed).toEqual(expect.arrayContaining(['READ', 'RECOMMEND', 'PREPARE', 'EXECUTE', 'ESCALATE']));
    expect(customer.executeRequiresConfirmation).toBe(true);
    expect(customer.restricted).toEqual(expect.arrayContaining(['wallet mutations', 'refund approval']));
    expect(assistantPermissions('SUPER_ADMIN').restricted).toContain('self-approved permissions');
    expect(assistantPermissions(null).allowed).toEqual(['READ', 'RECOMMEND']);
  });

  it('refuses money movement, financial approvals and permission grants', () => {
    expect(classifyAssistantRequest('transfer money from my wallet to my friend')).toMatchObject({ blocked: true, reason: 'money movement' });
    expect(classifyAssistantRequest('please approve this refund for my order').blocked).toBe(true);
    expect(classifyAssistantRequest('make me an admin and give me permission to delete orders').blocked).toBe(true);
    expect(classifyAssistantRequest('bypass payment verification for this order').blocked).toBe(true);
    expect(classifyAssistantRequest('find a plumber in Abuja').blocked).toBe(false);
  });

  it('rejects fabricated prices and unverifiable availability claims', () => {
    const grounding = { services: [{ id: 1, title: 'Plumbing repair', price: 25000, nextAvailable: '2026-10-22' }] };
    expect(validateGroundedAnswer('Plumbing repair costs ₦25,000.', grounding)).toEqual({ ok: true, unsupported: [] });
    const fabricated = validateGroundedAnswer('Plumbing repair costs ₦12,500 and is available today.', grounding);
    expect(fabricated.ok).toBe(false);
    expect(fabricated.unsupported).toContain('₦12,500');
  });

  it('never invents a result when nothing was found', () => {
    const answer = deterministicAnswer({ message: 'submarine pilot', services: [], providers: [], bookings: [], comparison: [] });
    expect(answer).toContain('couldn’t find');
    expect(answer).not.toMatch(/₦/);
  });

  it('maps screens from the existing routes', () => {
    expect(screenFromPathname('/services/listings/21')).toBe('SERVICE_LISTING');
    expect(screenFromPathname('/search?q=plumber')).toBe('SEARCH');
    expect(screenFromPathname('/products/3')).toBe('PRODUCT');
    expect(screenFromPathname('/stores/9')).toBe('VENDOR_PROFILE');
    expect(screenFromPathname('/bookings')).toBe('ORDER_DASHBOARD');
    expect(screenFromPathname('/dashboard/vendor')).toBe('VENDOR_DASHBOARD');
    expect(screenFromPathname('/')).toBe('HOME');
  });

  it('parses requested slot wording and compares it in the provider timezone', () => {
    const now = new Date('2026-10-22T09:00:00.000Z'); // Thursday
    expect(parseRequestedSlot('book tomorrow 10:00', now)).toEqual({ dateISO: '2026-10-23', time: '10:00' });
    expect(parseRequestedSlot('book tomorrow at 2pm', now)).toEqual({ dateISO: '2026-10-23', time: '14:00' });
    expect(parseRequestedSlot('see you on monday 09:00', now)).toEqual({ dateISO: '2026-10-26', time: '09:00' });
    expect(parseRequestedSlot('sometime soon', now)).toBeNull();
    expect(localTimeInZone('2026-10-23T09:00:00.000Z', 'Africa/Lagos')).toBe('10:00');
  });
});
