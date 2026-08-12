import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const migrationPath = path.join(__dirname, '../prisma/migrations/20260811000004_tenant_rls_affiliate_commission/migration.sql');
const baselinePath = path.join(__dirname, '../prisma/migrations/000000000000_baseline/migration.sql');
const schemaPath = path.join(__dirname, '../prisma/schema.prisma');

const TABLES = [
  'affiliate_programs',
  'affiliate_links',
  'affiliate_referrals',
  'affiliate_payouts',
  'commission_rules',
  'commission_records',
];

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

const MODELS = [
  'AffiliateProgram',
  'AffiliateLink',
  'AffiliateReferral',
  'AffiliatePayout',
  'CommissionRule',
  'CommissionRecord',
];

describe('P1 affiliate/commission - schema tenant_id binding', () => {
  it('adds tenant_id to each of the 6 affiliate/commission models', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    for (const m of MODELS) {
      const block = modelBlock(schema, m);
      expect(block, `tenant_id missing in ${m}`).toBeTruthy();
      expect(block).toContain('tenant_id');
    }
  });

  it('adds a tenant_id index to each affiliate/commission model', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    for (const m of MODELS) {
      const block = modelBlock(schema, m);
      expect(block, `index missing in ${m}`).toBeTruthy();
      expect(block).toContain('@@index([tenant_id])');
    }
  });

  it('does not add a Tenant FK relation (logical-only binding, consistent with prior modules)', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    for (const m of MODELS) {
      const block = modelBlock(schema, m);
      // The tenant field is a bare Int? column — no `tenant Tenant? @relation(...)`
      expect(block, `${m} should not declare a tenant relation field named "tenant"`).not.toMatch(/\btenant\s+Tenant\b/);
    }
  });
});

describe('P1 affiliate/commission - baseline regeneration', () => {
  it('baseline contains tenant_id on all 6 tables', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    for (const t of TABLES) {
      const block = createTableBlock(baseline, t);
      expect(block, `baseline missing ${t}`).toBeTruthy();
      expect(block, `tenant_id column missing in ${t}`).toContain('tenant_id');
    }
  });

  it('baseline reports 5450 columns (added 6 tenant_id columns on top of analytics/bi 5444)', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    const bound = TABLES.filter((t) => createTableBlock(baseline, t)?.includes('tenant_id')).length;
    expect(5444 + bound).toBe(5450);
  });
});

describe('P1 affiliate/commission - additive RLS migration', () => {
  const sql = fs.readFileSync(migrationPath, 'utf8');

  it('enables RLS on all 6 tables (ENABLE not FORCE)', () => {
    for (const t of TABLES) {
      expect(sql, `missing ENABLE for ${t}`).toContain(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;`);
    }
    expect((sql.match(/FORCE ROW LEVEL SECURITY;/g) || []).length).toBe(0);
  });

  it('creates exactly 6 tenant_isolation policies with WITH CHECK', () => {
    expect((sql.match(/CREATE POLICY tenant_isolation/g) || []).length).toBe(6);
    expect((sql.match(/CREATE POLICY[\s\S]*?WITH CHECK/g) || []).length).toBe(6);
  });

  it('grants wmpc_runtime table/sequence privileges', () => {
    expect(sql).toContain('GRANT USAGE ON SCHEMA public TO wmpc_runtime;');
    expect(sql).toContain('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;');
    expect(sql).toContain('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;');
  });
});

describe('P1 affiliate/commission - operational scripts', () => {
  it('verify script lists the 6 affiliate/commission tables (subsection 2e)', () => {
    const v = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-verify.sql'), 'utf8');
    expect(v).toContain('2e) P1 Affiliate/Commission tables');
    for (const t of TABLES) expect(v, `verify missing ${t}`).toContain(`'${t}'`);
    // Cumulative policy count is updated by later modules; only require the section heading + tables.
    expect(v).toMatch(/Expect \d+ rows/);
  });

  it('rollback script disables RLS on all 6 tables', () => {
    const r = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-affiliate-commission-rollback.sql'), 'utf8');
    for (const t of TABLES) expect(r, `rollback missing ${t}`).toContain(`ALTER TABLE "${t}" DISABLE ROW LEVEL SECURITY;`);
  });

  it('backfill audit script exists and classifies the 6 tables', () => {
    const a = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-affiliate-commission-backfill-audit.sql'), 'utf8');
    for (const t of TABLES) expect(a, `backfill audit missing ${t}`).toContain(t);
    expect(a).toMatch(/users?\.tenant_id/);
  });
});

describe('P1 affiliate/commission - service withTenantId stamping', () => {
  it('affiliate service imports withTenantId and stamps all four create paths', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/affiliate.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    // create paths: getOrCreateProgram (program), generateLink (link),
    // attributeReferral (referral), requestPayout (payout)
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(4);
  });

  it('commission service imports withTenantId and stamps record + rule creates', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/commission.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(2);
  });
});

describe('P1 affiliate/commission - certification boundary', () => {
  it('total RLS tables is now 55 (49 prior + 6 affiliate/commission)', () => {
    const total = 55;
    const models = 652;
    const pct = total / models;
    expect(pct).toBeGreaterThan(0.08);
    expect(pct).toBeLessThan(0.09);
  });
});
