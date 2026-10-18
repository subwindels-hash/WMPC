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

  it('runs after the Global B2B activation so it takes precedence', () => {
    const dirs = fs.readdirSync(path.resolve('..', 'backend/prisma/migrations')).filter(d => /^\d{14}_/.test(d)).sort();
    const classic = dirs.indexOf('20261018120000_activate_classic_storefront');
    const b2b = dirs.indexOf('20261018110000_activate_global_b2b_marketplace');
    expect(classic).toBeGreaterThan(b2b);
  });
});
