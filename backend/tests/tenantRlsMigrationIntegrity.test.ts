import { readPrismaSchema } from './helpers/prismaSchema.js';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function schemaTables(schema: string): Set<string> {
  const tables = new Set<string>();
  const modelPattern = /^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm;
  for (const match of schema.matchAll(modelPattern)) {
    const mapped = match[2].match(/@@map\("([^"]+)"\)/);
    tables.add(mapped?.[1] ?? match[1]);
  }
  return tables;
}

function schemaTenantBoundTables(schema: string): Set<string> {
  const tables = new Set<string>();
  const modelPattern = /^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm;
  for (const match of schema.matchAll(modelPattern)) {
    if (!/\btenant_id\b/.test(match[2])) continue;
    const mapped = match[2].match(/@@map\("([^"]+)"\)/);
    tables.add(mapped?.[1] ?? match[1]);
  }
  return tables;
}

function migrationFiles(root: string): string[] {
  return fs.readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(root, entry.name, 'migration.sql'))
    .filter((file) => fs.existsSync(file));
}

describe('tenant RLS migration integrity', () => {
  const prismaRoot = path.resolve(__dirname, '../prisma');
  const schema = readPrismaSchema();
  const realTables = schemaTables(schema);
  const tenantBoundTables = schemaTenantBoundTables(schema);
  const allMigrations = migrationFiles(path.join(prismaRoot, 'migrations'));
  // numbered batches only — batch_remaining (final unbound sweep) and the
  // named module migrations are asserted separately below
  const numberedBatches = allMigrations
    .filter((file) => /_tenant_rls_batch_\d+[\\/]migration\.sql$/.test(file));

  it('every generated numbered-batch RLS target is a real Prisma database table', () => {
    const invalid: string[] = [];
    let targetCount = 0;
    for (const file of numberedBatches) {
      const sql = fs.readFileSync(file, 'utf8');
      for (const match of sql.matchAll(/ALTER TABLE "([^"]+)" ENABLE ROW LEVEL SECURITY/g)) {
        targetCount += 1;
        if (!realTables.has(match[1])) invalid.push(`${path.basename(path.dirname(file))}:${match[1]}`);
      }
    }
    expect(targetCount).toBe(520);
    expect(invalid).toEqual([]);
  });

  it('contains no unresolved generator placeholders', () => {
    for (const file of allMigrations) {
      const sql = fs.readFileSync(file, 'utf8');
      expect(sql, file).not.toMatch(/\{(?:batch_num|count)\}/);
    }
  });

  it('protects every Nigerian Services table by its real @@map name', () => {
    const sql = numberedBatches.map((file) => fs.readFileSync(file, 'utf8')).join('\n');
    for (const table of ['nigerian_service_catalog', 'nigerian_service_orders', 'nigerian_service_logs']) {
      expect(sql).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
      expect(sql).toContain(`CREATE POLICY tenant_isolation ON "${table}"`);
    }
  });

  it('every tenant_isolation policy across ALL migrations targets a real @@map table (no phantoms)', () => {
    // Regression lock for the 2026-08-12 batch_remaining repair, where 624
    // policies were generated against lowercased Prisma model names that do
    // not exist as database tables.
    const phantom: string[] = [];
    for (const file of allMigrations) {
      const sql = fs.readFileSync(file, 'utf8');
      for (const match of sql.matchAll(/CREATE POLICY\s+tenant_isolation\s+ON\s+"([^"]+)"/g)) {
        if (!realTables.has(match[1])) phantom.push(`${path.basename(path.dirname(file))}:${match[1]}`);
      }
      for (const match of sql.matchAll(/ALTER TABLE "([^"]+)" ENABLE ROW LEVEL SECURITY/g)) {
        if (!realTables.has(match[1])) phantom.push(`${path.basename(path.dirname(file))}:${match[1]} (ENABLE)`);
      }
    }
    expect(phantom).toEqual([]);
  });

  it('every tenant-bound table is covered by a tenant_isolation policy (100% RLS completeness)', () => {
    const covered = new Set<string>();
    for (const file of allMigrations) {
      const sql = fs.readFileSync(file, 'utf8');
      for (const match of sql.matchAll(/CREATE POLICY\s+tenant_isolation\s+ON\s+"([^"]+)"/g)) {
        covered.add(match[1]);
      }
      // Additive migrations may install the very same policy from a PL/pgSQL
      // loop instead of naming each table statically:
      //   FOREACH t IN ARRAY ARRAY['a','b'] LOOP
      //     EXECUTE format($fmt$ CREATE POLICY tenant_isolation ON %I … $fmt$, t);
      // Those tables are protected exactly like the statically-named ones — the
      // vendor payout / funding / security migrations do this, and pg_policies on
      // a migrated database confirms a tenant_isolation policy plus ENABLE and
      // FORCE for every one of them. Reading only the quoted form made this
      // completeness guard report 11 protected tables as unprotected, which is
      // the worst kind of false alarm on a security invariant: it trains people
      // to ignore the guard. So the census understands both spellings.
      if (/CREATE POLICY\s+tenant_isolation\s+ON\s+%I/.test(sql)) {
        for (const block of sql.matchAll(/FOREACH\s+\w+\s+IN\s+ARRAY\s+ARRAY\[([\s\S]*?)\]/g)) {
          for (const name of block[1].matchAll(/'([a-z0-9_]+)'/g)) covered.add(name[1]);
        }
      }
    }
    // Managed licensing uses a dedicated policy. Require the tenant predicate,
    // not just the policy name, in both the loop and static forms.
    const licensed = new Set<string>();
    for (const file of allMigrations) {
      const sql = fs.readFileSync(file, 'utf8');
      const policy = /^CREATE POLICY license_tenant ON (\w+|%I) USING\s*\(tenant_id\s*=\s*nullif\(current_setting\('app\.tenant_id',true\),''\)::int(?:eger)?\)$/;
      for (const statement of sql.matchAll(/^CREATE POLICY license_tenant ON [^;]+;/gm)) {
        const match = policy.exec(statement[0].slice(0, -1));
        expect(match, file).not.toBeNull();
        licensed.add(match![1]);
      }
      for (const loop of sql.matchAll(/FOREACH t IN ARRAY ARRAY\[([^\]]+)\] LOOP([\s\S]*?)END LOOP;/g)) {
        const statement = loop[2].match(/EXECUTE format\('(CREATE POLICY license_tenant ON %I .*)',t\);/);
        if (!statement) continue;
        expect(statement[1].replaceAll("''", "'"), file).toMatch(policy);
        for (const table of loop[1].matchAll(/'(\w+)'/g)) licensed.add(table[1]);
      }
    }
    expect(licensed.size).toBe(21);
    const audit = fs.readFileSync(path.resolve(__dirname, '../scripts/tenant-rls-licensing-backfill-audit.sql'), 'utf8');
    const targets = [...audit.matchAll(/^SELECT '(\w+)' AS table_name, count\(\*\) AS missing_tenant FROM "\1" WHERE tenant_id IS NULL/gm)];
    expect(targets.map(match => match[1]).sort()).toEqual([...licensed].sort());
    for (const table of licensed) {
      expect(realTables.has(table), table).toBe(true);
      covered.add(table);
    }
    // PR #188 (Google Ads) ships two tenant-stamped tables under deliberately
    // different policy names. Both statements are asserted to exist — evidence,
    // not a blind skip — so the completeness guard still fails if either
    // migration loses its protection:
    //   - google_ads_events uses the table-prefixed tenant-isolation spelling
    //     (tenant_id match, NULL-tenant rows allowed, like visitor guest data);
    //   - google_ads_oauth_credentials is a platform-global credential row
    //     gated harder than tenant isolation (super-admin / oauth service only).
    const alternativePolicies: Array<[string, RegExp]> = [
      ['google_ads_events', /CREATE POLICY\s+"google_ads_events_tenant_isolation"\s+ON\s+"google_ads_events"/],
      ['google_ads_oauth_credentials', /CREATE POLICY\s+"google_ads_oauth_super_admin_only"\s+ON\s+"google_ads_oauth_credentials"/],
    ];
    for (const [table, pattern] of alternativePolicies) {
      const found = allMigrations.some((file) => pattern.test(fs.readFileSync(file, 'utf8')));
      expect(found, `alternative policy for ${table} must exist in a migration`).toBe(true);
      covered.add(table);
    }
    const uncovered = [...tenantBoundTables].filter((t) => !covered.has(t)).sort();
    expect(uncovered).toEqual([]);
    // 689 tables total, 19 intentionally platform-global (no tenant_id),
    // New additive product modules include the five auction tables and the
    // eleven third-party gift-card trading/payout tables.
    // + 1 realtime_events (session 39, transactional outbox)
    // + 1 professional_service_profiles (session 40, service discovery)
    // + 1 listing_prices (multi-currency listing pricing — versioned conversion audit)
    // + 1 oauth_identities (configurable social sign-in, FORCE RLS from birth)
    // + 2 gift-card public API integration tables (idempotency + webhook delivery)
    // + 5 gift-card store tables (20261024120000_gift_card_store: products,
    //   denominations, regions, fx policies, purchases)
    // + 1 product_barcodes (20261025090000_product_barcode_search — unified
    //   search mode 4: vendor-published EAN/UPC/Code 128/QR identifiers)
    // 730 -> 742 on merging main's vendor-payout / marketplace-funding /
    // security-identity work, which added twelve tenant-bound tables:
    //   marketplace_funding_accounts, marketplace_funding_entries, payment_holds,
    //   payout_destination_changes, payout_provider_events, security_audit_events,
    //   support_access_sessions, support_verification_challenges, user_security_pins,
    //   vendor_delivery_confirmations, vendor_payout_executions,
    //   vendor_settlement_triggers.
    // All twelve carry a tenant_isolation policy (eleven installed from a
    // PL/pgSQL FOREACH loop, one statically), so completeness stays at 100%.
    // 742 -> 758 on the pharmacy & healthcare vertical
    // (20261025180000_pharmacy_healthcare_marketplace), which adds sixteen
    // tenant-bound tables (region policies, providers, credentials, staff,
    // review decisions, medicines, batches, prescriptions, prescription items,
    // prescription reviews, consents, access logs, service offerings, pharmacy
    // orders, dispense records, incidents). All sixteen get ENABLE + FORCE +
    // tenant_isolation from the migration's FOREACH loop.
    // 758 -> 766 on merge with the private-security vertical
    // (20261026000000_private_security_hire), which adds eight more
    // tenant-bound tables. Both verticals install their policies from a
    // FOREACH loop, so completeness stays at 100%.
    // 766 -> 768 on merge of the vendor-invoicing feature
    // (20261027000000_vendor_invoicing: invoices, invoice_items). That
    // migration created both tables WITHOUT a policy, which is exactly what
    // this guard exists to catch — the merge reddened it with
    // uncovered = ['invoice_items', 'invoices']. 20261027120000_
    // vendor_invoicing_rls installs ENABLE + FORCE + tenant_isolation for both
    // from a FOREACH loop, so completeness returns to 100% rather than the
    // expectation being relaxed.
    //
    // 768 -> 773 for the SMS API vertical (sms_accounts, sms_sender_ids,
    // sms_contacts, sms_campaigns, sms_messages). Re-counted against both the
    // Prisma schema and a live database before re-pinning: 800 models ->
    // 773 tables carrying tenant_id, and 773 distinct tables carry a
    // `tenant_isolation` policy (pg_policies), so the number moved because the
    // system grew, not to silence the guard.
    // 773 -> 791 for the Delivery Service engine (addresses, zones, pricing
    // rules, providers, quotes, fulfilment groups, shipments, shipment items,
    // courier assignments, status history, tracking events, exceptions, proof
    // of delivery, return shipments, provider billing, webhook events,
    // delivery policy, pickup locations, audit log). Re-counted against the
    // Prisma schema and a live database: each of the 18 new tables carries
    // tenant_id and a tenant_isolation policy in
    // backend/prisma/migrations/20261029120000_delivery_service_engine,
    // so the number moved because the system grew.
    // 791 -> 817 for the Omnichannel POS module
    // (20261031150000_omnichannel_pos_retail): 21 new tenant-bound tables —
    // retail_stores, retail_branches, retail_suppliers, retail purchase
    // orders/items, stock transfers/items, stock_reservations, location
    // inventory + movement ledger, pos terminals/shifts/transactions/items/
    // payments/cash movements, retail returns/return items/refunds,
    // cashier_profiles, hardware_integrations. The migration's FOREACH loop
    // installs ENABLE + FORCE + tenant_isolation for all 21, so the
    // uncovered-list assertion above stays empty: completeness moves with the
    // system rather than the expectation being relaxed.
    // 818 → 835 (2026-11-01): the pin was 15 tables behind what the migrations
    // already installed (all of them ENABLE + FORCE, so the completeness
    // assertion above stayed empty), plus the two AI knowledge tables this
    // change put under tenant isolation — knowledge_sync_events and
    // knowledge_sync_records (20261101210000_knowledge_tenant_rls).
    // Re-pinned 2026-11-01 after rebasing onto the flight-booking platform and
    // the TripGic control plane: their tables are in the regenerated baseline
    // too, so the census is 837 that must all be covered.
    // 837 -> 843 (2026-11-09): the six Visitor Intelligence tables each carry
    // tenant_id + a literal tenant_isolation policy in
    // 20261109120000_visitor_intelligence; the uncovered-list assertion above
    // stays empty, so the completeness pin moves with the system.
    // 843 -> 845 (2026-11-11): PR #188's Google Ads tables (google_ads_events,
    // google_ads_oauth_credentials) each carry tenant_id and are covered by
    // their alternative policies asserted above.
    // 845 -> 848 (2026-11-13): Barcode & Label Studio's three tables
    // (barcode_label_templates, barcode_generation_records, barcode_bulk_jobs)
    // each carry a nullable tenant_id plus ENABLE + FORCE + the standard
    // tenant_isolation policy in 20261113120000_barcode_label_studio, so the
    // completeness assertion above stays empty and the pin moves with the
    // system.
    // 848 -> 851 (2026-11-21): AI Agent Ecosystem Phase 2's three tenant-bound
    // tables (ai_agent_goals, ai_agent_messages, ai_agent_findings), each with
    // a tenant_isolation policy in 20261121000000_ai_agent_ecosystem.
    // 851 -> 852 (2026-11-27): Push Subscriptions (push_subscriptions) carries
    // tenant_id plus ENABLE + FORCE + tenant_isolation policy in
    // 20261127120000_post_purchase_reviews_alerts_push.
    // Managed licensing: 21 additional tenant-bound models.
    // 873 -> 875 (2026-12-18): secure payout account changes add
    // vendor_payout_accounts and payout_account_change_verifications, each
    // with tenant_id + ENABLE + FORCE + tenant_isolation policy in
    // 20261218000000_secure_payout_account_changes.
    // 875 -> 879 (2026-12-23): Government Services Slice 3 adds the four
    // tenant payment lifecycle tables, each with tenant_id + ENABLE + FORCE
    // + tenant_isolation policy in 20261223100000_government_payment_lifecycle.
    // 879 -> 891: nine automotive and three parts and compatibility tables.
    // 891 -> 893 (2026-12-23): Government Services Slice 4 adds the two
    // tenant receipt tables in 20261223120000_government_receipts_history.
    expect(tenantBoundTables.size).toBe(893);
  });
});
