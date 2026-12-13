import { readPrismaSchema } from './helpers/prismaSchema.js';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { contract, verifyContract } from '../scripts/migration-contract.js';
import path from 'node:path';
import pkg from '@prisma/internals';
import {
  PROVIDER_CAPABILITIES,
  executionMode,
  adapterForProvider,
  attemptKey,
  sandboxOutcome,
  webhookReferenceFor,
  webhookEventIdFor,
  pickExecutionProvider,
} from '../src/services/paymentExecution.service.js';
import {
  FINANCIAL_EVENT_TYPES,
  FINANCIAL_EVENT_CONSUMERS,
  eventKeyFor,
  routeEvent,
  guardianReaction,
  settlementReaction,
  deliveryStatus,
} from '../src/services/financialEvents.service.js';
import { parseRawBlocks, scalarTypeSql, defaultSql, buildBaselineSql, baselineStatsLabel, NATIVE_TYPE_SQL, BASELINE_EXTRA_DDL } from '../src/utils/baselineDdl.js';

// Session 32 — Production Hardening Pack (pure helpers, no DB)

// ---------- 32.1 Real provider execution ----------

describe('provider execution modes & capabilities', () => {
  it('capabilities cover every Step 17 adapter (PAYSTACK/FLUTTERWAVE/STRIPE/PAYPAL/BLOCKONOMICS)', () => {
    expect(Object.keys(PROVIDER_CAPABILITIES).sort()).toEqual(['BLOCKONOMICS', 'FLUTTERWAVE', 'PAYPAL', 'PAYSTACK', 'STRIPE']);
  });
  it('execution mode: SANDBOX without env keys (test env), UNAVAILABLE for unknown providers', () => {
    expect(executionMode('PAYSTACK').mode).toBe('SANDBOX'); // no provider keys in tests
    expect(executionMode('STRIPE').mode).toBe('SANDBOX');
    expect(executionMode('NOT_A_PROVIDER').mode).toBe('UNAVAILABLE');
    expect(executionMode('STRIPE').reason).toMatch(/sandbox/i);
  });
  it('adapterForProvider maps the engine provider names to Step 17 adapters', () => {
    expect(adapterForProvider('PAYPAL')?.name).toBe('PAYPAL');
    expect(adapterForProvider('BANK_TRANSFER')).toBeNull(); // engine-only provider — no card adapter
  });
  it('attemptKey + sandboxOutcome are deterministic', () => {
    expect(attemptKey('WMPC-1', 3)).toBe('WMPC-1:a3');
    expect(sandboxOutcome({ force: 'success', amount: -1 }).success).toBe(true);
    expect(sandboxOutcome({ force: 'failure', amount: 100 }).success).toBe(false);
    expect(sandboxOutcome({ amount: 0 }).success).toBe(false); // non-positive rejected even unforced
    expect(sandboxOutcome({ amount: 100 }).success).toBe(true);
  });
  it('webhookReferenceFor extracts intent refs per provider payload shape', () => {
    expect(webhookReferenceFor('STRIPE', { data: { object: { metadata: { reference: 'WMPC-9' } } } })).toBe('WMPC-9');
    expect(webhookReferenceFor('PAYSTACK', { data: { reference: 'WMPC-10' } })).toBe('WMPC-10');
    expect(webhookReferenceFor('FLUTTERWAVE', { data: { tx_ref: 'WMPC-11' } })).toBe('WMPC-11');
    expect(webhookReferenceFor('STRIPE', { data: { object: {} } })).toBeNull();
  });
  it('webhookEventIdFor prefers provider ids; identical bodies hash-dedupe', () => {
    expect(webhookEventIdFor('{"id":"evt_1"}', { id: 'evt_1' })).toBe('evt_1');
    const a = webhookEventIdFor('{"x":1}', { x: 1 });
    expect(a.startsWith('hash:')).toBe(true);
    expect(webhookEventIdFor('{"x":1}', { x: 1 })).toBe(a); // same bytes → same id (replay dedupe)
    expect(webhookEventIdFor('{"x":2}', { x: 2 })).not.toBe(a);
  });
});

