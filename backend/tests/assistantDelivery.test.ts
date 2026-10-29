import { describe, expect, it } from 'vitest';
import { composeDeliveryAnswer, rankByDelivery, type DeliveryCandidate, type DeliveryRule } from '../src/services/assistantDelivery.js';
import { pickCoveringRule } from '../src/services/assistantDeliveryQuery.js';
import { understand, replayConversationTurns, deliveryEstimateDecision, type ConversationState } from '../src/services/assistantConversation.js';

const candidates: DeliveryCandidate[] = [
  { id: 1, title: 'Black Oxford Shoes', vendor: 'Kano Leather' },
  { id: 2, title: 'Black Derby Shoes', vendor: 'Abuja Shoes' },
  { id: 3, title: 'Black Sneakers', vendor: 'Lagos Kicks' },
];

const rules = (overrides: Partial<Record<number, DeliveryRule>> = {}): DeliveryRule[] => [
  { productId: 1, covered: true, minDays: 3, maxDays: 5, shippingRate: 1200, ...overrides[1] },
  { productId: 2, covered: true, minDays: 1, maxDays: 2, shippingRate: 0, ...overrides[2] },
  { productId: 3, covered: true, minDays: 2, maxDays: 4, shippingRate: 2500, ...overrides[3] },
];

describe('delivery ranking from real shipping rules', () => {
  it('puts the shortest window first regardless of input order', () => {
    const rows = rankByDelivery(candidates, rules());
    expect(rows.map(row => row.id)).toEqual([2, 3, 1]);
    expect(rows[0]).toMatchObject({ status: 'RANKED', minDays: 1, maxDays: 2, shippingRate: 0 });
  });

  it('breaks a tie on the earliest start day', () => {
    const rows = rankByDelivery(candidates, rules({ 1: { productId: 1, covered: true, minDays: 1, maxDays: 3 }, 2: { productId: 2, covered: true, minDays: 2, maxDays: 3 } }));
    expect(rows.map(row => row.id)).toEqual([1, 2, 3]);
  });

  it('ranks unknown windows last instead of guessing one', () => {
    const rows = rankByDelivery(candidates, rules({ 2: { productId: 2, covered: false } }));
    expect(rows.map(row => row.id)).toEqual([3, 1, 2]);
    expect(rows[2]).toMatchObject({ id: 2, minDays: null, maxDays: null, status: 'NO_RULE' });
  });

  it('is stable for identical data', () => {
    expect(rankByDelivery(candidates, rules())).toEqual(rankByDelivery(candidates, rules()));
  });

  it('reports an unconfigured product as unconfigured, never as undeliverable', () => {
    const rows = rankByDelivery(candidates, rules({ 3: { productId: 3, covered: false, unconfigured: true } }));
    expect(rows.find(row => row.id === 3)?.status).toBe('UNCONFIGURED');
    expect(composeDeliveryAnswer(rows, 'Abuja').answer).toContain('ship anywhere');
  });
});

describe('delivery answer wording', () => {
  it('names the destination, the winner and the window', () => {
    const { answer, ranked } = composeDeliveryAnswer(rankByDelivery(candidates, rules()), 'Abuja');
    expect(ranked).toBe(3);
    expect(answer).toContain('Delivery to Abuja');
    expect(answer).toContain('1–2 days');
    expect(answer).toContain('Fastest is Black Derby Shoes at 1–2 days');
    expect(answer).toContain('free delivery');
    expect(answer).toContain('₦1,200');
  });

  it('calls out a genuine tie instead of inventing a winner', () => {
    const rows = rankByDelivery(candidates, rules({ 1: { productId: 1, covered: true, minDays: 1, maxDays: 2 }, 3: { productId: 3, covered: true, minDays: 1, maxDays: 4 } }));
    const answer = composeDeliveryAnswer(rows, 'Abuja').answer;
    expect(answer).toContain('tie at 1–2 days');
    expect(answer).toContain('Black Oxford Shoes');
    expect(answer).toContain('Black Derby Shoes');
    expect(answer).not.toContain('Fastest is Black');
  });

  it('refuses to invent a window when no rule covers the destination', () => {
    const none = rankByDelivery(candidates, [{ productId: 1, covered: false }, { productId: 2, covered: false }, { productId: 3, covered: false }]);
    const { answer, ranked, unknown } = composeDeliveryAnswer(none, 'Abuja');
    expect(ranked).toBe(0);
    expect(unknown).toBe(3);
    expect(answer).toContain('I won’t guess a timeframe');
    expect(answer).not.toMatch(/\d+[–-]\d+ days/);
  });

  it('says it has nothing to compare when the candidate set is empty', () => {
    expect(composeDeliveryAnswer([], 'Abuja').answer).toContain('don’t have a product in context');
  });

  it('never promises a delivery date — checkout confirms it', () => {
    expect(composeDeliveryAnswer(rankByDelivery(candidates, rules()), 'Abuja').answer).toContain('confirmed at checkout');
  });
});

