import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => fs.readFileSync(path.resolve('..', file), 'utf8');

describe('Global B2B Marketplace default activation', () => {
  it('seeds Global B2B Marketplace, not Classic, as the active default', () => {
    const seed = read('backend/prisma/seed.ts');
    expect(seed).toMatch(/name: 'WMPC Global B2B Marketplace',\s+template: 'B2B',\s+is_default: true,\s+is_active: true/);
    expect(seed).not.toMatch(/name: 'Classic Storefront'[^\n]*is_(?:default|active): true/);
    expect(seed).not.toMatch(/name: 'WMPC Premium Marketplace',\s+template: 'MARKETPLACE',\s+is_(?:default|active): true/);
    expect(seed).toContain('// Keep the default/active flags stable on re-seed');
  });

  it('switches existing installations atomically without overwriting saved theme configs', () => {
    const migration = read('backend/prisma/migrations/20261018110000_activate_global_b2b_marketplace/migration.sql');
    expect(migration).toContain('BEGIN;');
    expect(migration).toContain('COMMIT;');
    expect(migration).toContain("set_config('app.platform_role', 'SUPER_ADMIN', true)");
    expect(migration).toContain("\"name\" = 'WMPC Global B2B Marketplace' AND \"template\" = 'B2B'");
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

  it('uses the B2B offline fallback and admin-controlled renderer', () => {
    const renderer = read('frontend/src/components/homepage-renderer/HomepageRenderer.tsx');
    expect(renderer).toContain("const FALLBACK_TEMPLATE: HomepageTemplate = 'B2B'");
    expect(renderer).toContain(".get('/storefront/homepage')");
    expect(renderer).toContain("if (template === 'B2B') return <B2BHome />");
  });
});