const ACCOUNTS = [
  { provider: 'PAYSTACK', countries: ['NG', '*'], currencies: ['NGN', '*'], methods: ['card', '*'], is_active: true, settlement_supported: true, fee_percent: 1.5, fixed_fee: 100, success_rate: 98, availability: 99 },
  { provider: 'FLUTTERWAVE', countries: ['NG', '*'], currencies: ['NGN', '*'], methods: ['card', '*'], is_active: true, settlement_supported: true, fee_percent: 1.4, fixed_fee: 0, success_rate: 97, availability: 99 },
  { provider: 'STRIPE', countries: ['US', '*'], currencies: ['USD', '*'], methods: ['card', '*'], is_active: true, settlement_supported: true, fee_percent: 2.9, fixed_fee: 30, success_rate: 99, availability: 100 },
];

describe('pickExecutionProvider (geo rule → smart score → engine failover)', () => {
  const ctx = { country: 'NG', currency: 'NGN', method: 'card', needsSettlement: true };
  it('geo-billing rule wins when the preferred provider is eligible', () => {
    const rules = [{ country: 'NG', currency: 'NGN', payment_method: null, product_type: null, transaction_type: null, preferred_provider: 'FLUTTERWAVE', priority: 10, is_active: true }];
    const pick = pickExecutionProvider({ accounts: ACCOUNTS, geoRules: rules, ctx, attempts: [] });
    expect(pick.provider).toBe('FLUTTERWAVE');
    expect(pick.reasons.join(' | ')).toMatch(/geo/);
  });
  it('falls back to best smart score without a matching rule (auditable reason recorded)', () => {
    const pick = pickExecutionProvider({ accounts: ACCOUNTS, geoRules: [], ctx, attempts: [] });
    expect(pick.provider).toBe('PAYSTACK'); // fee/success profile scores best for NG/NGN (78)
    expect(pick.score).toBeGreaterThan(0);
    expect(pick.reasons.length).toBeGreaterThan(0);
  });
  it('failover never retries FAILED/PENDING/SUCCEEDED providers (double-charge protection)', () => {
    const failed = pickExecutionProvider({ accounts: ACCOUNTS, geoRules: [], ctx, attempts: [{ provider: 'PAYSTACK', status: 'FAILED' }] });
    expect(failed.provider).toBe('FLUTTERWAVE');
    const succeededMustNotRetry = pickExecutionProvider({ accounts: ACCOUNTS, geoRules: [], ctx, attempts: [{ provider: 'PAYSTACK', status: 'SUCCEEDED' }] });
    expect(succeededMustNotRetry.provider).toBe('FLUTTERWAVE');
  });
  it('returns null with reasons when every provider is exhausted or ineligible', () => {
    const attempts = [
      { provider: 'PAYSTACK', status: 'FAILED' },
      { provider: 'FLUTTERWAVE', status: 'FAILED' },
      { provider: 'STRIPE', status: 'FAILED' },
    ];
    const pick = pickExecutionProvider({ accounts: ACCOUNTS, geoRules: [], ctx, attempts });
    expect(pick.provider).toBeNull();
    expect(pick.reasons.join(' | ')).toMatch(/exhausted/);
  });
  it('geo rule falls through cleanly when its provider was already attempted', () => {
    const rules = [{ country: 'NG', currency: 'NGN', payment_method: null, product_type: null, transaction_type: null, preferred_provider: 'PAYSTACK', priority: 10, is_active: true }];
    const pick = pickExecutionProvider({ accounts: ACCOUNTS, geoRules: rules, ctx, attempts: [{ provider: 'PAYSTACK', status: 'FAILED' }] });
    expect(pick.provider).toBe('FLUTTERWAVE');
  });
});

// ---------- 32.2 Financial event bus ----------

