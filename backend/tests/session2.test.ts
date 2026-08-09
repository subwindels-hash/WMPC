import { describe, it, expect } from 'vitest';

// ============================================================
// Session 2 Deep Batch 2 — pure-helper tests (no DB).
// Guards every repaired financial invariant:
// wallet atomic math, escrow/order state machines, fraud scoring,
// gift-card abuse + fake-vendor verdicts, reconciliation drift.
// ============================================================

import {
  toAmount,
  availableBalanceOf,
  assertPositiveAmount,
  assertSufficientFunds,
  ledgerReferenceFor,
  ledgerNet,
  reconciliationReport,
} from '../src/services/wallet.service.js';
import {
  ESCROW_ACTIONS,
  escrowActionAllowed,
  ESCROW_PAID_ORDER_STATES,
  orderPaidForEscrow,
} from '../src/services/escrow.service.js';
import {
  ORDER_TRANSITIONS,
  orderTransitionAllowed,
  newOrderNumber,
} from '../src/services/order.service.js';
import {
  scoreFromSignals,
  alertTypeFor,
  giftCardAbuseVerdict,
  fakeVendorVerdict,
} from '../src/services/fraud.service.js';

// ---- Wallet money math (Steps 8–9) ----

describe('wallet money math', () => {
  it('rounds to kobo precision (2dp, float-safe)', () => {
    expect(toAmount(0.1 + 0.2)).toBe(0.3);
    expect(toAmount(10000.005)).toBe(10000.01);
    expect(availableBalanceOf(50000, 15000)).toBe(35000);
  });

  it('rejects non-positive amounts', () => {
    expect(() => assertPositiveAmount(0)).toThrowError(/positive/);
    expect(() => assertPositiveAmount(-100)).toThrowError(/positive/);
    expect(() => assertPositiveAmount(Number.NaN)).toThrowError(/positive/);
    expect(() => assertPositiveAmount(100)).not.toThrow();
  });

  it('enforces sufficient AVAILABLE funds (frozen excluded)', () => {
    expect(() => assertSufficientFunds(35000, 35000)).not.toThrow();
    expect(() => assertSufficientFunds(35000, 35001)).toThrowError(/Insufficient/);
  });

  it('generates unique-prefixed idempotency references', () => {
    const a = ledgerReferenceFor('FUND');
    const b = ledgerReferenceFor('FUND');
    expect(a).toMatch(/^FUND-[0-9A-F]{16}$/);
    expect(b).toMatch(/^FUND-[0-9A-F]{16}$/);
    expect(a).not.toBe(b);
  });
});

// ---- Ledger + reconciliation (Steps 8–9) ----

describe('ledger + reconciliation', () => {
  const entries = [
    { type: 'CREDIT', amount: 10000, status: 'COMPLETED' },
    { type: 'DEBIT', amount: 4000, status: 'COMPLETED' },
    { type: 'CREDIT', amount: 2500, status: 'COMPLETED' },
    { type: 'DEBIT', amount: 999, status: 'PENDING' }, // excluded
  ];

  it('computes ledger net over COMPLETED entries only', () => {
    expect(ledgerNet(entries)).toBe(8500);
    expect(ledgerNet([])).toBe(0);
  });

  it('balanced when recorded total (balance + escrow hold) equals Σ ledger', () => {
    const r = reconciliationReport({ ledgerNet: 8500, recordedBalance: 6000, recordedPending: 2500 });
    expect(r).toEqual({ computedTotal: 8500, recordedTotal: 8500, drift: 0, balanced: true });
  });

  it('reports drift — never silently "fixes" it', () => {
    const r = reconciliationReport({ ledgerNet: 8500, recordedBalance: 7000, recordedPending: 2500 });
    expect(r.balanced).toBe(false);
    expect(r.drift).toBe(1000);
    // negative drift direction
    expect(reconciliationReport({ ledgerNet: 8500, recordedBalance: 4000, recordedPending: 2500 }).drift).toBe(-2000);
  });
});

// ---- Escrow state machine (Steps 6–7) ----

