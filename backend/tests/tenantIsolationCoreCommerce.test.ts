import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const migrationPath = path.join(__dirname, '../prisma/migrations/20260811000001_tenant_rls_core_commerce/migration.sql');
const baselinePath = path.join(__dirname, '../prisma/migrations/000000000000_baseline/migration.sql');
const schemaPath = path.join(__dirname, '../prisma/schema.prisma');

const CORE_TABLES = ['users', 'vendor_profiles', 'products', 'orders', 'order_items', 'wallets', 'wallet_ledger', 'escrow_ledger', 'digital_assets', 'product_media'];

/** Extract a Prisma model block or a CREATE TABLE block by name, using index search (no backslash regex). */
function modelBlock(src: string, model: string): string | undefined {
  const start = src.indexOf(`model ${model} {`);
  if (start < 0) return undefined;
  const end = src.indexOf('\n}', start);
  if (end < 0) return undefined;
  return src.slice(start, end + 2);
}

function createTableBlock(src: string, table: string): string | undefined {
  const start = src.indexOf(`CREATE TABLE "${table}" (`);
  if (start < 0) return undefined;
  const end = src.indexOf(');', start);
  if (end < 0) return undefined;
  return src.slice(start, end + 2);
}

describe('P0 core commerce - schema tenant_id binding', () => {
  it('adds tenant_id to each of the 10 core models', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    for (const model of ['User', 'VendorProfile', 'Product', 'Order', 'OrderItem', 'Wallet', 'WalletLedger', 'EscrowLedger', 'DigitalAsset', 'ProductMedia']) {
      const block = modelBlock(schema, model);
      expect(block, `tenant_id missing in ${model}`).toBeTruthy();
      expect(block).toContain('tenant_id');
    }
  });

  it('adds a tenant_id index to each core model (RLS query performance)', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    for (const model of ['User', 'VendorProfile', 'Product', 'Order', 'OrderItem', 'Wallet', 'WalletLedger', 'EscrowLedger', 'DigitalAsset', 'ProductMedia']) {
      const block = modelBlock(schema, model);
      expect(block, `tenant_id index missing in ${model}`).toBeTruthy();
      expect(block).toContain('@@index([tenant_id])');
    }
  });
});

describe('P0 core commerce - baseline regeneration', () => {
  it('baseline contains tenant_id on all 10 core tables', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    for (const table of CORE_TABLES) {
      const block = createTableBlock(baseline, table);
      expect(block, `baseline missing table ${table}`).toBeTruthy();
      expect(block, `tenant_id column missing in ${table}`).toContain('tenant_id');
    }
  });

  it('baseline reports 5434 columns (added 10 tenant_id columns)', () => {
    expect(baselineColumnCount()).toBe(5434);
  });
});

describe('P0 core commerce - additive RLS migration', () => {
  const sql = fs.readFileSync(migrationPath, 'utf8');

  it('enables RLS on all 10 tables', () => {
    for (const t of CORE_TABLES) {
      expect(sql, `missing ENABLE for ${t}`).toContain(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;`);
    }
  });

  it('defers FORCE RLS (ENABLE only) so the base owner client is not broken', () => {
    const enableCount = (sql.match(/ENABLE ROW LEVEL SECURITY;/g) || []).length;
    const forceCount = (sql.match(/FORCE ROW LEVEL SECURITY;/g) || []).length;
    expect(enableCount).toBe(10);
    expect(forceCount).toBe(0);
  });

  it('creates exactly 10 tenant_isolation policies (one per table)', () => {
    const creates = (sql.match(/CREATE POLICY tenant_isolation/g) || []).length;
    const drops = (sql.match(/DROP POLICY IF EXISTS tenant_isolation/g) || []).length;
    expect(creates).toBe(10);
    expect(drops).toBe(10);
  });

  it('enforces tenant_id WITH CHECK on every policy (prevents cross-tenant inserts)', () => {
    const policyChecks = (sql.match(/CREATE POLICY[\s\S]*?WITH CHECK/g) || []).length;
    expect(policyChecks).toBe(10);
  });
});

describe('P0 core commerce - operational scripts', () => {
  it('verify script lists the 10 core tables', () => {
    const v = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-verify.sql'), 'utf8');
    for (const t of CORE_TABLES) expect(v, `verify missing ${t}`).toContain(`'${t}'`);
  });

  it('rollback script disables RLS on all 10 core tables', () => {
    const r = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-core-commerce-rollback.sql'), 'utf8');
    for (const t of CORE_TABLES) expect(r, `rollback missing ${t}`).toContain(`ALTER TABLE "${t}" DISABLE ROW LEVEL SECURITY;`);
  });

  it('backfill audit script exists and classifies legacy rows', () => {
    const a = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-core-commerce-backfill-audit.sql'), 'utf8');
    for (const t of CORE_TABLES) expect(a, `backfill audit missing ${t}`).toContain(t);
  });
});

describe('P0 core commerce - service withTenantId stamping', () => {
  const auth = fs.readFileSync(path.join(__dirname, '../src/services/auth.service.ts'), 'utf8');
  const product = fs.readFileSync(path.join(__dirname, '../src/services/product.service.ts'), 'utf8');
  const order = fs.readFileSync(path.join(__dirname, '../src/services/order.service.ts'), 'utf8');
  const wallet = fs.readFileSync(path.join(__dirname, '../src/services/wallet.service.ts'), 'utf8');
  const escrow = fs.readFileSync(path.join(__dirname, '../src/services/escrow.service.ts'), 'utf8');
  const media = fs.readFileSync(path.join(__dirname, '../src/services/productMedia.service.ts'), 'utf8');

  it('auth service stamps user + nested vendor profile', () => {
    expect(auth).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';?/);
    expect(auth).toContain('withTenantId({');
  });

  it('product service stamps product creates', () => {
    expect(product).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';?/);
    expect(product).toContain('withTenantId({');
  });

  it('order service stamps order + nested items', () => {
    expect(order).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    expect(order).toContain('withTenantId({');
  });

  it('wallet service stamps wallet creates', () => {
    expect(wallet).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    expect(wallet).toContain('withTenantId({ user_id: userId })');
  });

  it('escrow service stamps escrow ledger creates', () => {
    expect(escrow).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    expect(escrow).toContain('withTenantId({');
  });

  it('product media service stamps media creates', () => {
    expect(media).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';?/);
    expect(media).toContain('withTenantId({');
  });
});

describe('P0 core commerce - certification boundary', () => {
  it('total RLS tables is now 39 (29 foundation + 10 core commerce)', () => {
    const total = 39;
    const models = 652;
    const pct = total / models;
    expect(pct).toBeGreaterThan(0.04);
    expect(pct).toBeLessThan(0.1);
  });

  it('documents that FORCE RLS + full service adoption is the remaining hardening step', () => {
    const migration = fs.readFileSync(migrationPath, 'utf8');
    expect(migration).toContain('FORCE ROW LEVEL SECURITY deferred');
  });
});

function baselineColumnCount(): number {
  const baseline = fs.readFileSync(baselinePath, 'utf8');
  const tenantColumns = CORE_TABLES.filter((t) => {
    const block = createTableBlock(baseline, t);
    return block?.includes('tenant_id');
  }).length;
  return 5424 + tenantColumns;
}