describe('financial event bus — routing & idempotency helpers', () => {
  it('eventKeyFor is deterministic and collision-safe across outcomes', () => {
    expect(eventKeyFor({ prefix: 'pi', aggregate: 'WMPC-1', outcome: 'succeeded' })).toBe('pi:WMPC-1:succeeded');
    expect(eventKeyFor({ prefix: 'pi', aggregate: 'WMPC-1', outcome: 'failed' })).not.toBe(eventKeyFor({ prefix: 'pi', aggregate: 'WMPC-1', outcome: 'succeeded' }));
  });
  it('routing matrix wires Payment → Settlement + Guardian, settlement risk → Guardian, lifecycle → vendor notifier', () => {
    expect(routeEvent('payment_intent.succeeded')).toEqual(['vendor-settlement', 'revenue-guardian']);
    expect(routeEvent('payment_intent.failed')).toEqual(['revenue-guardian']);
    expect(routeEvent('payment_intent.disputed')).toContain('revenue-guardian');
    expect(routeEvent('settlement.held')).toEqual(['revenue-guardian', 'vendor-notifier']);
    expect(routeEvent('settlement.failed')).toContain('revenue-guardian');
    expect(routeEvent('transfer.failed')).toEqual(['revenue-guardian', 'vendor-notifier']);
    expect(routeEvent('settlement.completed')).toEqual(['vendor-notifier']);
    expect(routeEvent('not.a.type')).toEqual([]);
    // every consumer named in the matrix is a known registry name
    const known = new Set(['vendor-settlement', 'revenue-guardian', 'vendor-notifier']);
    for (const names of Object.values(FINANCIAL_EVENT_CONSUMERS)) names.forEach((n) => expect(known.has(n)).toBe(true));
    // every matrix key is a declared event type
    for (const key of Object.keys(FINANCIAL_EVENT_CONSUMERS)) expect(FINANCIAL_EVENT_TYPES).toContain(key);
  });
  it('deliveryStatus aggregates DELIVERED / PARTIAL / DEAD', () => {
    expect(deliveryStatus([]).status).toBe('DELIVERED'); // no routed consumers = delivered
    expect(deliveryStatus([{ ok: true }, { ok: true }]).status).toBe('DELIVERED');
    expect(deliveryStatus([{ ok: true }, { ok: false }]).status).toBe('PARTIAL');
    expect(deliveryStatus([{ ok: false }, { ok: false }]).status).toBe('DEAD');
  });
});

describe('guardianReaction — AI only alerts/recommends/records (never financial mutations)', () => {
  it('first payment failure monitors; repeated failures raise leakage alerts', () => {
    expect(guardianReaction('payment_intent.failed', { recent_failure_count: 1 }).action).toBe('none');
    const repeated = guardianReaction('payment_intent.failed', { recent_failure_count: 3, reference: 'WMPC-2', amount: 5000 });
    expect(repeated.action).toBe('leakage_alert');
    if (repeated.action === 'leakage_alert') expect(repeated.alertType).toBe('PAYMENT_FAILED_REPEATED');
  });
  it('disputes, refunds, reconciliation mismatches and webhook failures raise leakage alerts', () => {
    expect(guardianReaction('payment_intent.disputed', { amount: 100 }).action).toBe('leakage_alert');
    expect(guardianReaction('payment_intent.refunded', { amount: 100 }).action).toBe('leakage_alert');
    const m = guardianReaction('payment.reconciliation_mismatch', { reference: 'TX-1', discrepancy: 4.5 });
    expect(m.action).toBe('leakage_alert');
    if (m.action === 'leakage_alert') expect(m.alertType).toBe('RECONCILIATION_MISMATCH');
    expect(guardianReaction('payment.webhook_failure', { reference: 'TX-2' }).action).toBe('leakage_alert');
  });
  it('failed settlements/transfers → high-priority human recommendations (AI never forces transfers)', () => {
    const failedSettlement = guardianReaction('settlement.failed', { settlement_ref: 'VS-1', error: 'bank timeout' });
    expect(failedSettlement.action).toBe('recommendation');
    if (failedSettlement.action === 'recommendation') {
      expect(failedSettlement.priority).toBe('HIGH');
      expect(failedSettlement.detail).toMatch(/human/i);
    }
    expect(guardianReaction('transfer.failed', { transfer_ref: 'TRF-1' }).action).toBe('recommendation');
    expect(guardianReaction('settlement.held', { settlement_ref: 'VS-2' }).action).toBe('leakage_alert');
    expect(guardianReaction('settlement.reversed', { settlement_ref: 'VS-3' }).action).toBe('leakage_alert');
  });
  it('succeeded payments record recovery activity only when a case is linked', () => {
    expect(guardianReaction('payment_intent.succeeded', { amount: 100 }).action).toBe('none');
    expect(guardianReaction('payment_intent.succeeded', { amount: 100, recovery_case_id: 7 }).action).toBe('recovery_activity');
  });
  it('AI-safety invariant: no event type can plan a financial mutation', () => {
    const ALLOWED = new Set(['leakage_alert', 'recovery_activity', 'recommendation', 'none']);
    for (const type of FINANCIAL_EVENT_TYPES) {
      const plan = guardianReaction(type, { amount: 1000, reference: 'X', recent_failure_count: 5, recovery_case_id: 1 });
      expect(ALLOWED.has(plan.action)).toBe(true);
    }
  });
});

