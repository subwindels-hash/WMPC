import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => fs.readFileSync(path.resolve('..', file), 'utf8');

describe('WMPC Premium Marketplace default activation', () => {
  it('seeds WMPC Premium Marketplace, not Classic or B2B, as the active default', () => {
    const seed = read('backend/prisma/seed.ts');
    expect(seed).toMatch(/name: 'WMPC Premium Marketplace',\s+template: 'MARKETPLACE',\s+is_default: true,\s+is_active: true/);
    expect(seed).not.toMatch(/name: 'Classic Storefront'[^\n]*is_(?:default|active): true/);
    expect(seed).not.toMatch(/name: 'WMPC Global B2B Marketplace',\s+template: 'B2B',\s+is_(?:default|active): true/);
    expect(seed).toContain('// Keep the default/active flags stable on re-seed');
  });

  it('switches existing installations atomically without overwriting saved theme configs', () => {
    const migration = read('backend/prisma/migrations/20261018130000_activate_premium_marketplace/migration.sql');
    expect(migration).toContain('BEGIN;');
    expect(migration).toContain('COMMIT;');
    expect(migration).toContain("set_config('app.platform_role', 'SUPER_ADMIN', true)");
    expect(migration).toContain("\"name\" = 'WMPC Premium Marketplace' AND \"template\" = 'MARKETPLACE'");
    expect(migration.indexOf('IF target_id IS NULL')).toBeLessThan(migration.indexOf('UPDATE "homepages"'));
    expect(migration).toContain('"is_active" = false');
    expect(migration).toContain('"is_default" = false');
    expect(migration).toContain('"activated_by" = NULL');
    expect(migration).toContain('"is_active" = true');
    expect(migration).toContain('"is_default" = true');
    expect(migration).toContain('"is_archived" = false');
    expect(migration).toContain('WHERE "id" = target_id');
    expect(migration).not.toMatch(/SET\s+"config"|DELETE FROM|DROP TABLE/);
  });

  it('uses the MARKETPLACE offline fallback and admin-controlled renderer', () => {
    const renderer = read('frontend/src/components/homepage-renderer/HomepageRenderer.tsx');
    expect(renderer).toContain("const FALLBACK_TEMPLATE: HomepageTemplate = 'MARKETPLACE'");
    // The renderer still resolves the admin-selected homepage from the same
    // endpoint; the call now goes through the de-duplicating public cache.
    expect(renderer).toContain("cachedGet('/storefront/homepage'");
    // The MARKETPLACE branch is still the default path; it now also receives
    // the server-resolved category tiles so the storefront chrome is present in
    // the first paint instead of only after hydration.
    expect(renderer).toMatch(/if \(template === 'MARKETPLACE'\) return <MarketplaceHome( initialCategories=\{initialCategories\})? \/>/);
  });

  it('uses the global (non-B2B) chrome when the homepage API is unavailable', () => {
    const chrome = read('frontend/src/components/layout/SiteChrome.tsx');
    expect(chrome).toContain('const [active, setActive] = useState(false)');
    expect(chrome).toContain("res.data?.data?.template || 'MARKETPLACE') === 'B2B'");
  });
});
