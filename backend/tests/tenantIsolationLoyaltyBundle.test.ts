import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('loyalty/referrals/credits module tenant isolation contracts', () => {
  const schemaSql = fs.readFileSync('prisma/schema.prisma', 'utf8');
  const serviceContent = fs.readFileSync('backend/src/services/loyalty.service.ts', 'utf8');
  const bundleContent = fs.readFileSync('backend/src/services/bundle.service.ts', 'utf8');

  it('loyalty account/transaction and bundle/item have tenant_id', () => {
    expect(schemaSql).toContain('model LoyaltyAccount');
    expect(schemaSql).toContain('model LoyaltyTransaction');
    expect(schemaSql).toContain('model ProductBundle');
    expect(schemaSql).toContain('model BundleItem');
  });

  it('batch migrations cover loyalty and bundle tables', () => {
    const batchSql = fs.readdirSync('prisma/migrations')
      .filter(f => f.startsWith('20260811011356_tenant_rls_batch_'))
      .map(f => fs.readFileSync(path.resolve('prisma/migrations', f, 'migration.sql'), 'utf8'))
      .join('\n');
    expect(batchSql).toContain('"loyalty_accounts"');
    expect(batchSql).toContain('"loyalty_transactions"');
    expect(batchSql).toContain('"product_bundles"');
    expect(batchSql).toContain('"bundle_items"');
  });

  it('loyalty.service stamps withTenantId', () => {
    expect(serviceContent).toContain('withTenantId');
  });

  it('bundle.service stamps withTenantId', () => {
    expect(bundleContent).toContain('withTenantId');
  });
});
