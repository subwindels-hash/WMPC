import { describe, it, expect } from 'vitest';
import { ONBOARDING_STATUSES, onboardingProgress, sandboxProductionState, keysRotated } from '../src/services/giftCardPlatform.service.js';

// Session 25 Part XXII Batch 2 — Step 290 v4.8 merchant onboarding helpers (no DB)

describe('Step 290 merchant onboarding (v4.8 expansion)', () => {
  it('ONBOARDING_STATUSES lifecycle', () => {
    expect(ONBOARDING_STATUSES).toEqual(['PENDING_DOCS', 'SANDBOX', 'PRODUCTION', 'REJECTED']);
  });
  it('onboardingProgress maps status → pct + next', () => {
    expect(onboardingProgress('PENDING_DOCS')).toEqual({ pct: 10, next: 'SANDBOX', complete: false });
    expect(onboardingProgress('SANDBOX')).toEqual({ pct: 55, next: 'PRODUCTION', complete: false });
    expect(onboardingProgress('PRODUCTION')).toEqual({ pct: 100, next: null, complete: true });
    expect(onboardingProgress('REJECTED')).toEqual({ pct: 25, next: null, complete: false });
    expect(onboardingProgress('BOGUS').next).toBe('PENDING_DOCS');
  });
  it('sandboxProductionState enforces separation', () => {
    expect(sandboxProductionState('PENDING_DOCS', null, null)).toEqual({ environment: 'NONE', note: expect.stringContaining('no keys') });
    expect(sandboxProductionState('SANDBOX', 'sb_x', null)).toEqual({ environment: 'SANDBOX', note: expect.stringContaining('sandbox') });
    expect(sandboxProductionState('PRODUCTION', null, 'pk_x')).toEqual({ environment: 'PRODUCTION', note: expect.stringContaining('settlement') });
    expect(sandboxProductionState('PRODUCTION', 'sb_x', 'pk_x').environment).toBe('BOTH');
  });
  it('keysRotated rotation due + days left', () => {
    expect(keysRotated(null, 90)).toEqual({ due: true, daysLeft: 0 });
    expect(keysRotated(new Date(Date.now() - 100 * 86400000).toISOString(), 90).due).toBe(true);
    const soon = keysRotated(new Date().toISOString(), 90);
    expect(soon.due).toBe(false);
    expect(soon.daysLeft).toBe(90);
  });
});
