import { describe, expect, it } from 'vitest';
import {
  computePayoutDueAt,
  computeSettlementAmounts,
  daysBetween,
  decidePayout,
  defaultVendorPayoutPolicy,
  describeCategoryPolicy,
  formatInTimeZone,
  isValidTimeZone,
  minimumForCategory,
  normalizeVendorPayoutPolicy,
  payoutCategoryFromVendorCategory,
  payoutPolicyView,
  payoutRetryAt,
  resolvePayoutCategory,
  type VendorPayoutPolicy,
} from '../src/services/payoutPolicy.service.js';
import {
  resolveVerifiedPayoutTrigger,
  type TriggerEvidenceInput,
} from '../src/services/vendorPayoutTriggers.js';

// ============================================================
// Session 38 — automatic vendor payout: pure policy + trigger logic.
//
// No database, no clock, no network: these are the rules that decide WHEN
// money may leave and HOW MUCH, so they are pinned here and the DB suite
// (vendorPayoutEngineDb) proves the same rules end to end.
// ============================================================

const DAY = 24 * 60 * 60 * 1000;
const policy = defaultVendorPayoutPolicy();

describe('payout policy defaults (the business rules)', () => {
  it('encodes 5 days for physical, 2 days for digital, 0 for food and services', () => {
    expect(policy.categories.PHYSICAL).toMatchObject({ trigger: 'DELIVERED_AND_COMPLETED', delay_days: 5, enabled: true });
    expect(policy.categories.DIGITAL).toMatchObject({ trigger: 'PAYMENT_CONFIRMED', delay_days: 2, enabled: true });
    expect(policy.categories.FOOD).toMatchObject({ trigger: 'DELIVERED_AND_COMPLETED', delay_days: 0, enabled: true });
    expect(policy.categories.SERVICE).toMatchObject({ trigger: 'SERVICE_COMPLETED', delay_days: 0, enabled: true });
  });

  it('starts in STAGING so live rails are opt-in', () => {
    expect(policy.mode).toBe('STAGING');
    expect(policy.enabled).toBe(true);
    expect(policy.timezone).toBe('Africa/Lagos');
  });

  it('never reports the full order value: fees, tax and reserve are explicit', () => {
    const amounts = computeSettlementAmounts({
      gross: 20_000,
      commissionPct: 10,
      processingFeePct: 1.5,
      taxWithholdingPct: 7.5,
      reservePct: 5,
    });
    expect(amounts.wmpcFee).toBe(2_000);
    expect(amounts.processingFee).toBe(300);
    expect(amounts.tax).toBe(1_500);
    expect(amounts.reserve).toBe(1_000);
    expect(amounts.net).toBe(15_200);
    expect(amounts.net).toBeLessThan(amounts.gross);
  });

  it('nets refunds and affiliate commission, and can never go negative', () => {
    const refunded = computeSettlementAmounts({ gross: 10_000, commissionPct: 10, processingFeePct: 0, taxWithholdingPct: 0, refundAdjustment: 4_000, affiliateCommission: 500 });
    expect(refunded.net).toBe(4_500);
    const over = computeSettlementAmounts({ gross: 1_000, commissionPct: 100, processingFeePct: 100, taxWithholdingPct: 100, refundAdjustment: 5_000 });
    expect(over.net).toBe(0);
  });

  it('category minimums can only raise the platform minimum', () => {
    const custom = normalizeVendorPayoutPolicy({
      min_payout_amount: 500,
      categories: { FOOD: { min_amount: 50 }, DIGITAL: { min_amount: 2_000 } },
    });
    expect(minimumForCategory(custom, 'FOOD')).toBe(500);
    expect(minimumForCategory(custom, 'DIGITAL')).toBe(2_000);
  });
});

