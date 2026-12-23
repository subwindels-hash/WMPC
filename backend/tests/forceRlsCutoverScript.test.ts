import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { census, buildScripts, domainOf } from '../scripts/force-rls-cutover.mjs';

const root = path.resolve(__dirname, '..');
const cutoverFile = path.join(root, 'scripts', 'force-rls-cutover.sql');
const rollbackFile = path.join(root, 'scripts', 'force-rls-cutover-rollback.sql');

const cutover = fs.readFileSync(cutoverFile, 'utf8');
const rollback = fs.readFileSync(rollbackFile, 'utf8');

function tablesIn(sql: string, regex: RegExp): string[] {
  return [...sql.matchAll(regex)].map((m) => m[1]);
}

describe('FORCE-RLS cutover artifacts (phase 5b + phase 6)', () => {
  const { enabled, forced, candidates } = census();

  it('census matches reality: 891 tenant-bound tables, 191 already FORCE, 700 candidates', () => {
    // 731 static `ALTER TABLE "x" ENABLE ROW LEVEL SECURITY` statements +
    // 60 tables across PL/pgSQL `FOREACH ... IN ARRAY ARRAY[...]` additive
    // verticals (vendor payout, marketplace funding, security identity,
    // pharmacy/healthcare, private security, vendor invoicing, bulk SMS
    // reseller, and delivery service engine) = 791 tenant-bound RLS tables
    // (matching verify-inventory.mjs and PostgreSQL pg_class.relrowsecurity).
    // 100 of those already carry FORCE ROW LEVEL SECURITY in migrations
    // (58 static + 42 FOREACH); the remaining 691 (673 prior + 18 delivery
    // service engine tables) are flipped to FORCE by force-rls-cutover.sql.
    // Re-pinned 2026-10-31 (Omnichannel POS module): +21 tenant-bound tables
    // from 20261031150000_omnichannel_pos_retail, each installed ENABLE+FORCE
    // from its migration's FOREACH loop, so they move both `enabled` and
    // `forced` and leave the ENABLE-only candidate set at 696 (696 = 817 -
    // 121; the checked-in cutover/rollback scripts were regenerated with
    // `node scripts/force-rls-cutover.mjs`, which also absorbed the five
    // tables that had drifted ahead of the pins). 791/100/691 -> 817/121/696.
    // 817/121/696 -> 818/122/696: PR #156's product_demo_metadata is a new
    // tenant-bound table that its migration already ships ENABLE+FORCE, so
    // the candidate set is unchanged.
    // 818/122/696 -> 835/139/696 (2026-11-01): the pin had drifted 15 tables
    // behind the migrations before this change (they already shipped
    // ENABLE+FORCE, which is why the candidate set never moved), and the AI
    // knowledge work added two more — knowledge_sync_events and
    // knowledge_sync_records, now covered by 20261101210000_knowledge_tenant_rls.
    // Re-derived from the migrations with `node scripts/force-rls-cutover.mjs`;
    // candidates stay at 696, so the checked-in cutover/rollback scripts need no
    // regeneration.
    // Re-pinned 2026-11-01 (rebased onto main after the flight-booking platform
    // and the TripGic control plane landed): the regenerated baseline carries
    // both branches' tables, so 837 enabled and 141 already FORCE.
    // 818/122/696 -> 837/141/696. The ENABLE-only candidate set is unchanged at
    // 696 because the new tables arrive from migrations that already install
    // ENABLE+FORCE in the same FOREACH, so they move both counts together.
    // 837/141 -> 847/151 (2026-11-09): +4 global-logistics tables (PR #184
    // drift: their migration installs ENABLE+FORCE) and +6 Visitor
    // Intelligence tables (20261109120000_visitor_intelligence ships
    // ENABLE+FORCE in the same migration). Both move `enabled` and `forced`
    // together, so the ENABLE-only candidate set stays at 696.
    // 847/151/696 -> 849/151/698 (2026-11-11): PR #188's Google Ads tables
    // (google_ads_events, google_ads_oauth_credentials) ship ENABLE-only from
    // 20261110120000_google_ads_integration, so they grow the ENABLE-only
    // candidate set by two; cutover/rollback regenerated with
    // `node scripts/force-rls-cutover.mjs` (698 flips).
    // 849/151/698 -> 852/154/698 (2026-11-13): Barcode & Label Studio's three
    // tables (barcode_studio_templates, barcode_generation_records,
    // barcode_bulk_jobs) ship ENABLE+FORCE from
    // 20261113120000_barcode_label_studio, so they move `enabled` and `forced`
    // together and the ENABLE-only candidate set stays at 698 (regenerated
    // with `node scripts/force-rls-cutover.mjs` — byte-identical output).
    // 852/154/698 -> 855/154/701 (2026-11-21): AI Agent Ecosystem Phase 2's
    // three tables (ai_agent_goals, ai_agent_messages, ai_agent_findings) ship
    // ENABLE-only from 20261121000000_ai_agent_ecosystem, so they grow the
    // ENABLE-only candidate set by three (regenerated with
    // `node scripts/force-rls-cutover.mjs` — cutover and rollback include them).
    // 855/154/701 -> 856/155/701 (2026-11-27): Post-purchase & push notifications
    // table (push_subscriptions) ships ENABLE+FORCE from
    // 20261127120000_post_purchase_reviews_alerts_push, moving `enabled` and
    // `forced` together while keeping the ENABLE-only candidate set at 701.
    // Licensing adds 21 forced tables and makes existing license_keys FORCE.
    // 877/177/700 -> 879/179/700 (2026-12-18): secure payout account changes
    // add vendor_payout_accounts and payout_account_change_verifications,
    // each shipped ENABLE+FORCE by 20261218000000_secure_payout_account_changes,
    // so `enabled` and `forced` move together and the ENABLE-only candidate
    // set is unchanged (checked-in cutover/rollback scripts remain correct).
    // 895/195/700 -> 897/197/700 (2026-12-23): Government Services Slice 4
    // adds government_payment_receipts and government_receipt_deliveries in
    // 20261223120000_government_receipts_history (enabled/forced move
    // together; candidate set unchanged).
    // 879/179/700 -> 883/183/700 (2026-12-23): Government Services Slice 3
    // adds government_payment_transactions, government_payment_references,
    // government_payment_verifications and government_payment_notifications,
    // each shipped ENABLE+FORCE by 20261223100000_government_payment_lifecycle,
    // so enabled/forced move together and the candidate set is unchanged.
    // + nine automotive and three parts tables (2026-12-23), also ENABLE+FORCE.
    expect(enabled.size).toBe(897);
    expect(forced.size).toBe(197);
    expect(candidates.length).toBe(700);
    expect(forced.has('license_keys')).toBe(true);
    expect(rollback).not.toContain('ALTER TABLE "license_keys" NO FORCE');
  });

  it('covers every ENABLE-only candidate exactly once in the cutover script', () => {
    const forcedRows = tablesIn(cutover, /^ALTER TABLE "([a-z0-9_]+)" FORCE ROW LEVEL SECURITY;$/gm);
    expect(new Set(forcedRows).size).toBe(candidates.length);
    for (const table of candidates) expect(forcedRows, table).toContain(table);
    // No phantoms: every FORCE statement targets a real candidate.
    for (const table of forcedRows) expect(candidates, `phantom ${table}`).toContain(table);
  });

  it('rollback reverses every flip exactly once (NO FORCE)', () => {
    const unforced = tablesIn(rollback, /^ALTER TABLE "([a-z0-9_]+)" NO FORCE ROW LEVEL SECURITY;$/gm);
    expect(unforced.length).toBe(candidates.length);
    expect([...unforced].sort()).toEqual([...candidates].sort());
  });

  it('never re-flips already-FORCE tables', () => {
    for (const table of forced) {
      expect(cutover, `already-FORCE table ${table}`).not.toContain(`ALTER TABLE "${table}" FORCE ROW LEVEL SECURITY;`);
    }
  });

  it('orders domain blocks by the guardrail (money path first, long tail last)', () => {
    const order = ['01-money-path', '02-orders-fulfillment', '03-auth-identity', '04-catalog-media', '05-chat-notifications', '06-giftcards-loyalty', '07-search-ai-content', '08-marketplace-social', '09-long-tail-platform'];
    const scriptDomains = [...cutover.matchAll(/^-- ---------- Domain: ([a-z0-9-]+)/gm)].map((m) => m[1]);
    expect(scriptDomains).toEqual(order);
    // Every candidate lands in a known domain.
    for (const table of candidates) expect(order, table).toContain(domainOf(table));
  });

  it('includes phase-5b runtime-role grants with PG16 WITH SET syntax', () => {
    expect(cutover).toContain('GRANT "wmpc_runtime" TO "wmpc" WITH INHERIT TRUE, SET TRUE;'); // app role aligned to the embedded/staging bootstrap
    expect(cutover).toContain('PHASE 5b FIRST');
  });

  it('checked-in files match the generator output (regenerable invariant)', () => {
    const generated = buildScripts();
    expect(generated.cutover).toBe(cutover);
    expect(generated.rollback).toBe(rollback);
  });
});
