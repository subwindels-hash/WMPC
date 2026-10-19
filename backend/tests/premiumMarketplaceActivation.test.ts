import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => fs.readFileSync(path.resolve('..', file), 'utf8');

describe('WMPC Premium Marketplace theme activation', () => {
  it('activates the Premium Marketplace homepage via an atomic migration', () => {
    const migration = read('backend/prisma/migrations/20261018130000_activate_premium_marketplace/migration.sql');
    expect(migration).toContain('BEGIN;');
    expect(migration).toContain('COMMIT;');
    expect(migration).toContain("set_config('app.platform_role', 'SUPER_ADMIN', true)");
    expect(migration).toContain("\"name\" = 'WMPC Premium Marketplace' AND \"template\" = 'MARKETPLACE'");
    expect(migration.indexOf('IF target_id IS NULL')).toBeLessThan(migration.indexOf('UPDATE "homepages"'));
    expect(migration).toContain('"is_active" = true');
    expect(migration).toContain('"is_default" = true');
    expect(migration).toContain('WHERE "id" = target_id');
    expect(migration).not.toMatch(/SET\s+"config"|DELETE FROM|DROP TABLE/);
  });

  it('runs after the B2B and Classic Storefront activations so it takes precedence as the final default', () => {
    const dirs = fs.readdirSync(path.resolve('..', 'backend/prisma/migrations')).filter(d => /^\d{14}_/.test(d)).sort();
    expect(dirs.indexOf('20261018130000_activate_premium_marketplace'))
      .toBeGreaterThan(dirs.indexOf('20261018110000_activate_global_b2b_marketplace'));
    expect(dirs.indexOf('20261018130000_activate_premium_marketplace'))
      .toBeGreaterThan(dirs.indexOf('20261018120000_activate_classic_storefront'));
  });

  it('seeds WMPC Premium Marketplace as the active default and uses MARKETPLACE as the frontend fallback', () => {
    const seed = read('backend/prisma/seed.ts');
    expect(seed).toMatch(/name: 'WMPC Premium Marketplace',\s+template: 'MARKETPLACE',\s+is_default: true,\s+is_active: true/);
    expect(seed).not.toMatch(/name: 'Classic Storefront'[^\n]*is_(?:default|active): true/);
    expect(seed).not.toMatch(/name: 'WMPC Global B2B Marketplace',\s+template: 'B2B',\s+is_(?:default|active): true/);

    const renderer = read('frontend/src/components/homepage-renderer/HomepageRenderer.tsx');
    expect(renderer).toContain("const FALLBACK_TEMPLATE: HomepageTemplate = 'MARKETPLACE'");

    const chrome = read('frontend/src/components/layout/SiteChrome.tsx');
    expect(chrome).toContain('const [active, setActive] = useState(false)');
    expect(chrome).toContain("res.data?.data?.template || 'MARKETPLACE') === 'B2B'");
  });
});