describe('the delay is a 24-hour duration, not a calendar day', () => {
  it('adds exact 24h blocks in UTC', () => {
    const start = new Date('2026-03-08T06:30:00.000Z'); // US DST spring-forward
    expect(computePayoutDueAt(start, 5).getTime() - start.getTime()).toBe(5 * DAY);
    const fallBack = new Date('2026-10-25T00:30:00.000Z'); // EU DST fall-back
    expect(computePayoutDueAt(fallBack, 2).getTime() - fallBack.getTime()).toBe(2 * DAY);
    expect(daysBetween(start, computePayoutDueAt(start, 5))).toBe(5);
  });

  it('a platform-timezone change never moves the instant it represents', () => {
    const instant = new Date('2026-10-10T23:30:00.000Z');
    const lagos = formatInTimeZone(instant, 'Africa/Lagos');
    const newYork = formatInTimeZone(instant, 'America/New_York');
    const utc = formatInTimeZone(instant, 'UTC');
    expect(lagos).not.toBe(newYork);
    expect(lagos).not.toBe(utc);
    // Same instant on the clock — only the wall-clock rendering differs.
    expect(new Date(instant).getTime()).toBe(instant.getTime());
    expect(isValidTimeZone('Africa/Lagos')).toBe(true);
    expect(isValidTimeZone('Not/AZone')).toBe(false);
  });

  it('invalid timezones fall back to the platform default instead of throwing', () => {
    const normalized = normalizeVendorPayoutPolicy({ timezone: 'Mars/Olympus' });
    expect(normalized.timezone).toBe('Africa/Lagos');
  });
});

describe('policy normalisation enforces the business invariants', () => {
  it('cannot move digital or service payouts off their mandatory triggers', () => {
    const mangled = normalizeVendorPayoutPolicy({
      categories: {
        DIGITAL: { trigger: 'DELIVERED_AND_COMPLETED', delay_days: 2 },
        SERVICE: { trigger: 'PAYMENT_CONFIRMED', delay_days: 0 },
        PHYSICAL: { trigger: 'PAYMENT_CONFIRMED', delay_days: 5 },
        FOOD: { trigger: 'SERVICE_COMPLETED', delay_days: 0 },
      },
    });
    expect(mangled.categories.DIGITAL.trigger).toBe('PAYMENT_CONFIRMED');
    expect(mangled.categories.SERVICE.trigger).toBe('SERVICE_COMPLETED');
    expect(mangled.categories.PHYSICAL.trigger).toBe('DELIVERED_AND_COMPLETED');
    expect(mangled.categories.FOOD.trigger).toBe('DELIVERED_AND_COMPLETED');
  });

  it('clamps delays to 0..90 whole days and rejects unknown providers', () => {
    const clamped = normalizeVendorPayoutPolicy({
      categories: { PHYSICAL: { delay_days: -3 }, DIGITAL: { delay_days: 999 } },
      allowed_providers: ['PAYSTACK', 'EVIL_RAIL'],
      retry: { max_attempts: 99, base_delay_minutes: 0 },
      sweep_interval_seconds: 1,
    });
    expect(clamped.categories.PHYSICAL.delay_days).toBe(0);
    expect(clamped.categories.DIGITAL.delay_days).toBe(90);
    expect(clamped.allowed_providers).toEqual(['PAYSTACK']);
    expect(clamped.retry.max_attempts).toBe(10);
    expect(clamped.retry.base_delay_minutes).toBe(1);
    expect(clamped.sweep_interval_seconds).toBe(15);
  });

  it('refuses a max payout below the minimum (it would deadlock every payout)', () => {
    const normalized = normalizeVendorPayoutPolicy({ min_payout_amount: 500, max_payout_amount: 100 });
    expect(normalized.max_payout_amount).toBeNull();
  });

  it('renders a human sentence per category for the admin screen', () => {
    expect(describeCategoryPolicy('PHYSICAL', policy.categories.PHYSICAL)).toContain('5 × 24h');
    expect(describeCategoryPolicy('DIGITAL', policy.categories.DIGITAL)).toContain('verified payment');
    expect(describeCategoryPolicy('FOOD', policy.categories.FOOD)).toContain('verified delivery + completion');
    expect(payoutPolicyView(policy).display.categories.SERVICE.description).toContain('verified service completion');
  });
});