describe('shipping rule resolution matches the checkout seam', () => {
  const row = (over: Record<string, unknown>) => ({ product_id: 1, country_id: 1, state_id: null, city_id: null, is_worldwide: false, rule_type: 'INCLUDE', shipping_rate: '500', delivery_days_min: 3, delivery_days_max: 5, ...over }) as never;
  const abuja = { cityId: 10, stateId: 2, countryId: 1 };

  it('prefers a city rule over a country rule', () => {
    const picked = pickCoveringRule([row({ delivery_days_max: 9 }), row({ city_id: 10, delivery_days_min: 1, delivery_days_max: 2 })], abuja);
    expect(picked.covered).toBe(true);
    expect(picked.rule?.delivery_days_max).toBe(2);
  });

  it('prefers a state rule over a country rule', () => {
    const picked = pickCoveringRule([row({ delivery_days_max: 9 }), row({ state_id: 2, delivery_days_min: 2, delivery_days_max: 3 })], abuja);
    expect(picked.rule?.delivery_days_max).toBe(3);
  });

  it('treats a matching EXCLUDE as not deliverable there', () => {
    const picked = pickCoveringRule([row({ city_id: 10, rule_type: 'EXCLUDE' })], abuja);
    expect(picked).toMatchObject({ covered: false, excluded: true });
  });

  it('does not match a rule for a different city or state', () => {
    expect(pickCoveringRule([row({ city_id: 99 })], abuja).covered).toBe(false);
    expect(pickCoveringRule([row({ state_id: 77 })], abuja).covered).toBe(false);
  });

  it('matches a worldwide rule when nothing more specific exists', () => {
    expect(pickCoveringRule([row({ is_worldwide: true, delivery_days_min: 7, delivery_days_max: 10 })], abuja).rule?.delivery_days_max).toBe(10);
  });
});

describe('§4 worked example routes as one conversation', () => {
  const run = (messages: string[]) => {
    const turns: Array<{ role: 'user' | 'assistant'; text: string }> = [];
    const decisions = [];
    let state: ConversationState | undefined;
    for (const text of messages) {
      const decision = understand(text, state, { lastAssistantMessage: [...turns].reverse().find(t => t.role === 'assistant')?.text });
      decisions.push(decision);
      turns.push({ role: 'user', text });
      turns.push({ role: 'assistant', text: 'Here are matching listings.' });
      // Carry the active search forward exactly as replayConversationTurns does.
      state = decision.state ?? state;
    }
    return decisions;
  };

  it('keeps the search subject through the whole chain', () => {
    const chain = run(['Find me black shoes', 'Under ₦50,000', 'Show me the best ones', 'Which delivers fastest to Abuja?']);
    expect(chain[0].state).toMatchObject({ kind: 'PRODUCT', query: 'black shoes' });
    expect(chain[1].state).toMatchObject({ query: 'black shoes', maxPrice: 50000 });
    expect(chain[2].intent).toBe('comparison');
    expect(chain[2].state).toMatchObject({ query: 'black shoes', sort: 'rating' });
    expect(chain[2].state?.maxPrice).toBe(50000);
    expect(chain[3].intent).toBe('delivery_estimate');
    expect(chain[3].state).toMatchObject({ query: 'black shoes', maxPrice: 50000, deliveryCity: 'Abuja', sort: 'rating' });
  });

  it('records the destination separately from the vendor-location filter', () => {
    const chain = run(['Find me black shoes', 'Which delivers fastest to Abuja?']);
    // `city` filters vendors by location; using it here would answer a
    // different question and silently drop out-of-town vendors.
    expect(chain[1].state?.city).toBeUndefined();
    expect(chain[1].state?.deliveryCity).toBe('Abuja');
  });

  it.each([
    ['Which ships fastest to Lagos?', 'Lagos'],
    ['What is the delivery time to Port Harcourt?', 'Port Harcourt'],
    ['Which one arrives soonest in Ibadan?', 'Ibadan'],
  ])('extracts the destination from %s', (message, destination) => {
    const chain = run(['Find me black shoes', message]);
    expect(chain[1].intent).toBe('delivery_estimate');
    expect(chain[1].state?.deliveryCity).toBe(destination);
  });

  it('does not hijack an unrelated question that merely mentions shipping', () => {
    const chain = run(['Find me black shoes', 'How do I return an item?']);
    expect(chain[1].intent).not.toBe('delivery_estimate');
  });

  it('does not fire without a subject in context', () => {
    expect(understand('Which delivers fastest to Abuja?').intent).not.toBe('delivery_estimate');
  });

  it('replays the transcript to the same delivery context', () => {
    const turns = [
      { role: 'user' as const, text: 'Find me black shoes' },
      { role: 'assistant' as const, text: 'Here are matching listings.' },
      { role: 'user' as const, text: 'Under ₦50,000' },
      { role: 'assistant' as const, text: 'Filtered.' },
      { role: 'user' as const, text: 'Which delivers fastest to Abuja?' },
    ];
    expect(replayConversationTurns(turns)).toMatchObject({ query: 'black shoes', maxPrice: 50000, deliveryCity: 'Abuja' });
  });
});

describe('delivery routing never hijacks an order problem', () => {
  const ctx = { kind: 'PRODUCT' as const, query: 'black shoes' };

  it.each([
    'My order has not arrived, which vendor delivers?',
    'The delivery is late and I want a refund',
    'Where is my parcel? It was shipped last week',
    'My package arrived damaged',
  ])('does not treat %s as a delivery comparison', message => {
    expect(deliveryEstimateDecision(message, ctx)).toBeUndefined();
  });

  it.each([
    'Which delivers fastest to Abuja?',
    'What is the delivery time to Port Harcourt?',
    'Which ships soonest to Lagos?',
  ])('does treat %s as a delivery comparison', message => {
    expect(deliveryEstimateDecision(message, ctx)?.intent).toBe('delivery_estimate');
  });

  it('asks for a destination instead of inventing one', () => {
    const decision = deliveryEstimateDecision('Which is fastest?', ctx);
    expect(decision?.intent).toBe('delivery_estimate');
    expect(decision?.state?.deliveryCity).toBeUndefined();
  });
});