describe('escrow state machine', () => {
  it('release only from HELD/PARTIALLY_RELEASED (never RELEASED/REFUNDED/FROZEN)', () => {
    expect(escrowActionAllowed('release', 'HELD')).toBe(true);
    expect(escrowActionAllowed('release', 'PARTIALLY_RELEASED')).toBe(true);
    expect(escrowActionAllowed('release', 'RELEASED')).toBe(false);
    expect(escrowActionAllowed('release', 'REFUNDED')).toBe(false);
    expect(escrowActionAllowed('release', 'FROZEN')).toBe(false); // frozen must be unfrozen first (Deep Batch 2 recovery path)
  });

  it('refund allowed incl. FROZEN (customer protection); terminal states blocked', () => {
    expect(escrowActionAllowed('refund', 'FROZEN')).toBe(true);
    expect(escrowActionAllowed('refund', 'HELD')).toBe(true);
    expect(escrowActionAllowed('refund', 'RELEASED')).toBe(false);
    expect(escrowActionAllowed('refund', 'REFUNDED')).toBe(false); // double-refund structurally impossible
  });

  it('freeze only from HELD; unfreeze only from FROZEN', () => {
    expect(escrowActionAllowed('freeze', 'HELD')).toBe(true);
    expect(escrowActionAllowed('freeze', 'RELEASED')).toBe(false);
    expect(escrowActionAllowed('unfreeze', 'FROZEN')).toBe(true);
    expect(escrowActionAllowed('unfreeze', 'HELD')).toBe(false);
    expect(ESCROW_ACTIONS.unfreeze).toEqual(['FROZEN']);
  });

  it('escrow hold requires a proven-paid order (paid precondition)', () => {
    for (const s of ESCROW_PAID_ORDER_STATES) expect(orderPaidForEscrow(s)).toBe(true);
    expect(orderPaidForEscrow('PENDING')).toBe(false);
    expect(orderPaidForEscrow('CANCELLED')).toBe(false);
    expect(orderPaidForEscrow('REFUNDED')).toBe(false);
  });
});

// ---- Order state machine + identity (Step 6 settlement logic) ----

describe('order state machine + numbering', () => {
  it('enforces the documented lifecycle incl. terminal states', () => {
    expect(orderTransitionAllowed('PENDING', 'PAID')).toBe(true);
    expect(orderTransitionAllowed('PAID', 'PROCESSING')).toBe(true);
    expect(orderTransitionAllowed('SHIPPED', 'DELIVERED')).toBe(true);
    expect(orderTransitionAllowed('DELIVERED', 'COMPLETED')).toBe(true);
    expect(orderTransitionAllowed('COMPLETED', 'REFUNDED')).toBe(true);
    // illegal jumps
    expect(orderTransitionAllowed('PENDING', 'DELIVERED')).toBe(false);
    expect(orderTransitionAllowed('COMPLETED', 'PROCESSING')).toBe(false);
    expect(orderTransitionAllowed('REFUNDED', 'PAID')).toBe(false);
    expect(orderTransitionAllowed('CANCELLED', 'PAID')).toBe(false);
    expect(ORDER_TRANSITIONS.CANCELLED).toBeUndefined(); // terminal: no outgoing edges
  });

  it('order numbers are high-entropy and well-formed', () => {
    const a = newOrderNumber();
    const b = newOrderNumber();
    expect(a).toMatch(/^WMPC-\d{8}-[0-9A-F]{6}$/);
    expect(a).not.toBe(b);
  });
});

// ---- Fraud scoring (Step 10) ----