describe('category resolution (physical / digital / food / service)', () => {
  it('a kitchen order proves food even for a mixed vendor', () => {
    expect(resolvePayoutCategory({ vendorType: 'GENERAL', productTypes: ['PHYSICAL'], hasKitchenOrder: true })).toBe('FOOD');
    expect(resolvePayoutCategory({ vendorType: 'FOOD', productTypes: ['PHYSICAL'] })).toBe('FOOD');
  });

  it('uses vendor type first, then the order product types', () => {
    expect(resolvePayoutCategory({ vendorType: 'DIGITAL', productTypes: ['PHYSICAL'] })).toBe('DIGITAL');
    expect(resolvePayoutCategory({ vendorType: 'SERVICE', productTypes: [] })).toBe('SERVICE');
    expect(resolvePayoutCategory({ vendorType: 'GENERAL', productTypes: ['DIGITAL', 'COURSE'] })).toBe('DIGITAL');
    expect(resolvePayoutCategory({ vendorType: 'GENERAL', productTypes: ['SERVICE'] })).toBe('SERVICE');
    expect(resolvePayoutCategory({ vendorType: 'GENERAL', productTypes: ['PHYSICAL'] })).toBe('PHYSICAL');
    expect(resolvePayoutCategory({})).toBe('PHYSICAL');
  });

  it('maps legacy settlement categories onto the four payout categories', () => {
    expect(payoutCategoryFromVendorCategory('FOOD')).toBe('FOOD');
    expect(payoutCategoryFromVendorCategory('DIGITAL')).toBe('DIGITAL');
    expect(payoutCategoryFromVendorCategory('SERVICE')).toBe('SERVICE');
    expect(payoutCategoryFromVendorCategory('GENERAL', 'COURSE')).toBe('DIGITAL');
    expect(payoutCategoryFromVendorCategory('GENERAL', 'PHYSICAL')).toBe('PHYSICAL');
  });
});

describe('pay/skip/review decisions', () => {
  const base = {
    policy,
    category: 'PHYSICAL' as const,
    status: 'ELIGIBLE',
    netAmount: 8_100,
    dueAt: new Date('2026-10-10T00:00:00.000Z'),
    now: new Date('2026-10-10T00:00:01.000Z'),
    providerAvailable: true,
    transfersInFlight: 0,
    confirmedTransferCount: 0,
  };

  it('pays only when due, funded, above the minimum and provider-ready', () => {
    expect(decidePayout(base).action).toBe('PAY');
  });

  it('never pays a settlement that already has a confirmed transfer', () => {
    expect(decidePayout({ ...base, confirmedTransferCount: 1 }).action).toBe('SKIP');
    expect(decidePayout({ ...base, status: 'COMPLETED' }).action).toBe('SKIP');
    expect(decidePayout({ ...base, status: 'CANCELLED' }).action).toBe('SKIP');
  });

  it('waits for the due instant, a provider, and the minimum amount', () => {
    expect(decidePayout({ ...base, dueAt: new Date('2026-10-20T00:00:00.000Z') }).action).toBe('WAIT');
    expect(decidePayout({ ...base, dueAt: null }).action).toBe('WAIT');
    expect(decidePayout({ ...base, providerAvailable: false }).action).toBe('WAIT');
    expect(decidePayout({ ...base, netAmount: 50 }).action).toBe('WAIT');
    expect(decidePayout({ ...base, transfersInFlight: 1 }).action).toBe('WAIT');
    expect(decidePayout({ ...base, holdCode: 'DISPUTE' }).action).toBe('WAIT');
  });

  it('escalates to a human instead of paying when a limit is breached', () => {
    expect(decidePayout({ ...base, netAmount: 900_000, policy: { ...policy, max_payout_amount: 500_000 } }).action).toBe('REVIEW');
    expect(decidePayout({ ...base, netAmount: 900_000, policy: { ...policy, manual_review_above: 500_000 } }).action).toBe('REVIEW');
    expect(decidePayout({ ...base, status: 'REQUIRES_REVIEW' }).action).toBe('REVIEW');
  });

  it('respects the master switch and per-category switches', () => {
    expect(decidePayout({ ...base, policy: { ...policy, enabled: false } }).action).toBe('SKIP');
    expect(decidePayout({ ...base, policy: { ...policy, mode: 'OFF' } }).action).toBe('SKIP');
    const foodOff: VendorPayoutPolicy = { ...policy, categories: { ...policy.categories, FOOD: { ...policy.categories.FOOD, enabled: false } } };
    expect(decidePayout({ ...base, policy: foodOff, category: 'FOOD' }).action).toBe('SKIP');
  });

  it('backs off exponentially and gives up at the configured attempt cap', () => {
    const now = new Date('2026-10-10T00:00:00.000Z');
    const first = payoutRetryAt(policy, 0, now);
    expect(first.canRetry).toBe(true);
    expect(first.nextRetryAt!.getTime() - now.getTime()).toBe(60 * 60 * 1000);
    const third = payoutRetryAt(policy, 2, now);
    expect(third.nextRetryAt!.getTime() - now.getTime()).toBe(4 * 60 * 60 * 1000);
    const exhausted = payoutRetryAt(policy, 3, now);
    expect(exhausted.canRetry).toBe(false);
    expect(exhausted.nextRetryAt).toBeNull();
  });
});