describe('settlementReaction — Payment Engine → Settlement scheduling contract', () => {
  it('succeeded merchant payments schedule a settlement from the ledger', () => {
    const plan = settlementReaction('payment_intent.succeeded', { merchant_id: 42, amount: 25000, order_id: 9, intent_id: 3, product_type: 'PHYSICAL', tenant_id: 1 });
    expect(plan.action).toBe('schedule_settlement');
    if (plan.action === 'schedule_settlement') {
      expect(plan.vendorId).toBe(42);
      expect(plan.grossAmount).toBe(25000);
      expect(plan.vendorCategory).toBe('GENERAL');
      expect(plan.orderId).toBe(9);
      expect(plan.intentId).toBe(3);
    }
  });
  it('platform-only payments (no merchant) and non-positive amounts never settle', () => {
    expect(settlementReaction('payment_intent.succeeded', { amount: 100 }).action).toBe('none');
    expect(settlementReaction('payment_intent.succeeded', { merchant_id: 1, amount: 0 }).action).toBe('none');
    expect(settlementReaction('settlement.completed', { merchant_id: 1, amount: 100 }).action).toBe('none');
  });
});

// ---------- 32.3 Baseline migration DDL ----------

describe('baseline DDL builder — unit mapping', () => {
  it('scalarTypeSql maps Prisma types + native @db attributes + lists', () => {
    expect(scalarTypeSql({ type: 'String', kind: 'scalar', isList: false }, undefined, new Map())).toBe('TEXT');
    expect(scalarTypeSql({ type: 'Int', kind: 'scalar', isList: false }, undefined, new Map())).toBe('INTEGER');
    expect(scalarTypeSql({ type: 'Decimal', kind: 'scalar', isList: false }, 'Decimal(12,2)', new Map())).toBe('DECIMAL(12,2)');
    expect(scalarTypeSql({ type: 'String', kind: 'scalar', isList: false }, 'Char(3)', new Map())).toBe('CHAR(3)');
    expect(scalarTypeSql({ type: 'String', kind: 'scalar', isList: true }, undefined, new Map())).toBe('TEXT[]');
    expect(scalarTypeSql({ type: 'GatewayName', kind: 'enum', isList: false }, undefined, new Map([['GatewayName', 'gateway_name']]))).toBe('"gateway_name"');
    expect(NATIVE_TYPE_SQL.DoublePrecision).toBe('DOUBLE PRECISION');
  });
  it('defaultSql renders now()/enum/list/dbgenerated and skips app-side defaults', () => {
    expect(defaultSql({ type: 'DateTime', kind: 'scalar', isList: false, default: { name: 'now', args: [] }, isUpdatedAt: false }, 'TIMESTAMP(3)', new Map())).toBe('DEFAULT CURRENT_TIMESTAMP');
    expect(defaultSql({ type: 'Int', kind: 'scalar', isList: false, default: { name: 'autoincrement', args: [] }, isUpdatedAt: false }, 'SERIAL', new Map())).toBeNull(); // SERIAL carries sequence
    expect(defaultSql({ type: 'String', kind: 'scalar', isList: false, default: { name: 'uuid', args: [4] }, isUpdatedAt: false }, 'TEXT', new Map())).toBeNull(); // app-generated
    expect(defaultSql({ type: 'String', kind: 'scalar', isList: false, default: { name: 'dbgenerated', args: ['gen_random_uuid()'] }, isUpdatedAt: false }, 'TEXT', new Map())).toBe('DEFAULT gen_random_uuid()');
    expect(defaultSql({ type: 'RoleName', kind: 'enum', isList: false, default: 'CUSTOMER', isUpdatedAt: false }, '"RoleName"', new Map())).toBe("DEFAULT 'CUSTOMER'");
    expect(defaultSql({ type: 'String', kind: 'scalar', isList: true, default: [], isUpdatedAt: false }, 'TEXT[]', new Map())).toBe('DEFAULT ARRAY[]::TEXT[]');
    expect(defaultSql({ type: 'Boolean', kind: 'scalar', isList: false, default: true, isUpdatedAt: false }, 'BOOLEAN', new Map())).toBe('DEFAULT true');
    expect(defaultSql({ type: 'String', kind: 'scalar', isList: false, default: "O'Brien", isUpdatedAt: false }, 'TEXT', new Map())).toBe("DEFAULT 'O''Brien'");
  });
  it('parseRawBlocks captures @@index blocks and @db native types', () => {
    const raw = `model A {\n  id Int @id @default(autoincrement())\n  amount Decimal @db.Decimal(12,2)\n  code String\n  @@index([amount, code])\n  @@map("as")\n}`;
    const blocks = parseRawBlocks(raw);
    const a = blocks.get('A')!;
    expect(a.fieldNative.amount).toBe('Decimal(12,2)');
    expect(a.indexes).toEqual([['amount', 'code']]);
  });
});

