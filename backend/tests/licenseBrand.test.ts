import { afterEach, expect, it, vi } from 'vitest';
import { brandGrant, content, contrast } from '../src/services/licenseBrand.service.js';
const label = { locale: 'en', help: 'Help', docs: 'Guides' };
const brand = {
  name: 'Studio',
  color: '#767676',
  docsUrl: 'https://example.org/docs',
  helpUrl: 'https://example.org/help',
  labels: [label],
};
afterEach(() => vi.unstubAllEnvs());
it('checks contrast without rounding and supports Nigerian locales', () => {
  expect(contrast('#767676')).toBeGreaterThan(4.5);
  expect(contrast('#777777')).toBeLessThan(4.5);
  expect(
    content.safeParse({ ...brand, labels: [label, { ...label, locale: 'yo-NG', help: 'Ìrànlọ́wọ́' }] }).success,
  ).toBe(true);
});
it.each([
  { color: '#777777' },
  { color: 'url(foo)' },
  { name: 'Windels' },
  { name: 'Test\u202eabc' },
  { logo: 'data:image/svg+xml;base64,abcd' },
  { template: '<script>' },
  { labels: [label, label] },
  { labels: [{ ...label, docs: '<img>' }] },
  { helpUrl: 'javascript:alert(1)' },
  { docsUrl: 'https://example.org@evil.org/x' },
  { docsUrl: 'https://example.org/?redirect=x' },
  { docsUrl: 'https://example.org/%2e%2e/help' },
])('rejects unsafe or ambiguous content %j', (patch) => {
  expect(content.safeParse({ ...brand, ...patch }).success).toBe(false);
});
it('fails closed on duplicate grants, invalid scopes and production', () => {
  const grant = { tenant: 1, seller: 2, product: 3, host: 'example.org' };
  vi.stubEnv('LICENSE_ENTERPRISE_BRANDS_V1', JSON.stringify([grant, grant]));
  expect(brandGrant(1, 2, 3)).toBeUndefined();
  vi.stubEnv('LICENSE_ENTERPRISE_BRANDS_V1', JSON.stringify([grant]));
  expect(brandGrant(1, 2, 3)).toEqual(grant);
  expect(brandGrant(2, 2, 3)).toBeUndefined();
  vi.stubEnv('NODE_ENV', 'production');
  expect(brandGrant(1, 2, 3)).toBeUndefined();
});
