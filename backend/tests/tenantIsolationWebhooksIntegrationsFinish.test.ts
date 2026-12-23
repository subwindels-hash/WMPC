import { readPrismaSchema } from './helpers/prismaSchema.js';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const backendRoot = path.resolve(__dirname, '..');
const migrationPath = path.join(backendRoot, 'prisma/migrations/20260811050000_tenant_rls_batch_remaining/migration.sql');

const FINAL_TABLES = [
  'bank_transfer_instructions',
  'external_chargebacks',
  'kill_switches',
  'merchant_settlements',
  'reconciliation_records',
  'routing_decisions',
  'settlement_holds',
  'settlement_schedule_configs',
  'webhook_inbound_events',
];

// Tables intentionally without tenant_id: platform-global catalogs owned by
// WMPC itself, plus the OAuth hand-off tables and the provider/challenge
// settings. An authorization request and a one-time login code are produced by
// the identity flow before any tenant is known (and must be readable across
// tenants when the callback lands on another host), so they carry no tenant
// column — and no RLS policy.
const PLATFORM_GLOBAL_TABLES = [
  // Provider configuration and challenge-replay memory: one platform-wide
  // setting row per provider and one row per spent bot token, neither of which
  // belongs to a tenant.
  'auth_provider_configs', 'bot_challenge_uses',
  'certificate_entries', 'cities', 'countries', 'currencies', 'currency_rules',
  'encryption_keys', 'feature_flags', 'feature_rollouts', 'fx_rate_syncs', 'fx_rates',
  // Session 40: the six-digit Customer ID allocator. One platform-wide counter
  // space BY DESIGN — a customer id is unique across every tenant and is never
  // reused, so a per-tenant row would let two tenants be handed the same
  // identity. Carries no tenant_id and no RLS policy, like the reference tables
  // around it; access is serialised by a transaction-scoped advisory lock.
  'identity_sequences',
  'oauth_authorization_requests', 'oauth_login_codes',
  'permissions', 'platform_features', 'platform_feature_audits',
  'platform_feature_states', 'platform_settings', 'roles', 'rotation_policies',
  'secret_entries', 'states', 'tenants',
  // SMS API platform configuration (2026-10). A provider connection carries the
  // platform's own gateway credentials and the price rule is the platform-wide
  // rate card with no per-tenant scope, so both are platform-global by design.
  // Every tenant-scoped SMS table (accounts, sender IDs, contacts, campaigns,
  // messages) does carry tenant_id and is covered by this module's assertions.
  'sms_price_rules', 'sms_provider_configs',
  // Global logistics (PR #184): cross-border agent registry, rate card,
  // country grant ledger and audit trail are platform-wide reference data —
  // rows are addressed by country ISO, not by tenant, so they carry no
  // tenant_id (the audit trail is platform-scoped like platform_feature_audits).
  'global_logistics_agent_rates', 'global_logistics_agents',
  'global_logistics_audit', 'global_logistics_country_grants',
  // Government Services & Payments catalogue (issue #225, Slice 1,
  // 2026-12-22): one platform-wide reference catalogue of agencies,
  // services, provider-defined fields and provider configuration, read by
  // every tenant and owned by no tenant — global by design, like the
  // logistics registry above. Tenant-owned payment tables arrive in
  // Slice 3 WITH tenant_id and join the tenant-bound assertions instead.
  'government_agencies', 'government_provider_configurations',
  'government_service_fields', 'government_services',
];