describe('baseline DDL builder — full schema generation', () => {
  const root = path.resolve(__dirname, '..');
  const datamodel = readPrismaSchema();
  let built: ReturnType<typeof buildBaselineSql>;

  it('generates the full baseline (>=637 tables, >=63 enum types) with financial_domain_events', async () => {
    const dmmf = (await pkg.getDMMF({ datamodel })) as unknown as Parameters<typeof buildBaselineSql>[0]['dmmf'];
    built = buildBaselineSql({ datamodel, dmmf });
    expect(built.stats.tables).toBeGreaterThanOrEqual(637);
    expect(built.stats.enums).toBeGreaterThanOrEqual(63);
    expect(built.stats.foreignKeys).toBeGreaterThan(200);
    expect(built.sql).toContain('CREATE TABLE "financial_domain_events"');
    expect(built.sql).toContain('CREATE UNIQUE INDEX "payment_intents_intent_key_key" ON "payment_intents" ("intent_key");');
    expect(built.sql).toContain('CREATE TYPE "RoleName" AS ENUM');
    expect(built.sql).toMatch(/"amount" DECIMAL\(12,2\) NOT NULL/); // native types preserved
    expect(built.sql).toContain('ON DELETE CASCADE'); // project FK discipline preserved
    expect(baselineStatsLabel(built.stats)).toMatch(/tables/);
  }, 30000);

  it('emits the objects Prisma cannot express (partial indexes) into the baseline', async () => {
    const dmmf = (await pkg.getDMMF({ datamodel })) as unknown as Parameters<typeof buildBaselineSql>[0]['dmmf'];
    const fresh = buildBaselineSql({ datamodel, dmmf });
    // Prisma's DSL has no syntax for a partial index, so it can only live in
    // BASELINE_EXTRA_DDL. If this list is not emitted, a database bootstrapped
    // from the baseline alone silently loses the invariant.
    expect(BASELINE_EXTRA_DDL.length).toBeGreaterThan(0);
    for (const extra of BASELINE_EXTRA_DDL) {
      expect(fresh.sql).toContain(extra.sql);
    }
    expect(fresh.stats.partialIndexes).toBe(
      BASELINE_EXTRA_DDL.filter((e) => new RegExp(`model ${e.model} \\{`).test(datamodel)).length
    );
    expect(baselineStatsLabel(fresh.stats)).toMatch(/partial unique indexes/);
  }, 30000);

  it('skips extra DDL whose model is absent (a stripped schema stays valid)', () => {
    const tiny = [
      'model Widget {',
      '  id   Int    @id @default(autoincrement())',
      '  name String',
      '}',
    ].join('\n');
    const fakeDmmf = {
      datamodel: {
        models: [{ name: 'Widget', fields: [{ name: 'id', isId: true, kind: 'scalar', type: 'Int' }, { name: 'name', kind: 'scalar', type: 'String' }], primaryKey: null, uniqueFields: [], uniqueIndexes: [] }],
        enums: [],
      },
    };
    const built = buildBaselineSql({ datamodel: tiny, dmmf: fakeDmmf as never });
    expect(built.stats.partialIndexes).toBe(0);
    expect(built.sql).not.toContain('auction_winners_one_live');
  }, 30000);

  it('locks the historical migration chain independently of the current DDL projection', async () => {
    const dmmf = (await pkg.getDMMF({ datamodel })) as unknown as Parameters<typeof buildBaselineSql>[0]['dmmf'];
    const fresh = buildBaselineSql({ datamodel, dmmf }).sql;
    const saved = JSON.parse(fs.readFileSync(path.join(root, 'prisma', 'migration-contract.json'), 'utf8'));
    const actual = contract(root, datamodel, fresh);
    expect(actual).toEqual(saved);
    expect(() => verifyContract(saved, actual)).not.toThrow();
    const historical = fs.readFileSync(path.join(root, 'prisma/migrations/000000000000_baseline/migration.sql'), 'utf8');
    expect(historical).not.toContain('CREATE TABLE "license_plan_revisions"');
    expect(fresh).toContain('CREATE TABLE "license_plan_revisions"');
  }, 30000);
});
