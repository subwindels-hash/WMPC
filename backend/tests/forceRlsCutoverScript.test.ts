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

  it('census matches reality: 733 tenant-bound tables, 60 already FORCE, 673 candidates', () => {
    // + 3 builder-phase-2 tables (media library, experiments, variants)
    // + 2 marketplace-applause tables (applause_counters, content_applause)
    // + 5 auction-module tables and 11 gift-card trading/payout tables,
    //   already FORCEd by their own additive migrations; candidates unchanged.
    // Realtime outbox + durable event-ticket cleanup are also FORCEd by
    // their own additive migrations, so the ENABLE-only candidate count stays flat.
    // + 1 listing_prices (multi-currency listing pricing): ENABLE-only like the
    // tenant_rls batches ("FORCE deferred"), so it joins the cutover candidates.
    // + oauth_identities: created with ENABLE + FORCE in its own additive
    // migration, so it joins the already-FORCEd set and leaves candidates flat.
    // + api_idempotency_keys + webhook_deliveries are explicitly forced by
    // the gift-card public API RLS migration; both join the forced set.
    // + 5 gift-card store tables (20261024120000) ship ENABLE + FORCE in their
    // own additive migration; they join the forced set, candidates stay flat.
    // + product_barcodes (unified search mode 4, 20261025090000) also ships
    // ENABLE + FORCE, so it joins the forced set and leaves candidates flat.
    // + vendor_delivery_confirmations (vendor payout confirmations,
    // 20261025120500) ships ENABLE + FORCE in its own additive migration too,
    // so it joins both the enabled and the forced set and leaves candidates flat.
    // + invoices + invoice_items (20261027130000_invoice_tenant_rls) also ship
    // ENABLE + FORCE, joining the forced set and leaving candidates flat.
    expect(enabled.size).toBe(733);
    expect(forced.size).toBe(60);
    expect(candidates.length).toBe(673); // 733 enabled - 60 already FORCE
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

  it('never re-flips the 29 already-FORCE foundation tables', () => {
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
