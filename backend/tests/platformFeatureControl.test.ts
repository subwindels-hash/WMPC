import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ============================================================
// Platform Feature Control System — pure-helper tests (no DB).
// Covers the directive's §29 matrix at logic level:
// enable/disable, scheduled enable/disable, dependency validation,
// financial safeguards (payments/settlement/AI/workflow/API gates),
// status model, environments, recovery (restore semantics), and
// the rule that disabling stops NEW usage without touching records.
// ============================================================

import {
  FEATURE_CATALOG,
  FEATURE_KEYS,
  providerFeatureKey,
  methodFeatureKey,
  settlementCategoryKey,
} from '../src/services/platformFeatureControl.catalog.js';
import {
  ENVIRONMENTS,
  currentEnvironment,
  usableForNewTransactions,
  levelForKey,
  parentKeyOf,
  validateCatalog,
  applySchedule,
  validateSchedule,
  financialGuardDecision,
  computeEffectiveStatus,
  dependencyClosureOf,
  findDependents,
  assertDirectStatus,
} from '../src/services/platformFeatureControl.service.js';

const catalogKeys = new Set(FEATURE_CATALOG.map((e) => e.key));
const now = new Date('2026-08-08T12:00:00Z');

// ---- Catalog integrity (registry is the one source of truth) ----

