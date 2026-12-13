import { expect, it } from 'vitest';
import { rehearse, schedule } from '../scripts/license-workload.js';

it('reproduces the entire offline schedule without reusing activation slots', () => {
  expect(rehearse()).toEqual({
    planned: { check: 960000, activate: 96000, report: 1860 },
    scheduleSha256: 'efa668627d6fc64abae9d0bfbd9ffda827775a9c1b07ddb4edcb2b9f9e6bf916',
  });
}, 15000);

it('preserves check skew, replica balance and reports across the burst boundary', () => {
  for (const second of [0, 1799, 1800, 1859]) {
    const { phase, operations } = schedule(second);
    const checks = second < 1800 ? 500 : 1000;
    expect(phase).toBe(second < 1800 ? 'steady' : 'burst');
    expect(operations.filter((op) => op.type === 'report')).toHaveLength(1);
    expect(operations.filter((op) => op.type === 'check' && op.seller < 10)).toHaveLength(checks * 0.4);
    for (const replica of [0, 1]) {
      expect(operations.filter((op) => op.type === 'check' && op.replica === replica)).toHaveLength(checks / 2);
      expect(operations.filter((op) => op.type === 'activate' && op.replica === replica)).toHaveLength(checks / 20);
    }
    expect(operations.every((op, i) => op.offsetUs < 1e6 && (!i || op.offsetUs >= operations[i - 1].offsetUs))).toBe(
      true,
    );
  }
});

it('rejects invalid seconds rather than extending the plan', () => {
  for (const second of [-1, 0.5, 1860, NaN, Infinity]) expect(() => schedule(second)).toThrow(RangeError);
});
