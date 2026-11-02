import { readPrismaSchema } from './helpers/prismaSchema.js';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Repaired 2026-08-12: __dirname-relative paths (originals read
// 'backend/src/services/...' from a backend cwd and could never pass).

const backendRoot = path.resolve(__dirname, '..');

describe('escrow/order-lifecycle module tenant isolation contracts', () => {
  const schemaSql = readPrismaSchema();

  it('EscrowEvent model has tenant_id in schema', () => {
    expect(schemaSql).toContain('model EscrowEvent');
    const match = schemaSql.match(/model EscrowEvent \{([\s\S]*?)\n\}/);
    expect(match).toBeTruthy();
    expect(match![1]).toContain('tenant_id');
  });

  it('escrowEvent.create stamps use withTenantId', () => {
    const content = fs.readFileSync(path.join(backendRoot, 'src/services/escrow.service.ts'), 'utf8');
    expect(content).toContain('withTenantId');
    expect(content).toContain('escrowEvent.create({');
    // every escrowEvent.create payload is wrapped
    const creates = content.match(/escrowEvent\.create\(\{/g) ?? [];
    const wrapped = content.match(/escrowEvent\.create\(\{\s*\n?\s*data:\s*withTenantId\(/g) ?? [];
    expect(wrapped.length).toBe(creates.length);
    expect(creates.length).toBeGreaterThan(0);
  });

  it('tenant RLS migrations cover escrow_events', () => {
    const root = path.join(backendRoot, 'prisma/migrations');
    const allSql = fs.readdirSync(root, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => path.join(root, e.name, 'migration.sql'))
      .filter((f) => fs.existsSync(f))
      .map((f) => fs.readFileSync(f, 'utf8'))
      .join('\n');
    expect(allSql).toContain('CREATE POLICY tenant_isolation ON "escrow_events"');
  });
});
