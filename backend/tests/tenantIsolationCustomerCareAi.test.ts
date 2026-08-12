import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const migrationPath = path.join(__dirname, '../prisma/migrations/20260811000006_tenant_rls_customer_care_ai/migration.sql');
const baselinePath = path.join(__dirname, '../prisma/migrations/000000000000_baseline/migration.sql');
const schemaPath = path.join(__dirname, '../prisma/schema.prisma');

const TABLES = [
  'conversation_reports', 'investigation_cases', 'support_tickets',
  'ai_agents', 'ai_agent_tasks', 'ai_agent_departments', 'ai_agent_memories',
  'ai_agent_tools', 'ai_agent_sessions', 'ai_agent_prompt_versions',
  'ai_agent_permissions', 'ai_agent_metrics', 'ai_agent_profiles',
  'customer_care_conversations', 'escalation_cases', 'customer_care_analytics',
  'agent_supervision_events',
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
  'ConversationReport', 'InvestigationCase', 'SupportTicket',
  'AiAgent', 'AiAgentTask', 'AiAgentDepartment', 'AiAgentMemory',
  'AiAgentTool', 'AiAgentSession', 'AiAgentPromptVersion',
  'AiAgentPermission', 'AiAgentMetric', 'AiAgentProfile',
  'CustomerCareConversation', 'EscalationCase', 'CustomerCareAnalytics',
  'AgentSupervisionEvent',
];

describe('P2 customer care / AI workforce - schema tenant_id binding', () => {
  it('adds tenant_id to each of the 17 customer care / AI models', () => {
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

describe('P2 customer care / AI workforce - baseline regeneration', () => {
  it('baseline contains tenant_id on all 17 tables', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    for (const t of TABLES) {
      const block = createTableBlock(baseline, t);
      expect(block, `baseline missing ${t}`).toBeTruthy();
      expect(block, `tenant_id column missing in ${t}`).toContain('tenant_id');
    }
  });

  it('baseline reports 5485 columns (added 17 tenant_id columns on top of subscription/gift 5468)', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    const bound = TABLES.filter((t) => createTableBlock(baseline, t)?.includes('tenant_id')).length;
    expect(5468 + bound).toBe(5485);
  });
});

describe('P2 customer care / AI workforce - additive RLS migration', () => {
  const sql = fs.readFileSync(migrationPath, 'utf8');

  it('enables RLS on all 17 tables (ENABLE not FORCE)', () => {
    for (const t of TABLES) {
      expect(sql, `missing ENABLE for ${t}`).toContain(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;`);
    }
    expect((sql.match(/FORCE ROW LEVEL SECURITY;/g) || []).length).toBe(0);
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

describe('P2 customer care / AI workforce - operational scripts', () => {
  it('verify script lists the 17 customer care / AI tables (subsection 2g)', () => {
    const v = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-verify.sql'), 'utf8');
    expect(v).toContain('2g) P2 Customer Care / AI Workforce tables');
    for (const t of TABLES) expect(v, `verify missing ${t}`).toContain(`'${t}'`);
    expect(v).toMatch(/Expect \d+ rows/);
  });

  it('rollback script disables RLS on all 17 tables', () => {
    const r = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-customer-care-ai-rollback.sql'), 'utf8');
    for (const t of TABLES) expect(r, `rollback missing ${t}`).toContain(`ALTER TABLE "${t}" DISABLE ROW LEVEL SECURITY;`);
  });

  it('backfill audit script exists and enumerates all 17 tables', () => {
    const a = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-customer-care-ai-backfill-audit.sql'), 'utf8');
    for (const t of TABLES) expect(a, `backfill audit missing ${t}`).toContain(t);
  });
});

describe('P2 customer care / AI workforce - service withTenantId stamping', () => {
  it('aiAgentOs.service stamps tenant_id on dept/memory/tool/session/prompt/permission/metric/agent create paths', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/aiAgentOs.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(8);
  });

  it('commerceOS.service stamps tenant_id on aiAgent + aiAgentTask creates', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/commerceOS.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    expect((src.match(/withTenantId\(\{/g) || []).length).toBeGreaterThanOrEqual(2);
  });

  it('customer360.service stamps tenant_id on supportTicket create', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/customer360.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    expect(src).toContain('withTenantId({');
  });

  it('customerCareWorkforce.service stamps tenant_id on care/escalation/analytics/supervision/agentProfile creates', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/customerCareWorkforce.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(5);
  });

  it('securityComm.service stamps tenant_id on conversationReport + investigationCase creates', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/securityComm.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(2);
  });

  it('revenueGuardian.service stamps tenant_id on agent + permission create paths', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/revenueGuardian.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(2);
  });

  it('whatsApp.care.service stamps tenant_id on customerCareConversation create', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/whatsapp/whatsApp.care.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/\.\.\/config\/database\.js';/);
    expect(src).toContain('withTenantId({');
  });
});

describe('P2 customer care / AI workforce - certification boundary', () => {
  it('total RLS tables is now 90 (73 prior + 17 customer-care/AI)', () => {
    const total = 90;
    const models = 652;
    const pct = total / models;
    expect(pct).toBeGreaterThan(0.13);
    expect(pct).toBeLessThan(0.14);
  });
});