describe('verified payout triggers', () => {
  const paidAt = new Date('2026-10-01T09:00:00.000Z');
  const base: TriggerEvidenceInput = {
    category: 'PHYSICAL',
    trigger: 'DELIVERED_AND_COMPLETED',
    orderStatus: 'PAID',
    orderPaidAt: paidAt,
    history: [],
  };

  it('refuses an unpaid order', () => {
    const result = resolveVerifiedPayoutTrigger({ ...base, orderStatus: 'PENDING' });
    expect(result.verified).toBe(false);
    expect(result.reasons.join(' ')).toContain('not verified');
  });

  it('refuses when there is no verified payment instant', () => {
    expect(resolveVerifiedPayoutTrigger({ ...base, orderStatus: 'PAID', orderPaidAt: null }).verified).toBe(false);
  });

  it('digital payouts start at the verified payment', () => {
    const result = resolveVerifiedPayoutTrigger({ category: 'DIGITAL', trigger: 'PAYMENT_CONFIRMED', orderStatus: 'PAID', orderPaidAt: paidAt });
    expect(result.verified).toBe(true);
    expect(result.triggerAt).toEqual(paidAt);
    expect(result.triggerType).toBe('PAYMENT_CONFIRMED');
  });

  it('physical payouts need BOTH delivery and completion, and start at the later one', () => {
    const deliveredAt = new Date('2026-10-03T10:00:00.000Z');
    const completedAt = new Date('2026-10-04T12:00:00.000Z');
    const deliveredOnly = resolveVerifiedPayoutTrigger({
      ...base,
      orderStatus: 'DELIVERED',
      orderDeliveredAt: deliveredAt,
      history: [{ status: 'DELIVERED', changedBy: 7, changedByRole: 'ADMIN', createdAt: deliveredAt }],
    });
    expect(deliveredOnly.verified).toBe(false);
    expect(deliveredOnly.reasons.join(' ')).toContain('completion');

    const complete = resolveVerifiedPayoutTrigger({
      ...base,
      orderStatus: 'COMPLETED',
      orderDeliveredAt: deliveredAt,
      history: [
        { status: 'DELIVERED', changedBy: 7, changedByRole: 'ADMIN', createdAt: deliveredAt },
        { status: 'COMPLETED', changedBy: 3, changedByRole: 'CUSTOMER', createdAt: completedAt },
      ],
    });
    expect(complete.verified).toBe(true);
    expect(complete.deliveryVerifiedAt).toEqual(deliveredAt);
    expect(complete.completionVerifiedAt).toEqual(completedAt);
    expect(complete.triggerAt).toEqual(completedAt);
  });

  it('a vendor self-reported delivery is not proof', () => {
    const at = new Date('2026-10-03T10:00:00.000Z');
    const result = resolveVerifiedPayoutTrigger({
      ...base,
      orderStatus: 'COMPLETED',
      orderDeliveredAt: at,
      history: [
        { status: 'DELIVERED', changedBy: 4, changedByRole: 'VENDOR', createdAt: at },
        { status: 'COMPLETED', changedBy: 3, changedByRole: 'CUSTOMER', createdAt: at },
      ],
    });
    expect(result.verified).toBe(false);
    expect(result.deliveryVerifiedAt).toBeNull();
    expect(result.reasons.join(' ')).toContain('delivery is not verified');
  });

  it('accepts a tracking/shipment delivery and a kitchen delivery', () => {
    const at = new Date('2026-10-03T10:00:00.000Z');
    const shipment = resolveVerifiedPayoutTrigger({
      ...base,
      orderStatus: 'COMPLETED',
      shipment: { status: 'DELIVERED', deliveredAt: at },
      history: [{ status: 'COMPLETED', changedBy: 3, changedByRole: 'CUSTOMER', createdAt: at }],
    });
    expect(shipment.verified).toBe(true);
    expect(shipment.source).toBe('SHIPMENT_DELIVERY');

    const kitchen = resolveVerifiedPayoutTrigger({
      category: 'FOOD',
      trigger: 'DELIVERED_AND_COMPLETED',
      orderStatus: 'COMPLETED',
      orderPaidAt: paidAt,
      kitchenOrder: { status: 'DELIVERED', deliveredAt: at },
      history: [{ status: 'COMPLETED', changedBy: 3, changedByRole: 'CUSTOMER', createdAt: at }],
    });
    expect(kitchen.verified).toBe(true);
    expect(kitchen.triggerAt).toEqual(at);
    expect(kitchen.source).toBe('KITCHEN_DELIVERY');
  });

  it('service payouts require an authorised completion — a vendor claim is not enough', () => {
    const at = new Date('2026-10-05T10:00:00.000Z');
    const vendorClaim = resolveVerifiedPayoutTrigger({
      category: 'SERVICE',
      trigger: 'SERVICE_COMPLETED',
      orderStatus: 'COMPLETED',
      orderPaidAt: paidAt,
      history: [{ status: 'COMPLETED', changedBy: 4, changedByRole: 'VENDOR', createdAt: at }],
    });
    expect(vendorClaim.verified).toBe(false);

    const customer = resolveVerifiedPayoutTrigger({
      category: 'SERVICE',
      trigger: 'SERVICE_COMPLETED',
      orderStatus: 'COMPLETED',
      orderPaidAt: paidAt,
      history: [{ status: 'COMPLETED', changedBy: 3, changedByRole: 'CUSTOMER', createdAt: at }],
    });
    expect(customer.verified).toBe(true);
    expect(customer.triggerAt).toEqual(at);

    const adminResolved = resolveVerifiedPayoutTrigger({
      category: 'SERVICE',
      trigger: 'SERVICE_COMPLETED',
      orderStatus: 'COMPLETED',
      orderPaidAt: paidAt,
      history: [],
      confirmations: [{ kind: 'COMPLETION', role: 'ADMIN', createdAt: at }],
    });
    expect(adminResolved.verified).toBe(true);
    expect(adminResolved.source).toBe('CUSTOMER_CONFIRMATION');
  });

  it('never backdates a verified delivery to an earlier self-reported delivered_at', () => {
    const selfReported = new Date('2026-10-03T09:00:00.000Z');
    const confirmed = new Date('2026-10-03T18:00:00.000Z');
    const completed = new Date('2026-10-04T08:00:00.000Z');
    const result = resolveVerifiedPayoutTrigger({
      ...base,
      orderStatus: 'COMPLETED',
      orderDeliveredAt: selfReported,
      history: [{ status: 'COMPLETED', changedBy: 3, changedByRole: 'CUSTOMER', createdAt: completed }],
      confirmations: [{ kind: 'DELIVERY', role: 'CUSTOMER', createdAt: confirmed }],
    });
    expect(result.verified).toBe(true);
    expect(result.deliveryVerifiedAt).toEqual(confirmed);
    expect(result.triggerAt).toEqual(completed);
  });
});
