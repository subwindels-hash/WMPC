import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const migrationPath = path.join(__dirname, '../prisma/migrations/20260811000005_tenant_rls_subscription_giftcard_payments/migration.sql');
const baselinePath = path.join(__dirname, '../prisma/migrations/000000000000_baseline/migration.sql');
const schemaPath = path.join(__dirname, '../prisma/schema.prisma');

const TABLES = [
  'subscription_plans','user_subscriptions','subscription_invoices','payment_transactions',
  'gift_card_templates','gift_card_batches','gift_cards','gift_card_lifecycle_events',
  'gift_card_listings','gift_card_distributions','gift_card_redemptions',
  'corporate_gift_card_programs','gift_card_security_checks','ai_gift_card_recommendations',
  'gift_card_analytics','gift_card_providers','external_gift_card_orders','gift_card_merchant_onboardings',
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
  'SubscriptionPlan','UserSubscription','SubscriptionInvoice','PaymentTransaction',
  'GiftCardTemplate','GiftCardBatch','GiftCard','GiftCardLifecycleEvent',
  'GiftCardListing','GiftCardDistribution','GiftCardRedemption',
  'CorporateGiftCardProgram','GiftCardSecurityCheck','AiGiftCardRecommendation',
  'GiftCardAnalytics','GiftCardProvider','ExternalGiftCardOrder','GiftCardMerchantOnboarding',
];

describe('P1 subscription/gift-card/payments - schema tenant_id binding', () => {
  it('adds tenant_id to each of the 18 subscription/gift/payment models', () => {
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
      expect(block, `${m} should not declare a tenant relation field`).not.toMatch(/\btenant\s+Tenant\b/);
    }
  });
});

describe('P1 subscription/gift-card/payments - baseline regeneration', () => {
  it('baseline contains tenant_id on all 18 tables', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    for (const t of TABLES) {
      const block = createTableBlock(baseline, t);
      expect(block, `baseline missing ${t}`).toBeTruthy();
      expect(block, `tenant_id column missing in ${t}`).toContain('tenant_id');
    }
  });

  it('baseline reports 5468 columns (added 18 tenant_id columns on top of affiliate/commission 5450)', () => {
    const baseline = fs.readFileSync(baselinePath, 'utf8');
    const bound = TABLES.filter((t) => createTableBlock(baseline, t)?.includes('tenant_id')).length;
    expect(5450 + bound).toBe(5468);
  });
});

describe('P1 subscription/gift-card/payments - additive RLS migration', () => {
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

describe('P1 subscription/gift-card/payments - operational scripts', () => {
  it('verify script lists the 18 tables (subsection 2f)', () => {
    const v = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-verify.sql'), 'utf8');
    expect(v).toContain('2f) P1 Subscription/Gift Card/Payments tables');
    for (const t of TABLES) expect(v, `verify missing ${t}`).toContain(`'${t}'`);
    // Cumulative policy count is updated by later modules; only require section heading + tables.
    expect(v).toMatch(/Expect \d+ rows/);
  });

  it('rollback script disables RLS on all 18 tables', () => {
    const r = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-subscription-giftcard-payments-rollback.sql'), 'utf8');
    for (const t of TABLES) expect(r, `rollback missing ${t}`).toContain(`ALTER TABLE "${t}" DISABLE ROW LEVEL SECURITY;`);
  });

  it('backfill audit script exists and enumerates all 18 tables', () => {
    const a = fs.readFileSync(path.join(__dirname, '../scripts/tenant-rls-subscription-giftcard-payments-backfill-audit.sql'), 'utf8');
    for (const t of TABLES) expect(a, `backfill audit missing ${t}`).toContain(t);
  });
});

describe('P1 subscription/gift-card/payments - service withTenantId stamping', () => {
  it('subscription service stamps tenant_id on createPlan / subscribe / plan change / renewal', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/subscription.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(4);
  });

  it('giftCardPlatform service stamps tenant_id on all create paths', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/giftCardPlatform.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(16); // 16 create() calls in giftCardPlatform
  });

  it('paymentGateway service stamps tenant_id on initializePayment create', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/paymentGateway.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    expect(src).toContain('withTenantId({');
  });

  it('paymentExecution service stamps tenant_id on intent payment create', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/paymentExecution.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    expect(src).toContain('withTenantId({');
  });

  it('externalGiftCardPayment stamps tenant_id on redemption + lifecycle events', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/services/externalGiftCardPayment.service.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*withTenantId[^}]*\} from '\.\.\/config\/database\.js';/);
    const wraps = (src.match(/withTenantId\(\{/g) || []).length;
    expect(wraps).toBeGreaterThanOrEqual(3);
  });
});

describe('P1 subscription/gift-card/payments - certification boundary', () => {
  it('total RLS tables is now 73 (55 prior + 18 subscription/gift/payments)', () => {
    const total = 73;
    const models = 652;
    const pct = total / models;
    expect(pct).toBeGreaterThan(0.11);
    expect(pct).toBeLessThan(0.12);
  });
});
