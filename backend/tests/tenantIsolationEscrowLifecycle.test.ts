import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('escrow/order-lifecycle module tenant isolation contracts', () => {
  const schemaFile = path.resolve('prisma/schema.prisma');
  const schemaSql = fs.readFileSync(schemaFile, 'utf8');

  it('EscrowEvent model has tenant_id in schema', () => {
    expect(schemaSql).toContain('model EscrowEvent');
    const match = schemaSql.match(/model EscrowEvent \{([\s\S]*?)\n\}/);
    expect(match).toBeTruthy();
    expect(match![1]).toContain('tenant_id');
  });

  it('escrowEvent.create stamps use withTenantId', () => {
    const content = fs.readFileSync('backend/src/services/escrow.service.ts', 'utf8');
    expect(content).toContain('withTenantId');
    expect(content).toContain('escrowEvent.create({');
  });

  it('batch migrations cover escrow_events', () => {
    const batchFiles = fs.readdirSync('prisma/migrations')
      .filter(f => f.startsWith('20260811011356_tenant_rls_batch_'))
      .map(f => fs.readFileSync(path.resolve('prisma/migrations', f, 'migration.sql'), 'utf8'));
    const allBatchSql = batchFiles.join('\n');
    expect(allBatchSql).toContain('"escrow_events"');
  });
});
