import { afterEach, expect, it, vi } from 'vitest';
import {
  compareUsage,
  declaration,
  effectiveStatus,
  enabled,
  review,
} from '../src/services/licenseCompliance.service.js';
const input = {
  action: 'DECLARE',
  usage: { installations: 1, environments: ['STAGING'] },
  confirm: true,
  acceptedDigest: 'a'.repeat(64),
  licenseRevision: 3,
};
afterEach(() => vi.unstubAllEnvs());
it('requires a complete, unambiguous declaration without targets or credentials', () => {
  expect(declaration.safeParse(input).success).toBe(true);
  for (const patch of [
    { confirm: false },
    { usage: { installations: 0, environments: ['LOCALHOST'] } },
    { usage: { installations: 2, environments: ['STAGING', 'STAGING'] } },
    { usage: { installations: 1, environments: [] } },
    { usage: { installations: 1, environments: ['PRODUCTION'], host: 'example.org' } },
    { licenseRevision: 0 },
  ])
    expect(declaration.safeParse({ ...input, ...patch }).success).toBe(false);
});
it('compares only declared scope, not activity or support standing', () => {
  expect(compareUsage({ installations: 1, environments: ['STAGING'] }, 1, ['PRODUCTION'])).toEqual(['ENVIRONMENT']);
  expect(compareUsage({ installations: 2, environments: ['PRODUCTION'] }, 1, ['PRODUCTION'])).toEqual(['LIMIT']);
  expect(compareUsage({ installations: 0, environments: [] }, 1, ['PRODUCTION'])).toEqual([]);
});
it('expires exceptions at the exclusive deadline, never extends expired rights', () => {
  const end = new Date('2028-02-29T12:00:00Z');
  expect(effectiveStatus('EXCEPTION', end, new Date(+end - 1))).toBe('EXCEPTION');
  expect(effectiveStatus('EXCEPTION', end, end)).toBe('EXPIRED');
  expect(effectiveStatus('CLEAR', null, end)).toBe('CLEAR');
  expect(review.safeParse({ action: 'EXCEPTION', days: 0, reason: 'Window' }).success).toBe(false);
  expect(review.safeParse({ action: 'CLEAR', days: 2, reason: 'Window' }).success).toBe(false);
});
it('fails closed for invalid rules and outside development or test', () => {
  vi.stubEnv('LICENSE_USAGE_REVIEW_V1', '2:5,*');
  expect(enabled(2)).toBe(false);
  vi.stubEnv('LICENSE_USAGE_REVIEW_V1', '2:5');
  expect(enabled(2)).toBe(true);
  expect(enabled(20)).toBe(false);
  vi.stubEnv('NODE_ENV', 'production');
  expect(enabled(2)).toBe(false);
});
