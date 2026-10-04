import { describe, it, expect } from 'vitest';
import {
  planCheckoutPayment,
  availablePaymentMethods,
} from '../src/services/checkoutPaymentPlan.service.js';

// Customer Marketplace Experience §18/§19/§20/§22 — the money split.
// These are the invariants that make double-charging impossible.

describe('checkout payment plan: instrument split', () => {
  it('charges the provider in full when no gift card or wallet is used', () => {
    const plan = planCheckoutPayment({ orderTotal: 20000 });
    expect(plan.giftCardApplied).toBe(0);
    expect(plan.walletApplied).toBe(0);
    expect(plan.amountDue).toBe(20000);
    expect(plan.fullyCovered).toBe(false);
    expect(plan.breakdown).toEqual([{ instrument: 'PAYMENT_PROVIDER', amount: 20000 }]);
  });

  it('§20 worked example: ₦20,000 order with an ₦8,000 wallet leaves ₦12,000 due', () => {
    const plan = planCheckoutPayment({ orderTotal: 20000, walletAvailable: 8000, walletAutoDeduct: true });
    expect(plan.walletApplied).toBe(8000);
    expect(plan.amountDue).toBe(12000);
    expect(plan.walletRemaining).toBe(0);
    expect(plan.fullyCovered).toBe(false);
  });

  it('does not touch the wallet unless auto-deduct or an explicit choice says so', () => {
    const plan = planCheckoutPayment({ orderTotal: 20000, walletAvailable: 8000 });
    expect(plan.walletApplied).toBe(0);
    expect(plan.amountDue).toBe(20000);
    expect(plan.walletRemaining).toBe(8000);
  });

  it('honours an explicit per-order wallet choice even with auto-deduct off', () => {
    const plan = planCheckoutPayment({ orderTotal: 5000, walletAvailable: 5000, useWallet: true });
    expect(plan.walletApplied).toBe(5000);
    expect(plan.fullyCovered).toBe(true);
  });

  it('§18 applies the gift card before the wallet and before any provider', () => {
    const plan = planCheckoutPayment({
      orderTotal: 10000,
      giftCardAvailable: 3000,
      walletAvailable: 2000,
      walletAutoDeduct: true,
    });
    expect(plan.breakdown).toEqual([
      { instrument: 'GIFT_CARD', amount: 3000 },
      { instrument: 'WALLET', amount: 2000 },
      { instrument: 'PAYMENT_PROVIDER', amount: 5000 },
    ]);
  });

  it('§18 partial gift card: remaining payment method covers the rest', () => {
    const plan = planCheckoutPayment({ orderTotal: 10000, giftCardAvailable: 4000 });
    expect(plan.giftCardApplied).toBe(4000);
    expect(plan.amountDue).toBe(6000);
  });

  it('never over-applies an instrument beyond the order total (no double-charge)', () => {
    const plan = planCheckoutPayment({
      orderTotal: 1000,
      giftCardAvailable: 5000,
      walletAvailable: 5000,
      walletAutoDeduct: true,
    });
    expect(plan.giftCardApplied).toBe(1000);
    expect(plan.walletApplied).toBe(0);
    expect(plan.amountDue).toBe(0);
    expect(plan.fullyCovered).toBe(true);
    // Gift card keeps its unspent balance.
    expect(plan.giftCardRemaining).toBe(4000);
    expect(plan.walletRemaining).toBe(5000);
  });

  it('the parts always re-sum to exactly the order total', () => {
    for (const total of [0.01, 1, 99.99, 1234.56, 20000]) {
      const plan = planCheckoutPayment({
        orderTotal: total,
        giftCardAvailable: 33.33,
        walletAvailable: 11.11,
        walletAutoDeduct: true,
      });
      const summed = plan.breakdown.reduce((sum, part) => sum + part.amount, 0);
      expect(Math.round(summed * 100) / 100).toBe(Math.round(total * 100) / 100);
    }
  });

  it('treats negative balances as zero rather than crediting the customer', () => {
    const plan = planCheckoutPayment({ orderTotal: 500, walletAvailable: -100, walletAutoDeduct: true });
    expect(plan.walletApplied).toBe(0);
    expect(plan.amountDue).toBe(500);
  });
});

describe('checkout payment plan: available methods (§22/§41)', () => {
  const base = { configuredGateways: ['PAYSTACK', 'FLUTTERWAVE'], codEnabled: false, walletEnabled: true, giftCardEnabled: true };

  it('offers only configured providers — nothing is hard-coded', () => {
    const methods = availablePaymentMethods({ ...base, amountDue: 5000 });
    expect(methods).toContain('PAYSTACK');
    expect(methods).toContain('FLUTTERWAVE');
    expect(methods).not.toContain('STRIPE');
  });

  it('adds cash on delivery only when Super Admin enabled it', () => {
    expect(availablePaymentMethods({ ...base, amountDue: 5000 })).not.toContain('CASH_ON_DELIVERY');
    expect(availablePaymentMethods({ ...base, amountDue: 5000, codEnabled: true })).toContain('CASH_ON_DELIVERY');
  });

  it('omits wallet and gift card when those features are disabled', () => {
    const methods = availablePaymentMethods({ ...base, amountDue: 5000, walletEnabled: false, giftCardEnabled: false });
    expect(methods).not.toContain('WALLET');
    expect(methods).not.toContain('GIFT_CARD');
  });

  it('offers no provider at all when the order is already fully covered', () => {
    const methods = availablePaymentMethods({ ...base, amountDue: 0 });
    expect(methods).toEqual(['WALLET', 'GIFT_CARD']);
  });
});
