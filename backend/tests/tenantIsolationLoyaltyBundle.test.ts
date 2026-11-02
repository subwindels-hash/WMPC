import { readPrismaSchema } from './helpers/prismaSchema.js';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Repaired 2026-08-12: __dirname-relative paths (originals read
// 'backend/src/services/...' from a backend cwd and could never pass).

const backendRoot = path.resolve(__dirname, '..');

describe('loyalty/referrals/credits module tenant isolation contracts', () => {
  const schemaSql = readPrismaSchema();
  const serviceContent = fs.readFileSync(path.join(backendRoot, 'src/services/loyalty.service.ts'), 'utf8');
  const bundleContent = fs.readFileSync(path.join(backendRoot, 'src/services/bundle.service.ts'), 'utf8');

  it('loyalty account/transaction and bundle/item have tenant_id', () => {
    expect(schemaSql).toContain('model LoyaltyAccount');
    expect(schemaSql).toContain('model LoyaltyTransaction');
    expect(schemaSql).toContain('model ProductBundle');
    expect(schemaSql).toContain('model BundleItem');
    for (const model of ['LoyaltyAccount', 'LoyaltyTransaction', 'ProductBundle', 'BundleItem']) {
      const match = schemaSql.match(new RegExp(`model ${model} \\{([\\s\\S]*?)\\n\\}`));
      expect(match?.[1], `${model} missing tenant_id`).toContain('tenant_id');
    }
  });

  it('batch migrations cover loyalty and bundle tables', () => {
    const root = path.join(backendRoot, 'prisma/migrations');
    const allSql = fs.readdirSync(root)
      .filter((f) => /tenant_rls_batch_\d+$|tenant_rls_batch_remaining$/.test(f))
      .map((f) => fs.readFileSync(path.join(root, f, 'migration.sql'), 'utf8'))
      .join('\n');
    expect(allSql).toContain('"loyalty_accounts"');
    expect(allSql).toContain('"loyalty_transactions"');
    expect(allSql).toContain('"product_bundles"');
    expect(allSql).toContain('"bundle_items"');
  });

  it('loyalty.service stamps withTenantId', () => {
    expect(serviceContent).toContain('withTenantId');
  });

  it('bundle.service stamps withTenantId', () => {
    expect(bundleContent).toContain('withTenantId');
  });
});
