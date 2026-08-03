import { describe, it, expect } from 'vitest';
import { generateLicenseKey } from '../src/services/digitalProduct.service.js';
import { ONBOARDING_STEPS, isValidStep, progressPct } from '../src/services/creatorOnboarding.service.js';
import { clampProgress } from '../src/services/courseProgress.service.js';

describe('digital products: license key generation', () => {
  it('produces a WMPC-prefixed key with 4 hex segments', () => {
    const key = generateLicenseKey();
    expect(key).toMatch(/^WMPC-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  });

  it('is (practically) unique across many generations', () => {
    const set = new Set<string>();
    for (let i = 0; i < 500; i++) set.add(generateLicenseKey());
    expect(set.size).toBeGreaterThan(490);
  });

  it('honours a custom prefix', () => {
    expect(generateLicenseKey('ACME')).toMatch(/^ACME-/);
  });
});

describe('creator onboarding: steps + progress', () => {
  it('defines the four wizard steps in order', () => {
    expect(ONBOARDING_STEPS).toEqual(['profile', 'store', 'payment', 'product']);
  });

  it('validates step names', () => {
    expect(isValidStep('profile')).toBe(true);
    expect(isValidStep('bogus')).toBe(false);
  });

  it('progressPct is 0 for none, 25/50/75/100 by completed count', () => {
    expect(progressPct([])).toBe(0);
    expect(progressPct(['profile'])).toBe(25);
    expect(progressPct(['profile', 'store'])).toBe(50);
    expect(progressPct(['profile', 'store', 'payment'])).toBe(75);
    expect(progressPct(['profile', 'store', 'payment', 'product'])).toBe(100);
  });

  it('progressPct ignores invalid step names', () => {
    expect(progressPct(['profile', 'nope'])).toBe(25);
  });
});

describe('course progress: clamping', () => {
  it('clamps to 0–100 and rounds', () => {
    expect(clampProgress(-10)).toBe(0);
    expect(clampProgress(0)).toBe(0);
    expect(clampProgress(42.7)).toBe(43);
    expect(clampProgress(100)).toBe(100);
    expect(clampProgress(150)).toBe(100);
    expect(clampProgress(NaN)).toBe(0);
  });
});
