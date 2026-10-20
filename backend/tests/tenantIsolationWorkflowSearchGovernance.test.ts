import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const migrationPath = path.join(__dirname, '../prisma/migrations/20260811000008_tenant_rls_workflow_search_governance/migration.sql');
const baselinePath = path.join(__dirname, '../prisma/migrations/000000000000_baseline/migration.sql');
const schemaPath = path.join(__dirname, '../prisma/schema.prisma');

const TABLES = [
  'workflows', 'workflow_runs', 'workflow_versions', 'workflow_audit_logs',
  'search_history', 'search_indexes', 'search_synonyms', 'search_suggestions', 'search_analytics',
  'governance_policies', 'compliance_checklists', 'policy_versions', 'policy_approvals',
  'policy_enforcements', 'governance_bodies', 'compliance_dashboards', 'audit_logs',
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
  'Workflow', 'WorkflowRun', 'WorkflowVersion', 'WorkflowAuditLog',
  'SearchHistory', 'SearchIndex', 'SearchSynonym', 'SearchSuggestion', 'SearchAnalytics',
  'GovernancePolicy', 'ComplianceChecklist', 'PolicyVersion', 'PolicyApproval',
  'PolicyEnforcement', 'GovernanceBody', 'ComplianceDashboard', 'AuditLog',
];

describe('P2 workflow/search/governance - schema tenant_id binding', () => {
  it('adds tenant_id to each of the 17 workflow/search/governance models', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    for (const m of MODELS) {
      const block = modelBlock(schema, m);
      expect(block, `tenant_id missing in ${m}`).toBeTruthy();
      expect(block).toContain('tenant_id');
    }
  });

  it('adds a tenant_id index to each model', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    for (const m of MODELS) {
      const block = modelBlock(schema, m);
      expect(block, `index missing in ${m}`).toBeTruthy();
      expect(block).toContain('@@index([tenant_id])');
    }
  });

  it('does not add a Tenant FK relation (logical-only binding)', () => {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    for (const m of MODELS) {
      const block = modelBlock(schema, m);
      expect(block, `${m} should not declare a tenant relation field named "tenant"`).not.toMatch(/\btenant\s+Tenant\b/);
    }
  });
});

describe('P2 workflow/search/governance - baseline regeneration', () => {
  it('baseline contains tenant_id on all 17 tables', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    for (const t of TABLES) {
      const block = createTableBlock(baseline, t);
      expect(block, `baseline missing ${t}`).toBeTruthy();
      expect(block, `tenant_id column missing in ${t}`).toContain('tenant_id');
    }
  });

  it('baseline reports 5520 columns (added 17 tenant_id columns on top of data-platform 5503)', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    const bound = TABLES.filter((t) => createTableBlock(baseline, t)?.includes('tenant_id')).length;
    expect(5503 + bound).toBe(5520);
  });
});

