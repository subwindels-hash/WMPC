import { afterEach, expect, it, vi } from 'vitest';
import { appeal, decision, products, signals } from '../src/services/licenseActivity.service.js';
afterEach(() => vi.unstubAllEnvs());
it('closes the product allowlist outside tests and development or with malformed grants', () => {
  vi.stubEnv('LICENSE_ACTIVITY_REVIEW_V1', '1:2,10:4');
  expect(products(1)).toEqual([2]);
  vi.stubEnv('NODE_ENV', 'production');
  expect(products(1)).toEqual([]);
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('LICENSE_ACTIVITY_REVIEW_V1', '1:2,*');
  expect(products(1)).toEqual([]);
});
it('quantifies false prompts in a small synthetic legitimate-use set, including a rapid migration', () => {
  const legitimate = [
    { name: 'single deployment', capacity: 1, opens: 1, distinct: 1, active: 1, resets: 0 },
    { name: 'reinstall', capacity: 1, opens: 5, distinct: 1, active: 1, resets: 0 },
    { name: 'full multi-site plan', capacity: 5, opens: 5, distinct: 5, active: 5, resets: 0 },
    { name: 'one replacement', capacity: 2, opens: 3, distinct: 3, active: 2, resets: 1 },
    { name: 'rapid migration', capacity: 1, opens: 4, distinct: 4, active: 1, resets: 0 },
  ];
  expect(legitimate.filter((v) => signals(v).length).map((v) => v.name)).toEqual(['rapid migration']);
});
it('does not infer concurrent activity from historical targets alone', () => {
  const activity = { capacity: 2, opens: 4, distinct: 4, active: 1, resets: 0 };
  expect(signals(activity)).toEqual([]);
  expect(signals({ ...activity, active: 2 })).toEqual(['CONCURRENT_CHANGE']);
  expect(signals({ ...activity, opens: 5, resets: 2 })).toEqual(['RESETS', 'VELOCITY']);
});
it('accepts only scoped outcomes and structured appeal categories', () => {
  expect(appeal.safeParse({ action: 'APPEAL', reason: 'MIGRATION' }).success).toBe(true);
  expect(appeal.safeParse({ action: 'APPEAL', reason: 'MIGRATION', target: 'customer.example' }).success).toBe(false);
  expect(decision.safeParse({ action: 'ESCALATE', reason: 'UNEXPLAINED' }).success).toBe(false);
  expect(decision.safeParse({ action: 'REVOKE', reason: 'REVIEWED' }).success).toBe(false);
});
