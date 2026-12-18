import { describe, expect, it } from 'vitest';
import { safeInternalPath, safeStorePath } from '@/lib/safeInternalPath';

describe('safe internal navigation paths', () => {
  it('preserves valid site-relative routes and query strings', () => {
    expect(safeInternalPath('/products/42?from=search#reviews')).toBe('/products/42?from=search#reviews');
  });

  it.each([
    'https://evil.example/path',
    '//evil.example/path',
    'javascript:alert(1)',
    '/api/v1/search',
    '/products\\\\evil.example',
    '/products/%2f%2fevil.example',
    '/products/%252e%252e/admin',
    '/products/%0aalert',
    '/products/42\nnext',
  ])('rejects unsafe destination %s', (value) => {
    expect(safeInternalPath(value)).toBeNull();
  });

  it('uses a safe vendor store URL, or falls back to a validated vendor ID', () => {
    expect(safeStorePath('/stores/12', 12)).toBe('/stores/12');
    expect(safeStorePath('/s/wmpc-kano', null)).toBe('/s/wmpc-kano');
    expect(safeStorePath('/admin', 12)).toBe('/stores/12');
    expect(safeStorePath('https://evil.example', 12)).toBe('/stores/12');
    expect(safeStorePath('https://evil.example', -1)).toBeNull();
    expect(safeStorePath('/api/v1/vendors/12', null)).toBeNull();
  });
});
