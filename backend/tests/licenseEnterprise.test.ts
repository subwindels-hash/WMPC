import { expect, it } from 'vitest';
import { evaluate, simulate, replay, faults, type Fault } from '../scripts/license-enterprise.js';

it('restores the independent cohorts once despite duplicate delivery', () => {
  const { paused, restored } = simulate();
  expect(restored).toEqual(paused);
  expect(replay(restored, ['stop', 'handover', 'allocate', 'reserve'])).toEqual(paused);
  expect(evaluate(simulate())).toMatchObject({
    matched: true,
    failures: [],
    decision: 'BLOCKED',
    productionAuthorized: false,
  });
});
const cases: Record<Exclude<Fault, 'clean'>, string> = {
  stale: 'succession',
  payer: 'agreement',
  capacity: 'seats',
  privilege: 'seats',
  duplicate: 'agreement',
  mandate: 'agreement',
  stop: 'support',
  allocation: 'basket',
  residual: 'basket',
  fence: 'isolation',
};
it.each(Object.keys(cases) as (keyof typeof cases)[])(
  'detects %s and attributes the affected control',
  (fault) => {
    expect(evaluate(simulate(fault))).toMatchObject({
      matched: false,
      failures: [cases[fault]],
      productionAuthorized: false,
    });
  },
);
it('does not accept equally incorrect checkpoints or offsetting amounts', () => {
  const data = simulate();
  for (const state of [data.paused, data.restored]) {
    state.agreement.amountMinor++;
    state.support.amountMinor--;
    state.basket.allocations.push('B');
    state.succession.verifiedOwner = false;
    state.seats.reservations[0].canInstall = true;
  }
  expect(evaluate(data).failures).toEqual(['succession', 'seats', 'agreement', 'support', 'basket']);
});
it('requires one eligible operator and keeps ambiguous credits on hold', () => {
  const state = simulate('stale').restored;
  state.succession.privateActivity = 1;
  state.basket = { ...state.basket, allocations: [], creditMinor: 2450, a: 'held', b: 'held' };
  expect(replay(state, ['handover', 'allocate'])).toEqual(state);
});
it('rejects extra fields and unrelated profiles without reflecting input', () => {
  for (const data of [
    null,
    { ...simulate(), operator: 'private@example.test' },
    { ...simulate(), profile: 'personal-base-rollback-v1' },
    { ...simulate(), productionAuthorized: true },
  ]) {
    const result = evaluate(data);
    expect(result.failures).toEqual(['invalid_evidence']);
    expect(JSON.stringify(result)).not.toContain('private@example.test');
  }
  expect(() => simulate('unknown' as Fault)).toThrow();
  expect(Object.keys(faults)).toHaveLength(11);
});