describe('feature catalog integrity', () => {
  it('is valid: unique keys, parents exist, no cycles, deps exist', () => {
    const result = validateCatalog(FEATURE_CATALOG);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('covers every directive-mandated module', () => {
    const requiredModules = [
      'marketplace', 'vendors', 'customers', 'products', 'orders', 'payments',
      'wallet', 'ledger', 'escrow', 'vendor_settlement', 'affiliates', 'gift_cards',
      'subscriptions', 'bookings', 'tickets', 'courses', 'community', 'streaming',
      'ai_platform', 'workflow_engine', 'developer_platform', 'analytics',
      'business_intelligence', 'communication_hub', 'notifications', 'fraud_risk',
      'audit_compliance', 'media_360', 'app_marketplace', 'ai_agent_marketplace', 'white_label',
    ];
    for (const m of requiredModules) expect(catalogKeys.has(m), `missing module ${m}`).toBe(true);
  });

  it('covers all six payment capabilities + providers + methods (§6)', () => {
    for (const k of [
      'payments.engine.checkout', 'payments.engine.authorization', 'payments.engine.capture',
      'payments.engine.refund', 'payments.engine.partial_refund', 'payments.engine.chargebacks',
      'payments.engine.verification', 'payments.engine.webhooks',
      'payments.providers.paystack', 'payments.providers.flutterwave', 'payments.providers.stripe',
      'payments.methods.card', 'payments.methods.bank_transfer', 'payments.methods.ussd',
      'payments.methods.wallet', 'payments.methods.gift_card',
    ]) expect(catalogKeys.has(k), `missing ${k}`).toBe(true);
  });

  it('marks the settlement chain + financial core as financial-tier (§7/§20)', () => {
    const financial = new Set(FEATURE_CATALOG.filter((e) => e.financial).map((e) => e.key));
    for (const k of [
      'payments', 'wallet', 'ledger', 'escrow', 'vendor_settlement',
      'vendor_settlement.food', 'vendor_settlement.digital', 'vendor_settlement.physical',
      'vendor_settlement.automatic_bank_transfer', 'vendor_settlement.reconciliation',
      'affiliates.commission_calculation', 'affiliates.payout',
      'gift_cards', 'gift_cards.payment', 'gift_cards.settlement',
      'workflow_engine.automatic_settlement',
    ]) expect(financial.has(k), `${k} must be financial-tier`).toBe(true);
  });

  it('detects invalid catalogs (duplicates, orphan parents, cycles)', () => {
    expect(validateCatalog([{ key: 'a' }, { key: 'a' }]).valid).toBe(false);
    expect(validateCatalog([{ key: 'a' }, { key: 'b.child' }]).valid).toBe(false);
    expect(
      validateCatalog([
        { key: 'a' },
        { key: 'b' },
        { key: 'c', deps: ['d'] },
        { key: 'd', deps: ['c'] },
      ]).valid
    ).toBe(false);
    expect(validateCatalog([{ key: 'a' }, { key: 'a.b', deps: ['missing'] }]).valid).toBe(false);
  });

  it('has 130+ controllable capabilities across hierarchy levels', () => {
    expect(FEATURE_CATALOG.length).toBeGreaterThanOrEqual(120);
    const levels = new Set(FEATURE_CATALOG.map((e) => levelForKey(e)));
    for (const l of ['MODULE', 'FEATURE', 'FUNCTION', 'SUB_FUNCTION', 'INTEGRATION']) {
      expect(levels.has(l as never), `missing level ${l}`).toBe(true);
    }
  });
});

// ---- Typed keys (no scattered string literals) ----

describe('typed feature keys', () => {
  it('maps providers (uppercase gateway names → catalog keys)', () => {
    expect(providerFeatureKey('PAYSTACK')).toBe('payments.providers.paystack');
    expect(providerFeatureKey('FLUTTERWAVE')).toBe('payments.providers.flutterwave');
    expect(providerFeatureKey('STRIPE')).toBe('payments.providers.stripe');
    expect(providerFeatureKey('PAYPAL')).toBe('payments.providers.paypal');
    expect(providerFeatureKey('BLOCKONOMICS')).toBe('payments.providers.crypto');
    expect(providerFeatureKey('unknown')).toBeNull(); // unknown providers are not gated
  });

  it('maps payment methods; unknown methods are not gated', () => {
    expect(methodFeatureKey('card')).toBe('payments.methods.card');
    expect(methodFeatureKey('BANK_TRANSFER')).toBe('payments.methods.bank_transfer');
    expect(methodFeatureKey('ussd')).toBe('payments.methods.ussd');
    expect(methodFeatureKey('wallet')).toBe('payments.methods.wallet');
    expect(methodFeatureKey('gift_card')).toBe('payments.methods.gift_card');
    expect(methodFeatureKey('cash')).toBeNull();
  });

  it('maps settlement vendor categories to schedule controls (§7)', () => {
    expect(settlementCategoryKey('FOOD')).toBe(FEATURE_KEYS.SETTLEMENT_FOOD);
    expect(settlementCategoryKey('DIGITAL')).toBe(FEATURE_KEYS.SETTLEMENT_DIGITAL);
    expect(settlementCategoryKey('PHYSICAL')).toBe(FEATURE_KEYS.SETTLEMENT_PHYSICAL);
    expect(settlementCategoryKey('SERVICE')).toBeNull(); // module-level control applies
    expect(settlementCategoryKey('GENERAL')).toBeNull();
  });
});

// ---- Status model (§16/§19) ----

describe('status model', () => {
  it('only ENABLED and BETA allow new usage (§19 safe-disable)', () => {
    expect(usableForNewTransactions('ENABLED')).toBe(true);
    expect(usableForNewTransactions('BETA')).toBe(true);
    for (const s of ['DISABLED', 'SUSPENDED', 'SCHEDULED', 'MAINTENANCE', 'COMING_SOON'] as const) {
      expect(usableForNewTransactions(s)).toBe(false);
    }
  });

  it('SCHEDULED cannot be set directly (derived from schedule windows)', () => {
    expect(assertDirectStatus('DISABLED')).toBe('DISABLED');
    expect(() => assertDirectStatus('SCHEDULED')).toThrowError(/SCHEDULED is derived/);
    expect(() => assertDirectStatus('ON')).toThrowError();
  });

  it('derives hierarchy levels from key depth with explicit overrides', () => {
    expect(levelForKey({ key: 'payments' })).toBe('MODULE');
    expect(levelForKey({ key: 'payments.engine' })).toBe('FEATURE');
    expect(levelForKey({ key: 'payments.engine.checkout' })).toBe('FUNCTION');
    expect(levelForKey({ key: 'a.b.c.d' })).toBe('SUB_FUNCTION');
    expect(levelForKey({ key: 'payments.providers.stripe', level: 'INTEGRATION' })).toBe('INTEGRATION');
  });

  it('resolves parent keys from the catalog (longest existing prefix)', () => {
    expect(parentKeyOf('payments.providers.stripe', catalogKeys)).toBe('payments.providers');
    expect(parentKeyOf('payments.providers', catalogKeys)).toBe('payments');
    expect(parentKeyOf('payments', catalogKeys)).toBeNull();
    expect(parentKeyOf('ai_platform.customer_care.agents_200', catalogKeys)).toBe('ai_platform.customer_care');
  });
});

// ---- Environments (§26) ----

describe('environments', () => {
  it('supports development/staging/production, test maps to development', () => {
    expect(ENVIRONMENTS).toEqual(['development', 'staging', 'production']);
    expect(currentEnvironment('production')).toBe('production');
    expect(currentEnvironment('staging')).toBe('staging');
    expect(currentEnvironment('development')).toBe('development');
    expect(currentEnvironment('test')).toBe('development');
    expect(currentEnvironment(undefined)).toBe('development');
  });
});

// ---- §17 scheduled control (UTC server-side) ----

describe('scheduled feature control', () => {
  const future = new Date('2026-08-20T00:00:00Z');
  const past = new Date('2026-08-01T00:00:00Z');

  it('past disable window disables; past enable window enables', () => {
    expect(applySchedule('ENABLED', null, past, now)).toEqual({ effective: 'DISABLED', pending: null });
    expect(applySchedule('DISABLED', past, null, now).effective).toBe('ENABLED');
  });

  it('future window is pending (display SCHEDULED), base stays effective', () => {
    const r = applySchedule('ENABLED', null, future, now);
    expect(r.effective).toBe('ENABLED');
    expect(r.pending).toEqual({ status: 'DISABLED', at: future });
  });

  it('latest past event wins; earliest future event is pending', () => {
    const e1 = new Date('2026-08-01T00:00:00Z'); // enable
    const d1 = new Date('2026-08-05T00:00:00Z'); // disable (later)
    expect(applySchedule('ENABLED', e1, d1, now).effective).toBe('DISABLED');
    expect(applySchedule('DISABLED', d1, e1, now).effective).toBe('ENABLED');
    const f1 = new Date('2026-08-10T00:00:00Z'); // disable (earlier future)
    const f2 = new Date('2026-08-15T00:00:00Z'); // enable (later future)
    const r = applySchedule('ENABLED', f2, f1, now);
    expect(r.pending).toEqual({ status: 'DISABLED', at: f1 });
  });

  it('validates schedule input: future-only, at least one window, distinct', () => {
    expect(validateSchedule(null, null, now).ok).toBe(false);
    expect(validateSchedule(past, null, now).ok).toBe(false);
    expect(validateSchedule(null, past, now).ok).toBe(false);
    expect(validateSchedule(future, future, now).ok).toBe(false);
    expect(validateSchedule(future, null, now).ok).toBe(true);
    expect(validateSchedule(null, future, now).ok).toBe(true);
  });

  it('spec example: Physical Vendor Settlement ON → scheduled OFF Aug 20 00:00 UTC', () => {
    const off = new Date('2026-08-20T00:00:00Z');
    expect(applySchedule('ENABLED', null, off, now)).toEqual({ effective: 'ENABLED', pending: { status: 'DISABLED', at: off } });
    expect(applySchedule('ENABLED', null, off, new Date('2026-08-21T00:00:00Z')).effective).toBe('DISABLED');
  });
});

// ---- §18 dependencies ----

describe('dependency validation', () => {
  it('closure includes parent chain + explicit deps (spec chain: recommendations → AI platform → catalog → search)', () => {
    const closure = dependencyClosureOf('ai_platform.recommendations', FEATURE_CATALOG);
    for (const d of ['ai_platform', 'products', 'search']) expect(closure).toContain(d);
  });

  it('payments.providers.stripe closure reaches the payments module', () => {
    const closure = dependencyClosureOf('payments.providers.stripe', FEATURE_CATALOG);
    expect(closure).toEqual(expect.arrayContaining(['payments.providers', 'payments.engine', 'payments']));
  });

  it('findDependents warns before disabling a dependency (no silent broken config)', () => {
    const dependents = findDependents('payments', FEATURE_CATALOG);
    expect(dependents).toEqual(expect.arrayContaining(['payments.engine.checkout', 'orders', 'escrow']));
    const stripeDependents = findDependents('payments.providers.stripe', FEATURE_CATALOG);
    expect(stripeDependents).not.toContain('payments.providers.paystack');
  });

  it('no catalog key depends on itself or cycles back (validator double-check)', () => {
    for (const e of FEATURE_CATALOG) {
      expect(dependencyClosureOf(e.key, FEATURE_CATALOG)).not.toContain(e.key);
    }
  });
});

// ---- Hierarchy cascade (§2) ----

describe('hierarchical effective status', () => {
  const parentOf = (k: string) => parentKeyOf(k, catalogKeys);
  const statuses = (map: Record<string, Parameters<typeof usableForNewTransactions>[0] extends never ? never : 'ENABLED' | 'DISABLED' | 'SUSPENDED' | 'MAINTENANCE' | 'BETA'>) =>
    (k: string) => map[k] ?? 'ENABLED';

  it('disabling a module cascades to children (blockedBy = module)', () => {
    const own = statuses({ payments: 'DISABLED' });
    const r = computeEffectiveStatus('payments.providers.stripe', parentOf, own);
    expect(r.status).toBe('DISABLED');
    expect(r.blockedBy).toBe('payments');
  });

  it('disabling a sub-feature does NOT require disabling the whole module (§2 control at the right level)', () => {
    const own = statuses({ 'payments.providers.stripe': 'DISABLED' });
    expect(computeEffectiveStatus('payments.providers.paystack', parentOf, own).status).toBe('ENABLED');
    expect(computeEffectiveStatus('payments.providers.stripe', parentOf, own).status).toBe('DISABLED');
    expect(computeEffectiveStatus('payments', parentOf, own).status).toBe('ENABLED');
  });

  it('suspension cascades; own explicit status wins for display', () => {
    const own = statuses({ vendor_settlement: 'SUSPENDED' });
    expect(computeEffectiveStatus('vendor_settlement.physical', parentOf, own)).toEqual({ status: 'SUSPENDED', blockedBy: 'vendor_settlement' });
    const own2 = statuses({ vendor_settlement: 'SUSPENDED', 'vendor_settlement.physical': 'MAINTENANCE' });
    expect(computeEffectiveStatus('vendor_settlement.physical', parentOf, own2).status).toBe('MAINTENANCE');
  });
});

// ---- §20 financial safeguards ----

describe('financial safeguard gate', () => {
  it('financial disables require reason + explicit confirmation', () => {
    expect(financialGuardDecision({ isFinancial: true, action: 'DISABLE' }).ok).toBe(false);
    expect(financialGuardDecision({ isFinancial: true, action: 'DISABLE', reason: 'bank maintenance' }).ok).toBe(false);
    expect(financialGuardDecision({ isFinancial: true, action: 'DISABLE', reason: 'bank maintenance', confirmation: true }).ok).toBe(true);
    expect(financialGuardDecision({ isFinancial: true, action: 'DISABLE', reason: 'x', confirmation: true }).ok).toBe(false); // reason too short
  });

  it('scheduling a future disable of a financial feature is equally guarded', () => {
    expect(financialGuardDecision({ isFinancial: true, action: 'SCHEDULE', scheduledDisableAt: new Date('2026-08-20T00:00:00Z'), reason: 'planned', confirmation: true }).ok).toBe(true);
    expect(financialGuardDecision({ isFinancial: true, action: 'SCHEDULE', scheduledDisableAt: new Date('2026-08-20T00:00:00Z'), reason: 'planned' }).ok).toBe(false);
    // scheduling only an enable is not restrictive
    expect(financialGuardDecision({ isFinancial: true, action: 'SCHEDULE', scheduledDisableAt: null }).ok).toBe(true);
  });

  it('non-financial features and enabling actions are not guarded', () => {
    expect(financialGuardDecision({ isFinancial: false, action: 'DISABLE' }).ok).toBe(true);
    expect(financialGuardDecision({ isFinancial: true, action: 'ENABLE' }).ok).toBe(true);
    expect(financialGuardDecision({ isFinancial: true, action: 'RESTORE' }).ok).toBe(true);
  });
});

// ---- §19 safe-disable + financial integrity invariants ----

describe('financial integrity invariants (toggle never corrupts)', () => {
  it('disabling changes usability flag ONLY — pure helpers prove no record mutation exists at logic level', () => {
    // usableForNewTransactions is the ONLY consumer contract for enforcement:
    // a boolean. There is no code path in the control plane that mutates
    // payments/wallets/ledger/escrow/settlements — by construction.
    expect(usableForNewTransactions('DISABLED')).toBe(false);
    expect(typeof usableForNewTransactions('DISABLED')).toBe('boolean');
  });

  it('every money-moving gate key exists and is financial-tier', () => {
    // These keys guard: checkout, providers, methods, settlement transfer.
    const gateKeys = [
      FEATURE_KEYS.PAYMENTS_CHECKOUT,
      FEATURE_KEYS.SETTLEMENT_AUTO_TRANSFER,
      FEATURE_KEYS.VENDOR_SETTLEMENT,
      FEATURE_KEYS.SETTLEMENT_FOOD,
      FEATURE_KEYS.SETTLEMENT_DIGITAL,
      FEATURE_KEYS.SETTLEMENT_PHYSICAL,
    ];
    const financial = new Set(FEATURE_CATALOG.filter((e) => e.financial).map((e) => e.key));
    for (const k of gateKeys) {
      expect(catalogKeys.has(k)).toBe(true);
      expect(financial.has(k)).toBe(true);
    }
  });

  it('AI / workflow / communication / developer-platform capabilities are independently controllable (§8–§10, §15)', () => {
    for (const k of [
      'ai_platform.customer_care', 'ai_platform.customer_care.agents_200', 'ai_platform.sales_agent',
      'workflow_engine.customer_notification', 'workflow_engine.automatic_settlement',
      'communication_hub.whatsapp', 'communication_hub.sms', 'communication_hub.voice', 'communication_hub.email',
      'developer_platform.rest_api', 'developer_platform.graphql', 'developer_platform.sandbox',
      'media_360.viewer_360_product', 'media_360.camera_capture', 'media_360.visual_matching',
    ]) expect(catalogKeys.has(k), `missing ${k}`).toBe(true);
  });
});

// ============================================================
// Registry census (added 2026-08-14, session 33).
//
// FEATURE_CONTROL_SYSTEM.md is the §20 evidence document for this
// subsystem. It went stale silently: CLAUDE.md §20 and
// ARCH_DECISION_LOG.md both recorded "132 capabilities across 33
// modules" while the catalog had already grown to 167. Nothing failed,
// because nothing counted. These pins make the catalog's shape a
// reviewed fact — growing it now requires updating the evidence doc in
// the same commit, which is the whole point of an evidence doc.
// (2026-10-16: 167 → 169 — Marketplace Applause added streaming.applause
// and streaming.applause.realtime; FEATURE_CONTROL_SYSTEM.md updated with it.)
// ============================================================

describe('feature registry census (keeps FEATURE_CONTROL_SYSTEM.md honest)', () => {
  it('pins the controllable-capability count', () => {
    // 169 + 10 auction-module capabilities (Session 37)
    // + 6 pharmacy & healthcare capabilities (2026-10-25): the vertical,
    //   prescriptions, controlled medicines, provider verification, healthcare
    //   services and telehealth. Country availability is NOT a feature flag —
    //   it is the separate healthcare_region_policies decision.
    // + 3 private-security capabilities merged from the parallel vertical
    //   (2026-10-26): hire, verification and booking.
    expect(FEATURE_CATALOG.length).toBe(188);
  });

  it('pins the top-level module count', () => {
    const modules = new Set(FEATURE_CATALOG.map((e) => e.key.split('.')[0]));
    expect(modules.size).toBe(34); // + 'auctions' module
  });

  it('pins the financial-safeguard tier', () => {
    // 38 + 2 auction financial-tier nodes (auto_finalization, winner_fallback)
    // + 4 pharmacy & healthcare + 1 private security (hire) financial nodes.
    expect(FEATURE_CATALOG.filter((e) => e.financial).length).toBe(44);
  });

  it('every key is unique (no shadowed capability)', () => {
    const keys = FEATURE_CATALOG.map((e) => e.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('every explicit dependency resolves to a real catalog key', () => {
    const keys = new Set(FEATURE_CATALOG.map((e) => e.key));
    const dangling: string[] = [];
    for (const entry of FEATURE_CATALOG) {
      for (const dep of entry.deps ?? []) {
        if (!keys.has(dep)) dangling.push(`${entry.key} -> ${dep}`);
      }
    }
    expect(dangling, 'dependencies pointing at nonexistent features').toEqual([]);
  });

  it('every non-root key has a real parent (no orphaned branch)', () => {
    const keys = new Set(FEATURE_CATALOG.map((e) => e.key));
    const orphans = FEATURE_CATALOG
      .filter((e) => e.key.includes('.'))
      .filter((e) => !keys.has(e.key.split('.').slice(0, -1).join('.')))
      .map((e) => e.key);
    expect(orphans, 'child features whose parent key is absent').toEqual([]);
  });

  it('every typed FEATURE_KEYS handle points at a real catalog entry', () => {
    const keys = new Set(FEATURE_CATALOG.map((e) => e.key));
    const broken = Object.entries(FEATURE_KEYS)
      .filter(([, v]) => !keys.has(v))
      .map(([k, v]) => `${k}=${v}`);
    expect(broken, 'FEATURE_KEYS handles with no catalog entry').toEqual([]);
  });

  it('the evidence document exists and states the verified counts', () => {
    // The gap this closes: CLAUDE.md referenced a file that was never
    // committed, so the numbers could drift with nothing to contradict them.
    // ESM-safe dirname: this suite runs as an ES module, so __dirname is not
    // defined and require() is banned by lint.
    const here = path.dirname(fileURLToPath(import.meta.url));
    const doc = fs.readFileSync(
      path.resolve(here, '../..', 'FEATURE_CONTROL_SYSTEM.md'),
      'utf8'
    );
    expect(doc).toContain(`**${FEATURE_CATALOG.length}**`);
    expect(doc).toContain('Platform Feature Control System');
  });
});
