import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => fs.readFileSync(path.resolve('..', file), 'utf8');

describe('Classic Storefront theme activation', () => {
  it('activates the Classic Storefront homepage via an atomic migration', () => {
    const migration = read('backend/prisma/migrations/20261018120000_activate_classic_storefront/migration.sql');
    expect(migration).toContain('BEGIN;');
    expect(migration).toContain('COMMIT;');
    expect(migration).toContain("set_config('app.platform_role', 'SUPER_ADMIN', true)");
    expect(migration).toContain("'Classic Storefront'");
    expect(migration).toContain('ON CONFLICT ("name") DO NOTHING');
    expect(migration).toContain("\"name\" = 'Classic Storefront' AND \"template\" = 'CLASSIC'");
    expect(migration.indexOf('IF target_id IS NULL')).toBeLessThan(migration.indexOf('UPDATE "homepages"'));
    expect(migration).toContain('"is_active" = true');
    expect(migration).toContain('"is_default" = true');
    expect(migration).toContain('WHERE "id" = target_id');
    expect(migration).not.toMatch(/SET\s+"config"|DELETE FROM|DROP TABLE/);
  });

  it('re-activates Classic Storefront after every earlier theme activation so it is the current default', () => {
    const migration = read('backend/prisma/migrations/20261019090000_activate_classic_storefront_default/migration.sql');
    expect(migration).toContain('BEGIN;');
    expect(migration).toContain('COMMIT;');
    expect(migration).toContain("set_config('app.platform_role', 'SUPER_ADMIN', true)");
    expect(migration).toContain('ON CONFLICT ("name") DO NOTHING');
    expect(migration).toContain("\"name\" = 'Classic Storefront' AND \"template\" = 'CLASSIC'");
    expect(migration.indexOf('IF target_id IS NULL')).toBeLessThan(migration.indexOf('UPDATE "homepages"'));
    expect(migration).toContain('"is_active" = true');
    expect(migration).toContain('"is_default" = true');
    expect(migration).toContain('"is_archived" = false');
    expect(migration).toContain('WHERE "id" = target_id');
    expect(migration).not.toMatch(/SET\s+"config"|DELETE FROM|DROP TABLE/);

    const dirs = fs.readdirSync(path.resolve('..', 'backend/prisma/migrations')).filter(d => /^\d{14}_/.test(d)).sort();
    const index = dirs.indexOf('20261019090000_activate_classic_storefront_default');
    expect(index).toBeGreaterThan(-1);
    for (const earlier of [
      '20261018110000_activate_global_b2b_marketplace',
      '20261018120000_activate_classic_storefront',
      '20261018130000_activate_premium_marketplace',
      '20261018150000_product_variant_options',
    ]) {
      expect(index).toBeGreaterThan(dirs.indexOf(earlier));
    }
  });
});
