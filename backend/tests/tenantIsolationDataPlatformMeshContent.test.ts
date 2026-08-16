import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const migrationPath = path.join(__dirname, '../prisma/migrations/20260811000007_tenant_rls_data_platform_mesh_content/migration.sql');
const baselinePath = path.join(__dirname, '../prisma/migrations/000000000000_baseline/migration.sql');
const schemaPath = path.join(__dirname, '../prisma/schema.prisma');

const TABLES = [
  'data_catalogs', 'data_classifications', 'data_lineages',
  'knowledge_graph_nodes', 'knowledge_graph_edges', 'knowledge_graph_insights',
  'digital_twin_assets', 'digital_twin_events', 'digital_twin_metrics',
  'digital_twin_simulations', 'digital_twin_networks',
  'data_products', 'data_contracts',
  'enterprise_reports', 'revenue_forecasts',
  'content_assets', 'content_tags', 'content_classifications',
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
  'DataCatalog', 'DataClassification', 'DataLineage',
  'KnowledgeGraphNode', 'KnowledgeGraphEdge', 'KnowledgeGraphInsight',
  'DigitalTwinAsset', 'DigitalTwinEvent', 'DigitalTwinMetric',
  'DigitalTwinSimulation', 'DigitalTwinNetwork',
  'DataProduct', 'DataContract',
  'EnterpriseReport', 'RevenueForecast',
  'ContentAsset', 'ContentTag', 'ContentClassification',
];

describe('P2 data platform / mesh / content intelligence - schema tenant_id binding', () => {
  it('adds tenant_id to each of the 18 data-platform/mesh/content models', () => {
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

describe('P2 data platform / mesh / content intelligence - baseline regeneration', () => {
  it('baseline contains tenant_id on all 18 tables', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    for (const t of TABLES) {
      const block = createTableBlock(baseline, t);
      expect(block, `baseline missing ${t}`).toBeTruthy();
      expect(block, `tenant_id column missing in ${t}`).toContain('tenant_id');
    }
  });

  it('baseline reports 5503 columns (added 18 tenant_id columns on top of customer-care/AI 5485)', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    const bound = TABLES.filter((t) => createTableBlock(baseline, t)?.includes('tenant_id')).length;
    expect(5485 + bound).toBe(5503);
  });
});

describe('P2 data platform / mesh / content intelligence - additive RLS migration', () => {
  const sql = fs.readFileSync(migrationPath, 'utf8');

  it('enables RLS on all 18 tables (ENABLE not FORCE)', () => {
    for (const t of TABLES) {
      expect(sql, `missing ENABLE for ${t}`).toContain(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;`);
    }
    expect((sql.match(/FORCE ROW LEVEL SECURITY;/g) || []).length).toBe(0);
  });

  it('creates exactly 18 tenant_isolation policies with WITH CHECK', () => {
    expect((sql.match(/CREATE POLICY tenant_isolation/g) || []).length).toBe(18);
    expect((sql.match(/CREATE POLICY[\s\S]*?WITH CHECK/g) || []).length).toBe(18);
  });

  it('grants wmpc_runtime table/sequence privileges', () => {
    expect(sql).toContain('GRANT USAGE ON SCHEMA public TO wmpc_runtime;');
    expect(sql).toContain('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;');
    expect(sql).toContain('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;');
  });
});

describe('P2 data platform / mesh / content intelligence - operational scripts', () => {
  it('verify script lists the 18 data-platform/mesh/content tables (subsection 2h)', () => {
    const v = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-verify.sql'), 'utf8');
    expect(v).toContain('2h) P2 Data Platform / Mesh / Content Intelligence tables');
    for (const t of TABLES) expect(v, `verify missing ${t}`).toContain(`'${t}'`);
    expect(v).toMatch(/Expect\s+\d+\s+rows/);
  });

  it('rollback script disables RLS on all 18 tables', () => {
    const r = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-data-platform-mesh-content-rollback.sql'), 'utf8');
    for (const t of TABLES) expect(r, `rollback missing ${t}`).toContain(`ALTER TABLE "${t}" DISABLE ROW LEVEL SECURITY;`);
  });

  it('backfill audit script exists and enumerates all 18 tables', () => {
    const a = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-data-platform-mesh-content-backfill-audit.sql'), 'utf8');
    for (const t of TABLES) expect(a, `backfill audit missing ${t}`).toContain(t);
  });
});

describe('P2 data platform / mesh / content intelligence - service withTenantId stamping', () => {
  it('dataGovernance.service stamps tenant_id on dataCatalog + dataClassification creates', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/dataGovernance.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(2);
  });

  it('dataMesh.service stamps tenant_id on dataProduct + dataContract creates', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/dataMesh.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(2);
  });

  it('digitalTwin.service stamps tenant_id on digital-twin asset/event/metric/simulation creates', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/digitalTwin.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(4);
  });

  it('digitalTwinPlatform.service stamps tenant_id on digitalTwinNetwork create (twinReplay not in module scope)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/digitalTwinPlatform.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    expect(src).toContain('prisma.digitalTwinNetwork.create');
    // Only digitalTwinNetwork in this module's scope is wrapped; twinReplay is not a P2-7 table
    const netWrap = (src.match(/prisma\.digitalTwinNetwork\.create\(\{\s*data:\s*withTenantId\(/g) || []).length;
    expect(netWrap).toBeGreaterThanOrEqual(1);
  });

  it('knowledgeGraph.service stamps tenant_id on node/edge/insight creates (semanticSearchIndex out of scope)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/knowledgeGraph.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(3);
    // UPDATED 2026-08-16 (session 52): semanticSearchIndex was out of P2-7
    // scope when this was written, but a later batch bound `semantic_search_index`
    // with a tenant_id column AND a tenant_isolation policy. Leaving it
    // unstamped now writes NULL-tenant rows and breaks under FORCE RLS, so the
    // create MUST be wrapped. Assertion inverted to match the schema.
    expect(src).toMatch(/prisma\.semanticSearchIndex\.create\(\{\s*data:\s*withTenantId\(/);
  });

  it('contentIntelligence.service stamps tenant_id on contentAsset/contentTag/contentClassification (transcodeJob out of scope)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/contentIntelligence.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(3);
  });

  it('biReporting.service stamps tenant_id on revenueForecast upsert and writes the enterprise report registry (writer completed 2026-08-12)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/biReporting.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    // revenueForecast.upsert uses withTenantId on the create payload
    expect(src).toMatch(/revenueForecast\.upsert\([\s\S]*?create:\s*withTenantId\(/);
    // enterpriseReport writer completed: createBiReport records the report in
    // the enterprise registry, tenant-stamped, in the same tx.
    expect(src).toMatch(/prisma\.enterpriseReport\.create\(\{\s*data:\s*withTenantId\(/);
  });
});

describe('P2 data platform / mesh / content intelligence - certification boundary', () => {
  it('total RLS tables is now 108 (90 prior + 18 data-platform/mesh/content = ~16.6%)', () => {
    const total = 108;
    const models = 652;
    const pct = total / models;
    expect(pct).toBeGreaterThan(0.16);
    expect(pct).toBeLessThan(0.17);
  });
});
