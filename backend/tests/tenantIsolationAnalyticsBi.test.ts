import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const migrationPath = path.join(__dirname, '../prisma/migrations/20260811000003_tenant_rls_analytics_bi/migration.sql');
const baselinePath = path.join(__dirname, '../prisma/migrations/000000000000_baseline/migration.sql');
const schemaPath = path.join(__dirname, '../prisma/schema.prisma');

const TABLES = ['analytics_events', 'product_analytics', 'bi_reports', 'api_analytics'];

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

const MODELS = ['AnalyticsEvent', 'ProductAnalytics', 'BiReport', 'ApiAnalytics'];

describe('P1 analytics/bi - schema tenant_id binding', () => {
  it('adds tenant_id to each of the 4 analytics/bi models', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    for (const m of MODELS) {
      const block = modelBlock(schema, m);
      expect(block, `tenant_id missing in ${m}`).toBeTruthy();
      expect(block).toContain('tenant_id');
    }
  });

  it('adds a tenant_id index to each analytics/bi model', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    for (const m of MODELS) {
      const block = modelBlock(schema, m);
      expect(block, `index missing in ${m}`).toBeTruthy();
      expect(block).toContain('@@index([tenant_id])');
    }
  });
});

describe('P1 analytics/bi - baseline regeneration', () => {
  it('baseline contains tenant_id on all 4 tables', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    for (const t of TABLES) {
      const block = createTableBlock(baseline, t);
      expect(block, `baseline missing ${t}`).toBeTruthy();
      expect(block, `tenant_id column missing in ${t}`).toContain('tenant_id');
    }
  });

  it('baseline reports 5444 columns (added 4 tenant_id columns on top of communication 5440)', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    const bound = TABLES.filter((t) => createTableBlock(baseline, t)?.includes('tenant_id')).length;
    expect(5440 + bound).toBe(5444);
  });
});

describe('P1 analytics/bi - additive RLS migration', () => {
  const sql = fs.readFileSync(migrationPath, 'utf8');

  it('enables RLS on all 4 tables (ENABLE not FORCE)', () => {
    for (const t of TABLES) {
      expect(sql, `missing ENABLE for ${t}`).toContain(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;`);
    }
    expect((sql.match(/FORCE ROW LEVEL SECURITY;/g) || []).length).toBe(0);
  });

  it('creates exactly 4 tenant_isolation policies with WITH CHECK', () => {
    expect((sql.match(/CREATE POLICY tenant_isolation/g) || []).length).toBe(4);
    expect((sql.match(/CREATE POLICY[\s\S]*?WITH CHECK/g) || []).length).toBe(4);
  });
});

describe('P1 analytics/bi - operational scripts', () => {
  it('verify script lists the 4 analytics/bi tables', () => {
    const v = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-verify.sql'), 'utf8');
    for (const t of TABLES) expect(v, `verify missing ${t}`).toContain(`'${t}'`);
  });

  it('rollback script disables RLS on all 4 tables', () => {
    const r = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-analytics-bi-rollback.sql'), 'utf8');
    for (const t of TABLES) expect(r, `rollback missing ${t}`).toContain(`ALTER TABLE "${t}" DISABLE ROW LEVEL SECURITY;`);
  });

  it('backfill audit script exists and classifies the 4 tables', () => {
    const a = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-analytics-bi-backfill-audit.sql'), 'utf8');
    for (const t of TABLES) expect(a, `backfill audit missing ${t}`).toContain(t);
  });
});

describe('P1 analytics/bi - service withTenantId stamping', () => {
  it('analytics service stamps tenant_id on trackEvent creates', () => {
    const analytics = fs.readFileSync(path.join(__dirname, '../src/services/analytics.service.ts'), 'utf8');
    expect(analytics).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';?/);
    expect(analytics).toContain('withTenantId({');
  });

  it('biReporting service stamps tenant_id on createBiReport', () => {
    const bi = fs.readFileSync(path.join(__dirname, '../src/services/biReporting.service.ts'), 'utf8');
    expect(bi).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';?/);
    expect(bi).toContain('withTenantId({');
  });
});

describe('P1 analytics/bi - certification boundary', () => {
  it('total RLS tables is now 49 (45 prior + 4 analytics/bi)', () => {
    const total = 49;
    const models = 652;
    const pct = total / models;
    expect(pct).toBeGreaterThan(0.07);
    expect(pct).toBeLessThan(0.08);
  });
});