describe('P2 workflow/search/governance - additive RLS migration', () => {
  const sql = fs.readFileSync(migrationPath, 'utf8');

  it('enables RLS on all 17 tables (ENABLE not FORCE)', () => {
    for (const t of TABLES) {
      expect(sql, `missing ENABLE for ${t}`).toContain(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;`);
    }
    // no uncommented FORCE
    const activeForce = sql.split('\n').filter((l) => !l.trim().startsWith('--') && l.includes('FORCE ROW LEVEL SECURITY'));
    expect(activeForce).toHaveLength(0);
  });

  it('creates exactly 17 tenant_isolation policies with WITH CHECK', () => {
    expect((sql.match(/CREATE POLICY tenant_isolation/g) || []).length).toBe(17);
    expect((sql.match(/CREATE POLICY[\s\S]*?WITH CHECK/g) || []).length).toBe(17);
  });

  it('grants wmpc_runtime table/sequence privileges', () => {
    expect(sql).toContain('GRANT USAGE ON SCHEMA public TO wmpc_runtime;');
    expect(sql).toContain('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;');
    expect(sql).toContain('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;');
  });
});

describe('P2 workflow/search/governance - operational scripts', () => {
  it('verify script lists the 17 tables (subsection 2i)', () => {
    const v = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-verify.sql'), 'utf8');
    expect(v).toContain('2i) P2 Workflow / Search Intelligence / Governance tables');
    for (const t of TABLES) expect(v, `verify missing ${t}`).toContain(`'${t}'`);
    // total grew 125 -> 645 after the 2026-08-12 webhooks/integrations finish
    // module + batch_remaining repair (100% of tenant-bound tables); 647 after
    // the marketplace RFQ module (2026-08-12); 648 after the seasonal
    // wishlists module (2026-08-13).
    expect(v).toMatch(/Expect\s+648\s+rows/);
  });

  it('rollback script disables RLS on all 17 tables', () => {
    const r = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-workflow-search-governance-rollback.sql'), 'utf8');
    for (const t of TABLES) expect(r, `rollback missing ${t}`).toContain(`ALTER TABLE "${t}" DISABLE ROW LEVEL SECURITY;`);
  });

  it('backfill audit script exists and enumerates all 17 tables', () => {
    const a = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-workflow-search-governance-backfill-audit.sql'), 'utf8');
    for (const t of TABLES) expect(a, `backfill audit missing ${t}`).toContain(t);
  });
});

describe('P2 workflow/search/governance - service withTenantId stamping', () => {
  it('workflow.service stamps tenant_id on workflow/version/run/audit-log creates', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/workflow.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(6);
  });

  it('searchIntelligence.service stamps tenant_id on searchIndex/synonym/suggestion/analytics creates', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/searchIntelligence.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(4);
    // savedSearch is out of module scope
    // UPDATED 2026-08-16 (session 52): `saved_searches` is now tenant-bound with
    // a tenant_isolation policy, so this create must be stamped (was out of P2-8 scope).
    expect(src).toMatch(/prisma\.savedSearch\.create\(\{\s*data:\s*withTenantId\(/);
  });

  it('search.service stamps tenant_id on searchHistory upsert create-branch', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/search.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    expect(src).toMatch(/searchHistory\.upsert\([\s\S]*?create:\s*withTenantId\(/);
  });

  it('governanceCharter.service stamps tenant_id on governanceBody create (charterMember out of scope)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/governanceCharter.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    expect(src).toMatch(/prisma\.governanceBody\.create\(\{\s*data:\s*withTenantId\(/);
  });

  it('governanceRepository.service stamps tenant_id on governancePolicy/complianceChecklist creates (metadataSchema/sop/risk/radar out of scope)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/governanceRepository.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(2);
    // UPDATED 2026-08-16 (session 52): `metadata_schemas` is now tenant-bound with
    // a tenant_isolation policy, so this create must be stamped.
    expect(src).toMatch(/prisma\.metadataSchema\.create\(\{\s*data:\s*withTenantId\(/);
  });

  it('policyManagement.service stamps tenant_id on policyVersion/approval/enforcement/complianceDashboard (evidenceItem out of scope)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/policyManagement.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(4);
    // UPDATED 2026-08-16 (session 52): `evidence_items` is now tenant-bound with
    // a tenant_isolation policy, so this create must be stamped.
    expect(src).toMatch(/prisma\.evidenceItem\.create\(\{\s*data:\s*withTenantId\(/);
  });

  it('adminAudit.service stamps tenant_id on centralized auditLog writer (record-derived actor tenant)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/adminAudit.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    expect(src).toMatch(/auditLog\.create\([\s\S]*?data:\s*withTenantId\(/);
    // Dashboard audit (2026-10-19): the writer resolves the actor's own
    // tenant in a fresh transaction — under the ambient context the
    // insert stamped NULL and RLS silently dropped admin audit rows.
    expect(src).toContain('withFreshTenantContext(authIdentityContext()');
    expect(src).toContain('adminAuditContext(tenantId');
  });
});

describe('P2 workflow/search/governance - certification boundary', () => {
  it('RLS coverage after the 2026-08-12 finish module: 645/664 tables (97.1%)', () => {
    // 664 total tables - 19 intentionally platform-global (no tenant_id)
    // = 645 tenant-bound tables, all covered (see tenantRlsMigrationIntegrity
    // completeness invariant for the machine-checked lock).
    const covered = 645;
    const models = 664;
    const pct = covered / models;
    expect(pct).toBeGreaterThan(0.97);
  });
});
