import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Module 11 (2026-08-12) — Legacy backfill classification tooling.
// Locks the audit-file coverage invariant: every RLS table must appear in
// EXACTLY one backfill-audit file (9 named-module files + the generated
// batch file), with zero phantom (non-RLS) tables. This is the file-level
// counterpart of tenantRlsMigrationIntegrity.test.ts's policy-target
// invariant — it catches documentation drift like the missing "batches
// 09–34" audits (claimed shipped, never present — found 2026-08-12).

const root = path.join(__dirname, '..');
const migrationsDir = path.join(root, 'prisma', 'migrations');
const scriptsDir = path.join(root, 'scripts');

const NAMED_AUDIT_FILES = [
  'tenant-rls-core-commerce-backfill-audit.sql',
  'tenant-rls-communication-backfill-audit.sql',
  'tenant-rls-analytics-bi-backfill-audit.sql',
  'tenant-rls-affiliate-commission-backfill-audit.sql',
  'tenant-rls-subscription-giftcard-payments-backfill-audit.sql',
  'tenant-rls-customer-care-ai-backfill-audit.sql',
  'tenant-rls-data-platform-mesh-content-backfill-audit.sql',
  'tenant-rls-workflow-search-governance-backfill-audit.sql',
  'tenant-rls-webhooks-integrations-finish-backfill-audit.sql',
  'tenant-rls-marketplace-rfq-backfill-audit.sql',
  'tenant-rls-seasonal-wishlists-backfill-audit.sql',
  'tenant-rls-spec-gap-tables-backfill-audit.sql',
  'tenant-rls-gift-card-first-party-backfill-audit.sql',
  'tenant-rls-gift-card-merchant-network-backfill-audit.sql',
  'tenant-rls-gift-card-wallet-redemption-backfill-audit.sql',
  'tenant-rls-ng-services-completion-backfill-audit.sql',
  'tenant-rls-gift-card-completion-backfill-audit.sql',
  'tenant-rls-product-type-engine-backfill-audit.sql',
  'tenant-rls-external-gift-card-marketplace-backfill-audit.sql',
  'tenant-rls-parts-xvi-xxi-backfill-audit.sql',
  'tenant-rls-smm-panel-backfill-audit.sql',
  'tenant-rls-visual-store-builder-backfill-audit.sql',
  'tenant-rls-smm-phase2-backfill-audit.sql',
  'tenant-rls-visual-builder-phase2-backfill-audit.sql',
  'tenant-rls-marketplace-applause-backfill-audit.sql',
  // Session 37 — Product Bidding & Highest-Bidder-Win Auctions
  'tenant-rls-auction-backfill-audit.sql',
  // Session 38 — third-party gift-card trading, bank beneficiaries and withdrawals
  'tenant-rls-gift-card-trading-backfill-audit.sql',
  // Session 40 — professional services discovery (provider profiles)
  'tenant-rls-professional-services-backfill-audit.sql',
  // Durable event-ticket retention schedules and cleanup outcomes
  'tenant-rls-event-ticket-cleanup-backfill-audit.sql',
  // Realtime outbox rows (the 2026-10-22 additive migration)
  'tenant-rls-realtime-event-outbox-backfill-audit.sql',
  // AI Agent Ecosystem Phase 2 (2026-11-21): goal ledger, agent-to-agent
  // messages and autonomous findings — born tenant-bound with RLS from birth.
  'tenant-rls-ai-agent-ecosystem-backfill-audit.sql',
  // Multi-currency listing pricing (versioned listing_prices conversion audit)
  'tenant-rls-multi-currency-listing-pricing-backfill-audit.sql',
  // Configurable authentication providers (the 2026-10-23 additive migration)
  'tenant-rls-auth-providers-backfill-audit.sql',
  // First-party gift-card store catalogue (the 2026-10-24 additive migration).
  // Its five tables shipped without an audit file, which left the coverage
  // invariant 5 tables short; the file was added with the search work below.
  'tenant-rls-gift-card-store-backfill-audit.sql',
  // Unified search mode 4 — vendor-published barcode/QR identifiers
  // (the 2026-10-25 additive migration)
  'tenant-rls-product-barcode-search-backfill-audit.sql',
  // Vendor payout delivery confirmations (the 2026-10-25 payout-confirmations
  // migration). It shipped ENABLE + FORCE RLS with no audit file, which left the
  // coverage invariant one table short once the search and payout migrations
  // landed together.
  'tenant-rls-vendor-payout-confirmations-backfill-audit.sql',
  // AI knowledge sync ledger + record state (20261101190000_knowledge_sync_ledger
  // and 20261101210000_knowledge_tenant_rls). Installed through a FOREACH loop,
  // which the batch generator does not scan, so it gets a named file like every
  // other FOREACH module.
  'tenant-rls-knowledge-backfill-audit.sql',
  // TripGic travel service control plane (20261101130000_tripgic_service_control).
  // Its two tables ship ENABLE + FORCE RLS from the same migration and had no
  // audit file, leaving the coverage invariant two tables short.
  'tenant-rls-tripgic-backfill-audit.sql',
  // Global logistics registry (20261105100000_global_logistics_registry).
  // Four tables shipped ENABLE + FORCE RLS with the migration and no audit
  // file, leaving the coverage invariant four tables short.
  'tenant-rls-global-logistics-backfill-audit.sql',
  // Visitor Intelligence (20261109120000_visitor_intelligence). Six tables,
  // all tenant-stamped with the standard tenant_isolation policy; guest
  // traffic is platform-scoped (NULL tenant) by design, so the audit below
  // counts those NULL rows rather than treating them as drift.
  'tenant-rls-visitor-intelligence-backfill-audit.sql',
  // Google Ads integration (20261110120000_google_ads_integration). Two
  // tenant-stamped tables shipped with ENABLE RLS and no audit file, leaving
  // the coverage invariant two tables short after PR #188 merged.
  'tenant-rls-google-ads-backfill-audit.sql',
  // Barcode & Label Studio (20261113120000_barcode_label_studio). Three
  // tenant-stamped tables shipped ENABLE + FORCE RLS with the migration and
  // no audit file, leaving the coverage invariant three tables short.
  'tenant-rls-barcode-studio-backfill-audit.sql',
  // Web Push & Expo mobile push device subscriptions (20261127120000_post_purchase_reviews_alerts_push).
  'tenant-rls-push-subscriptions-backfill-audit.sql',
  // Automotive marketplace (20261223110000_automotive_marketplace).
  'tenant-rls-automotive-backfill-audit.sql',
  'tenant-rls-supplier-network-backfill-audit.sql',
  'tenant-rls-mobility-backfill-audit.sql',
];
const BATCH_AUDIT_FILE = 'tenant-rls-batch-backfill-audit.sql';

