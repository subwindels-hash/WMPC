// ============================================================
// WMPC — Session 39 unit tests for gift-card redemption & instant-withdrawal
// policy maths. No database: these are the rules that decide how much money a
// customer may move, so they are tested in isolation as well as end-to-end.
// ============================================================

import { describe, expect, it } from 'vitest';
import {
  computeWithdrawalFee,
  defaultGiftCardPolicy,
  describeWithdrawalPolicy,
  exceedsAmount,
  gatewayBlockers,
  getInstantWithdrawalReleaseGate,
  giftCardPolicyWith,
  isBrandRegionSupported,
  normalizeGiftCardPolicy,
} from '../src/services/giftCardTrading/giftCardPolicy.service.js';
import { withdrawalStatusExplanation } from '../src/services/giftCardTrading/withdrawal.service.js';

describe('gift card & instant withdrawal policy', () => {
  it('defaults are conservative: no fee, no invented limits, nothing paused', () => {
    const policy = defaultGiftCardPolicy();
    expect(policy.fee_type).toBe('FLAT');
    expect(policy.fee_flat_ngn).toBe(0);
    expect(policy.fee_percent).toBe(0);
    expect(policy.paused_globally).toBe(false);
    expect(policy.review_threshold_ngn).toBeNull();
    expect(policy.settlement_hold_minutes).toBe(0);
    expect(policy.payout_gateways).toEqual(['PAYSTACK', 'FLUTTERWAVE']);
    expect(computeWithdrawalFee(policy, '10000.00')).toEqual({
      feeNgn: '0.00',
      totalDebitNgn: '10000.00',
      feeBearer: 'CUSTOMER',
    });
  });

  it('normalisation is fail-closed and drops unknown/invalid values', () => {
    const policy = normalizeGiftCardPolicy({
      min_withdrawal_ngn: 'not-a-number',
      max_withdrawal_ngn: 50,
      fee_type: 'SOMETHING_ELSE',
      fee_percent: 500,
      payout_gateways: ['paystack', 'NOT_A_GATEWAY'],
      paused_gateways: ['PARTNER_BANK'],
      review_threshold_ngn: -10,
      settlement_hold_minutes: -5,
      hacker_field: 'ignored',
    });
    expect(policy.min_withdrawal_ngn).toBe(100);
    // max below min is pulled up to min rather than making every request fail
    expect(policy.max_withdrawal_ngn).toBe(100);
    expect(policy.fee_type).toBe('FLAT');
    expect(policy.fee_percent).toBe(100);
    expect(policy.payout_gateways).toEqual(['PAYSTACK']);
    expect(policy.paused_gateways).toEqual([]);
    expect(policy.review_threshold_ngn).toBeNull();
    expect(policy.settlement_hold_minutes).toBe(0);
    expect('hacker_field' in policy).toBe(false);
  });

  it('fees are exact: flat, percent, min/max caps and platform-borne fees', () => {
    expect(computeWithdrawalFee(giftCardPolicyWith({ fee_type: 'FLAT', fee_flat_ngn: 100 }), '5000.00').feeNgn).toBe('100.00');
    expect(computeWithdrawalFee(giftCardPolicyWith({ fee_type: 'PERCENT', fee_percent: 1.5 }), '10000.00').feeNgn).toBe('150.00');
    // 0.25% of 1234.56 = 3.0864 -> 3.09 (half-up in exact minor units)
    expect(computeWithdrawalFee(giftCardPolicyWith({ fee_type: 'PERCENT', fee_percent: 0.25 }), '1234.56').feeNgn).toBe('3.09');
    expect(computeWithdrawalFee(giftCardPolicyWith({ fee_type: 'PERCENT', fee_percent: 1, fee_min_ngn: 100 }), '5000.00').feeNgn).toBe('100.00');
    expect(computeWithdrawalFee(giftCardPolicyWith({ fee_type: 'PERCENT', fee_percent: 10, fee_max_ngn: 250 }), '10000.00').feeNgn).toBe('250.00');
    expect(computeWithdrawalFee(giftCardPolicyWith({ fee_type: 'NONE', fee_flat_ngn: 500 }), '5000.00').feeNgn).toBe('0.00');
    expect(computeWithdrawalFee(giftCardPolicyWith({ fee_type: 'FLAT', fee_flat_ngn: 100, fee_bearer: 'PLATFORM' }), '5000.00')).toEqual({
      feeNgn: '100.00',
      totalDebitNgn: '5000.00',
      feeBearer: 'PLATFORM',
    });
    // A fee that would consume the whole principal is refused, not rounded away.
    expect(() => computeWithdrawalFee(giftCardPolicyWith({ fee_type: 'FLAT', fee_flat_ngn: 100 }), '100.00'))
      .toThrowError(/not smaller than/i);
  });

  it('brand/region allowlists and limits behave predictably', () => {
    const open = giftCardPolicyWith({});
    expect(isBrandRegionSupported(open, { brand: 'Steam', country: 'US' })).toBe(true);
    const restricted = giftCardPolicyWith({ allowed_brands: ['steam'], allowed_countries: ['NG'] });
    expect(isBrandRegionSupported(restricted, { brand: 'Steam', country: 'US' })).toBe(false);
    expect(isBrandRegionSupported(restricted, { brand: 'STEAM', country: 'NG' })).toBe(true);
    expect(exceedsAmount('1000.00', 1000)).toBe(false);
    expect(exceedsAmount('1000.01', 1000)).toBe(true);
    expect(exceedsAmount('999999.00', null)).toBe(false);
  });

  it('the live-withdrawal release gate needs a deliberate deployment switch AND approval id', () => {
    expect(getInstantWithdrawalReleaseGate({}).enabled).toBe(false);
    expect(getInstantWithdrawalReleaseGate({ WMPC_INSTANT_WITHDRAWALS_ENABLED: 'true' }).enabled).toBe(false);
    expect(getInstantWithdrawalReleaseGate({ WMPC_INSTANT_WITHDRAWALS_ENABLED: 'true', WMPC_INSTANT_WITHDRAWALS_APPROVAL_ID: 'short' }).enabled).toBe(false);
    expect(getInstantWithdrawalReleaseGate({
      WMPC_INSTANT_WITHDRAWALS_ENABLED: 'true',
      WMPC_INSTANT_WITHDRAWALS_APPROVAL_ID: 'staging-signoff-2026-10-25',
    })).toEqual({ enabled: true, blockers: [] });
    // The trading gate is NOT a substitute: this one is independent.
    expect(getInstantWithdrawalReleaseGate({ WMPC_GIFT_CARD_TRADING_ENABLED: 'true' }).enabled).toBe(false);
  });

  it('pause and permission blockers are explicit', () => {
    const base = giftCardPolicyWith({});
    expect(gatewayBlockers(base, 'PAYSTACK')).toEqual([]);
    expect(gatewayBlockers(giftCardPolicyWith({ instant_withdrawals_enabled: false }), 'PAYSTACK')).toContain('INSTANT_WITHDRAWALS_DISABLED');
    expect(gatewayBlockers(giftCardPolicyWith({ paused_globally: true }), 'PAYSTACK')).toContain('WITHDRAWALS_PAUSED');
    expect(gatewayBlockers(giftCardPolicyWith({ paused_gateways: ['PAYSTACK'] }), 'PAYSTACK')).toContain('PAYOUT_PROVIDER_PAUSED');
    expect(gatewayBlockers(giftCardPolicyWith({ payout_gateways: ['FLUTTERWAVE'] }), 'PAYSTACK')).toContain('PAYOUT_PROVIDER_NOT_PERMITTED');
  });

  it('the customer-facing policy view contains limits, never secrets', () => {
    const view = describeWithdrawalPolicy(giftCardPolicyWith({
      fee_type: 'PERCENT',
      fee_percent: 1.5,
      min_withdrawal_ngn: 1000,
      max_withdrawal_ngn: 250000,
      settlement_hold_minutes: 15,
    }));
    expect(view.minWithdrawalNgn).toBe('1000.00');
    expect(view.maxWithdrawalNgn).toBe('250000.00');
    expect(view.feePercent).toBe(1.5);
    expect(view.settlementHoldMinutes).toBe(15);
    expect(JSON.stringify(view)).not.toMatch(/secret|apiKey|token/i);
  });

  it('status copy never claims completion before the provider confirms', () => {
    const pending = withdrawalStatusExplanation({
      status: 'PROCESSING',
      initiated_at: new Date(Date.now() - 10_000),
      policy_snapshot: { providerConfirmationTargetSeconds: 300 },
    });
    expect(pending.stage).toBe('PROCESSING');
    expect(pending.message).not.toMatch(/paid|completed/i);
    expect(pending.delayed).toBe(false);

    const delayed = withdrawalStatusExplanation({
      status: 'PROCESSING',
      initiated_at: new Date(Date.now() - 600_000),
      policy_snapshot: { providerConfirmationTargetSeconds: 300 },
    });
    expect(delayed.delayed).toBe(true);
    expect(delayed.message).toMatch(/not confirmed/i);

    const unknown = withdrawalStatusExplanation({ status: 'PENDING', provider_status: 'INITIATION_UNKNOWN' });
    expect(unknown.stage).toBe('PENDING');

    const review = withdrawalStatusExplanation({ status: 'PENDING', review_status: 'PENDING', review_reason: 'amount above the automatic limit' });
    expect(review.stage).toBe('RISK_REVIEW');
    expect(review.awaitingReview).toBe(true);

    const completed = withdrawalStatusExplanation({ status: 'COMPLETED', completed_at: new Date('2026-10-25T10:00:00Z') });
    expect(completed.stage).toBe('COMPLETED');
    expect(completed.message).toContain('2026-10-25T10:00:00.000Z');
  });
});
