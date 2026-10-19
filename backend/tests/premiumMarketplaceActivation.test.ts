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

  it('records the Premium Marketplace activation after the earlier Classic activation', () => {
    const dirs = fs.readdirSync(path.resolve('..', 'backend/prisma/migrations')).filter(d => /^\d{14}_/.test(d)).sort();
    expect(dirs.indexOf('20261018130000_activate_premium_marketplace'))
      .toBeGreaterThan(dirs.indexOf('20261018120000_activate_classic_storefront'));
  });
});