function rlsTablesFromMigrations(): Set<string> {
  const out = new Set<string>();
  for (const dir of fs.readdirSync(migrationsDir)) {
    const p = path.join(migrationsDir, dir, 'migration.sql');
    if (!fs.existsSync(p)) continue;
    const src = fs.readFileSync(p, 'utf8');
    for (const m of src.matchAll(/ALTER TABLE "([a-z0-9_]+)" ENABLE ROW LEVEL SECURITY/g)) out.add(m[1]);
  }
  return out;
}

function tablesFromAuditFile(file: string): string[] {
  const p = path.join(scriptsDir, file);
  if (!fs.existsSync(p)) return [];
  const src = fs.readFileSync(p, 'utf8');
  return [...src.matchAll(/(?:UNION ALL\s+)?SELECT '([a-z0-9_]+)'/g)].map((m) => m[1]);
}

describe('module 11 — backfill-audit coverage invariant', () => {
  const rlsTables = rlsTablesFromMigrations();
  const namedMap = new Map<string, string>();
  for (const f of NAMED_AUDIT_FILES) {
    for (const t of tablesFromAuditFile(f)) {
      if (!namedMap.has(t)) namedMap.set(t, f);
    }
  }
  const batchTables = tablesFromAuditFile(BATCH_AUDIT_FILE);

  it('every RLS table is covered by exactly one audit file (no gaps, no dupes)', () => {
    const covered = new Map([...namedMap]);
    for (const t of batchTables) if (!covered.has(t)) covered.set(t, BATCH_AUDIT_FILE);
    // no dupes: named file tables must not reappear in the batch file
    const dupes = batchTables.filter((t) => namedMap.has(t));
    expect(dupes).toEqual([]);
    // no gaps: coverage equals the RLS table census (731 as of the merged
    // product-barcode-search + vendor-payout-confirmations migrations;
    // rlsTables is computed from the migration files, never hardcoded)
    expect(covered.size).toBe(rlsTables.size);
    // no phantoms: every audited table is a real RLS table
    for (const t of covered.keys()) expect(rlsTables.has(t), `phantom audit target ${t}`).toBe(true);
  });

  it('the generated batch audit file exists, is marked GENERATED, and covers the batch-only + foundation tables', () => {
    const p = path.join(scriptsDir, BATCH_AUDIT_FILE);
    const src = fs.readFileSync(p, 'utf8');
    expect(src).toContain('GENERATED');
    expect(src).toContain('backfill-classify.mjs --emit-sql');
    // Expected file coverage = (batch migrations ∪ foundation) − named-module
    // audits − batch_remaining (finish file covers those 9). Batch migrations
    // re-enable some foundation tables, so dedupe the union.
    const batchMigrations = fs
      .readdirSync(migrationsDir)
      .filter((d) => d.includes('tenant_rls_batch_') && !d.includes('batch_remaining'))
      // the classifier's BATCH_MIGRATIONS also covers these three additive
      // migrations (ab_test / animal / announcement policy overlaps)
      .concat(['20260811000009_tenant_rls_ab_test', '20260811012000_animal_livestock_commerce', '20260811013500_announcement_bar']);
    const batchRls = new Set<string>();
    for (const dir of batchMigrations) {
      const p2 = path.join(migrationsDir, dir, 'migration.sql');
      const src2 = fs.readFileSync(p2, 'utf8');
      for (const m of src2.matchAll(/ALTER TABLE "([a-z0-9_]+)" ENABLE ROW LEVEL SECURITY/g)) batchRls.add(m[1]);
    }
    const foundationSrc = fs.readFileSync(path.join(migrationsDir, '20260811000000_tenant_rls_foundation', 'migration.sql'), 'utf8');
    for (const m of foundationSrc.matchAll(/ALTER TABLE "([a-z0-9_]+)" ENABLE ROW LEVEL SECURITY/g)) batchRls.add(m[1]);
    const remainingSrc = fs.readFileSync(path.join(migrationsDir, '20260811050000_tenant_rls_batch_remaining', 'migration.sql'), 'utf8');
    const remaining = new Set<string>();
    for (const m of remainingSrc.matchAll(/ALTER TABLE "([a-z0-9_]+)" ENABLE ROW LEVEL SECURITY/g)) remaining.add(m[1]);
    const batchOnly = [...batchRls].filter((t) => !namedMap.has(t) && !remaining.has(t));
    expect(batchTables.length).toBe(batchOnly.length);
    expect(new Set(batchTables)).toEqual(new Set(batchOnly));
  });

  it('classification buckets documented in the classifier (SELECT-only tool)', () => {
    const src = fs.readFileSync(path.join(scriptsDir, 'pg-evidence', 'backfill-classify.mjs'), 'utf8');
    expect(src).toContain('PLATFORM_GLOBAL');
    expect(src).toContain('INHERITABLE');
    expect(src).toContain('MANUAL_QUEUE');
    expect(src).toContain('never mutates rows');
  });
});
