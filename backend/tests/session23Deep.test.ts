import { describe, it, expect } from 'vitest';
import { computeListingInstallSettlement, revenueShare, listingApproval, licenseCompliant } from '../src/services/aiAgentMarketplace.service.js';
import { computeAppInstallBilling } from '../src/services/appStore.service.js';
import { settlementRun, reviewVerdict, moderationDecision } from '../src/services/marketplaceGovernance.service.js';
import { approvalEligible, backwardCompatibility } from '../src/services/futureReadyStandards.service.js';

// ============================================================
// Session 23 — Deep Audit repair tests (Steps 241–260)
// Pure helpers only, no DB. Locks the marketplace money-math
// contracts (agent marketplace revenue share + governance
// settlement split) and the reserved-standards approval gate
// after the S23 tracker audit.
// ============================================================

describe('agent marketplace: revenue share + approval (Step 247)', () => {
  it('revenueShare splits gross between platform and publisher', () => {
    const r = revenueShare({ price: 1000, installs: 10 }, 15);
    expect(r.gross).toBe(10000);
    expect(r.platform).toBe(1500);
    expect(r.publisher).toBe(8500);
    expect(r.platform + r.publisher).toBe(r.gross);
    const paid = computeListingInstallSettlement(250, 1000, 20);
    expect(paid.requiresPayment).toBe(true);
    expect(paid.sufficient).toBe(true);
    expect(paid.remainingBalance).toBe(750);
    expect(paid.split.publisher).toBe(200);
    expect(computeAppInstallBilling(500, 300).sufficient).toBe(false);
  });

  it('listingApproval requires APPROVED status + permissions', () => {
    expect(listingApproval({ status: 'APPROVED', permissions: ['read:orders'], price: 100 }).approved).toBe(true);
    expect(listingApproval({ status: 'PENDING', permissions: [], price: 0 }).approved).toBe(false);
  });

  it('licenseCompliant matches against the allowed list (case-insensitive license)', () => {
    expect(licenseCompliant('MIT', ['mit', 'apache'])).toBe(true);
    expect(licenseCompliant('mit', ['mit', 'apache'])).toBe(true);
    expect(licenseCompliant('GPL', ['mit'])).toBe(false);
  });
});

describe('marketplace governance: settlement + review (Step 250)', () => {
  it('settlementRun computes platform vs publisher totals', () => {
    const r = settlementRun([{ price: 100, installs: 5 }, { price: 200, installs: 2 }], 10);
    expect(r.gross).toBe(900);
    expect(r.platform).toBe(90);
    expect(r.publishers).toBe(810);
  });

  it('reviewVerdict fails on critical, escalates on many high findings', () => {
    expect(reviewVerdict([{ severity: 'low' }, { severity: 'low' }]).verdict).toBe('PASSED');
    expect(reviewVerdict([{ severity: 'critical' }]).verdict).toBe('FAILED');
    expect(reviewVerdict([{ severity: 'high' }, { severity: 'high' }, { severity: 'high' }]).verdict).toBe('ESCALATED');
  });

  it('moderationDecision escalates with report volume + severity', () => {
    expect(moderationDecision(0, 'low')).toBe('APPROVE');
    expect(moderationDecision(1, 'low')).toBe('WARN');
    expect(moderationDecision(3, 'low')).toBe('REMOVE');
    expect(moderationDecision(10, 'high')).toBe('BAN');
  });
});

describe('reserved standards: governance approval gate (Steps 251–260)', () => {
  it('approvalEligible requires RESERVED + gates met + no legal hold', () => {
    expect(approvalEligible('RESERVED', true, null).eligible).toBe(true);
    expect(approvalEligible('RESERVED', false, null).eligible).toBe(false);
    expect(approvalEligible('APPROVED', true, null).eligible).toBe(false);
    expect(approvalEligible('RESERVED', true, 'legal review pending').eligible).toBe(false);
  });

  it('backwardCompatibility flags touches on shared systems (must reuse)', () => {
    const ok = backwardCompatibility({ domain: 'tokenization', touchesExisting: ['new_thing'] });
    expect(ok.compatible).toBe(true);
    const flagged = backwardCompatibility({ domain: 'tokenization', touchesExisting: ['wallet'] });
    expect(flagged.compatible).toBe(false);
    expect(flagged.riskNotes[0]).toMatch(/reuse existing wallet/);
  });
});