describe('fraud scoring', () => {
  it('multi-account (same device) scores and caps at 40', () => {
    const r = scoreFromSignals({ sameDeviceUsers: 5, sameIpUsers: 0, alertsLast24h: 0, accountAgeDays: 30, previousConfirmedAlerts: 0 });
    expect(r.score).toBe(40);
    expect(r.riskFactors[0]).toContain('Same device');
  });

  it('shared IP requires >2 accounts and caps at 30', () => {
    expect(scoreFromSignals({ sameDeviceUsers: 0, sameIpUsers: 2, alertsLast24h: 0, accountAgeDays: 30, previousConfirmedAlerts: 0 }).score).toBe(0);
    expect(scoreFromSignals({ sameDeviceUsers: 0, sameIpUsers: 5, alertsLast24h: 0, accountAgeDays: 30, previousConfirmedAlerts: 0 }).score).toBe(30);
  });

  it('new accounts and high-value transactions add risk; total caps at 100', () => {
    const r = scoreFromSignals({
      sameDeviceUsers: 5, sameIpUsers: 5, alertsLast24h: 5,
      amount: 600000, accountAgeDays: 0.5, previousConfirmedAlerts: 4,
    });
    expect(r.score).toBe(100); // 40+30+20+15+20+30 → capped
    expect(r.riskFactors.join(' ')).toContain('High-value');
    expect(r.riskFactors.join(' ')).toContain('less than 1 day');
  });

  it('clean account scores zero', () => {
    expect(scoreFromSignals({ sameDeviceUsers: 0, sameIpUsers: 0, alertsLast24h: 0, accountAgeDays: 90, previousConfirmedAlerts: 0 }).score).toBe(0);
  });

  it('maps risk factors to the right alert type (priority order)', () => {
    expect(alertTypeFor(['Same device used by 2 other account(s)'])).toBe('MULTI_ACCOUNT');
    expect(alertTypeFor(['IP shared by 4 other account(s)'])).toBe('HIGH_RISK_IP');
    expect(alertTypeFor(['High-value transaction (₦>500,000)'])).toBe('SUSPICIOUS_TRANSACTION');
    expect(alertTypeFor(['Account less than 1 day old'])).toBe('UNUSUAL_PATTERN');
  });
});

// ---- Gift-card abuse detection (Step 10) ----

describe('gift card abuse verdict', () => {
  it('flags card-guessing (many failed redemptions)', () => {
    const v = giftCardAbuseVerdict({ redemptionsInWindow: 2, failedInWindow: 4, totalAmountInWindow: 5000 });
    expect(v.abusive).toBe(true);
    expect(v.factors.join(' ')).toContain('failed gift-card redemptions');
    expect(v.severity).toBeGreaterThanOrEqual(40);
  });

  it('flags redemption velocity and extreme value', () => {
    expect(giftCardAbuseVerdict({ redemptionsInWindow: 6, failedInWindow: 0, totalAmountInWindow: 1000 }).abusive).toBe(true);
    expect(giftCardAbuseVerdict({ redemptionsInWindow: 2, failedInWindow: 0, totalAmountInWindow: 2500000 }).abusive).toBe(true);
  });

  it('passes normal usage', () => {
    const v = giftCardAbuseVerdict({ redemptionsInWindow: 2, failedInWindow: 1, totalAmountInWindow: 25000 });
    expect(v.abusive).toBe(false);
    expect(v.severity).toBe(0);
  });
});

// ---- Fake vendor detection (Step 10) ----

describe('fake vendor verdict', () => {
  it('flags new unverified vendor with sudden GMV spike', () => {
    const v = fakeVendorVerdict({
      accountAgeDays: 5, isVerified: false, paidOrdersInWindow: 20, gmvInWindow: 3000000,
      hasLogo: false, hasDescription: false,
    });
    expect(v.suspicious).toBe(true);
    expect(v.severity).toBeGreaterThanOrEqual(50);
    expect(v.factors.join(' ')).toContain('GMV');
  });

  it('does not flag established verified vendors', () => {
    expect(fakeVendorVerdict({
      accountAgeDays: 200, isVerified: true, paidOrdersInWindow: 300, gmvInWindow: 50000000,
      hasLogo: true, hasDescription: true,
    }).suspicious).toBe(false);
  });

  it('does not flag new vendors with modest activity (false-positive guard)', () => {
    expect(fakeVendorVerdict({
      accountAgeDays: 3, isVerified: false, paidOrdersInWindow: 2, gmvInWindow: 40000,
      hasLogo: true, hasDescription: true,
    }).suspicious).toBe(false);
  });
});