describe('webhooks/integrations + final unbound tables finish module', () => {
  it('the 9 final tables are tenant-bound in the Prisma schema', () => {
    const schema = readPrismaSchema();
    const modelPattern = /^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm;
    const byTable = new Map<string, string>();
    for (const m of schema.matchAll(modelPattern)) {
      const mapped = m[2].match(/@@map\("([^"]+)"\)/);
      byTable.set(mapped?.[1] ?? m[1], m[2]);
    }
    for (const t of FINAL_TABLES) {
      expect(byTable.has(t), `${t} must exist in schema`).toBe(true);
      expect(byTable.get(t), `${t} must carry tenant_id`).toContain('tenant_id');
    }
  });

  it('the platform-global tables are the ONLY tables without tenant_id', () => {
    const schema = readPrismaSchema();
    const modelPattern = /^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm;
    const noTenant: string[] = [];
    for (const m of schema.matchAll(modelPattern)) {
      if (/\btenant_id\b/.test(m[2])) continue;
      const mapped = m[2].match(/@@map\("([^"]+)"\)/);
      noTenant.push(mapped?.[1] ?? m[1]);
    }
    expect(noTenant.sort()).toEqual([...PLATFORM_GLOBAL_TABLES].sort());
  });

  it('verify script documents subsection 2k for the final 9 tables', () => {
    const v = fs.readFileSync(path.join(backendRoot, 'scripts/tenant-rls-verify.sql'), 'utf8');
    expect(v).toContain('2k');
    for (const t of FINAL_TABLES) {
      expect(v).toContain(t);
    }
  });

  it('service create paths for the 9 final tables stamp withTenantId', () => {
    const gift = fs.readFileSync(path.join(backendRoot, 'src/services/externalGiftCardPayment.service.ts'), 'utf8');
    const feature = fs.readFileSync(path.join(backendRoot, 'src/services/featureManagement.service.ts'), 'utf8');
    const engine = fs.readFileSync(path.join(backendRoot, 'src/services/paymentIntentEngine.service.ts'), 'utf8');
    const settlement = fs.readFileSync(path.join(backendRoot, 'src/services/vendorSettlement.service.ts'), 'utf8');
    const windels = fs.readFileSync(path.join(backendRoot, 'src/services/windels/windels.events.service.ts'), 'utf8');

    // merchant_settlements + settlement_holds x2 + settlement_schedule_configs + external_chargebacks
    expect(gift).toMatch(/merchantSettlement\.create\(\{[\s\S]*?withTenantId\(/);
    expect(gift.match(/settlementHold\.create\(\{ data: withTenantId\(/g)?.length).toBe(2);
    expect(gift).toMatch(/settlementScheduleConfig\.create\(\{ data: withTenantId\(/);
    expect(gift).toMatch(/externalChargeback\.create\(\{ data: withTenantId\(/);
    // kill_switches
    expect(feature).toMatch(/killSwitch\.create\(\{ data: withTenantId\(/);
    // routing_decisions + reconciliation_records + webhook_inbound_events
    expect(engine).toMatch(/routingDecision\.create\(\{ data: withTenantId\(/);
    expect(engine).toMatch(/reconciliationRecord\.create\(\{ data: withTenantId\(/);
    expect(engine).toMatch(/webhookInboundEvent\.create\(\{ data: withTenantId\(/);
    // bank_transfer_instructions
    expect(settlement).toMatch(/bankTransferInstruction\.create\(\{ data: withTenantId\(/);
    // webhook_inbound_events (windels provider path)
    expect(windels).toMatch(/webhookInboundEvent\.create\(\{[\s\S]*?withTenantId\(/);
  });

  it('finish migration is idempotent (DROP before CREATE for all 9 tables)', () => {
    const sql = fs.readFileSync(migrationPath, 'utf8');
    for (const t of FINAL_TABLES) {
      const dropIdx = sql.indexOf(`DROP POLICY IF EXISTS tenant_isolation ON "${t}"`);
      const createIdx = sql.indexOf(`CREATE POLICY tenant_isolation ON "${t}"`);
      expect(dropIdx, `${t} DROP present`).toBeGreaterThan(-1);
      expect(createIdx, `${t} CREATE present`).toBeGreaterThan(dropIdx);
    }
    // policy uses the standard GUC + super-admin bypass shape
    expect(sql.match(/app_is_super_admin\(\)/g)?.length).toBeGreaterThanOrEqual(FINAL_TABLES.length * 2);
    expect(sql).toContain("current_setting('app.tenant_id', true)");
    expect(sql).toContain('WITH CHECK');
  });
});
