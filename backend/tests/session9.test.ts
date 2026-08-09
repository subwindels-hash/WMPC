import { describe, it, expect } from 'vitest';
import { licenseClaimable, downloadAllowed } from '../src/services/digitalProduct.service.js';
import { revenueEligible } from '../src/services/creatorAnalytics.service.js';
import { clampProgress } from '../src/services/courseProgress.service.js';
import { isValidStep, progressPct } from '../src/services/creatorOnboarding.service.js';

// ============================================================
// Session 9 — Deep Batch 2 repair tests (Steps 101–110)
// Pure helpers only, no DB. Covers the digital-access money/access
// decision tables introduced by the repairs: license-key claimability,
// download-cap admission, creator-revenue eligibility, plus the
// existing course-progress and onboarding pure contracts.
// ============================================================

describe('digital: license key claimability (Deep Batch 2)', () => {
  it('only AVAILABLE keys can be claimed for assignment', () => {
    expect(licenseClaimable('AVAILABLE')).toBe(true);
    expect(licenseClaimable('ASSIGNED')).toBe(false);
    expect(licenseClaimable('REVOKED')).toBe(false);
  });
});

describe('digital: download cap admission (Deep Batch 2)', () => {
  it('allows downloads under the cap and rejects at/over it', () => {
    expect(downloadAllowed(0, 1)).toBe(true);
    expect(downloadAllowed(1, 1)).toBe(false);
    expect(downloadAllowed(5, 5)).toBe(false);
    expect(downloadAllowed(9, 10)).toBe(true);
  });

  it('treats a null cap as unlimited', () => {
    expect(downloadAllowed(0, null)).toBe(true);
    expect(downloadAllowed(100000, null)).toBe(true);
  });
});

describe('creator analytics: revenue eligibility (Deep Batch 2)', () => {
  it('counts paid/progressing/delivered/completed orders', () => {
    expect(revenueEligible('PENDING')).toBe(true);
    expect(revenueEligible('PAID')).toBe(true);
    expect(revenueEligible('PROCESSING')).toBe(true);
    expect(revenueEligible('SHIPPED')).toBe(true);
    expect(revenueEligible('DELIVERED')).toBe(true);
    expect(revenueEligible('COMPLETED')).toBe(true);
  });

  it('excludes cancelled and refunded orders', () => {
    expect(revenueEligible('CANCELLED')).toBe(false);
    expect(revenueEligible('REFUNDED')).toBe(false);
  });
});

describe('course progress: clamp contract (re-verified)', () => {
  it('clamps to 0–100 and rounds', () => {
    expect(clampProgress(150)).toBe(100);
    expect(clampProgress(-5)).toBe(0);
    expect(clampProgress(42.4)).toBe(42);
    expect(clampProgress(99.6)).toBe(100);
    expect(clampProgress(NaN)).toBe(0);
  });
});

describe('creator onboarding: step machine (re-verified)', () => {
  it('accepts exactly the four documented steps', () => {
    expect(['profile', 'store', 'payment', 'product'].every((s) => isValidStep(s))).toBe(true);
    expect(isValidStep('checkout')).toBe(false);
    expect(isValidStep('')).toBe(false);
  });

  it('progress percent is 25% per completed step', () => {
    expect(progressPct([])).toBe(0);
    expect(progressPct(['profile'])).toBe(25);
    expect(progressPct(['profile', 'store', 'payment', 'product'])).toBe(100);
  });
});
