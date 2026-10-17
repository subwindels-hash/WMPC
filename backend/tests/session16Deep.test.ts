import { describe, it, expect } from 'vitest';
import { buildSsoRedirectUrl, canTransitionElevation, elevationEffective, verifySsoCallbackState } from '../src/services/enterpriseIAM.service.js';

// ============================================================
// Session 16 Deep Batch 2 — repair tests (Step 146 IAM elevation)
// Pure helpers only, no DB. Covers the temporary privilege-elevation
// state machine + effectiveness window that were previously dead
// (the TemporaryElevation table had zero usage).
// ============================================================

describe('IAM: temporary elevation state machine (Deep Batch 2)', () => {
  it('allows PENDING → APPROVED/REJECTED/EXPIRED', () => {
    expect(canTransitionElevation('PENDING', 'APPROVED')).toBe(true);
    expect(canTransitionElevation('PENDING', 'REJECTED')).toBe(true);
    expect(canTransitionElevation('PENDING', 'EXPIRED')).toBe(true);
  });

  it('allows only APPROVED → EXPIRED, and terminal states stay terminal', () => {
    expect(canTransitionElevation('APPROVED', 'EXPIRED')).toBe(true);
    expect(canTransitionElevation('APPROVED', 'PENDING')).toBe(false);
    expect(canTransitionElevation('REJECTED', 'APPROVED')).toBe(false);
    expect(canTransitionElevation('EXPIRED', 'APPROVED')).toBe(false);
    expect(canTransitionElevation('EXPIRED', 'REJECTED')).toBe(false);
  });
});

describe('IAM: elevation effectiveness window (Deep Batch 2)', () => {
  const now = new Date('2026-08-09T12:00:00Z');

  it('is effective only while APPROVED and not past expiry', () => {
    expect(elevationEffective('APPROVED', new Date('2026-08-10T00:00:00Z'), now)).toBe(true);
    expect(elevationEffective('APPROVED', new Date('2026-08-01T00:00:00Z'), now)).toBe(false);
    expect(elevationEffective('PENDING', new Date('2026-08-10T00:00:00Z'), now)).toBe(false);
    expect(elevationEffective('REJECTED', new Date('2026-08-10T00:00:00Z'), now)).toBe(false);
    expect(elevationEffective('EXPIRED', new Date('2026-08-10T00:00:00Z'), now)).toBe(false);
  });

  it('treats a null expiry as effective-until-revoked', () => {
    expect(elevationEffective('APPROVED', null, now)).toBe(true);
  });

  it('treats exact-expiry as expired (boundary)', () => {
    expect(elevationEffective('APPROVED', now, now)).toBe(false);
    const url = buildSsoRedirectUrl(
      { provider: 'okta', client_id: 'wmpc-client', redirect_url: 'https://wmpc.windels.com/api/v1/enterprise/sso/okta/callback', scopes: ['openid', 'email'] },
      'state-123',
      'nonce-456',
    );
    expect(url).toContain('https://sso.okta.com/oauth2/v1/authorize');
    expect(url).toContain('state=state-123');
    expect(verifySsoCallbackState('state-123', 'state-123', 1000, 600_000, 5000).valid).toBe(true);
    expect(verifySsoCallbackState('state-123', 'wrong', 1000, 600_000, 5000).reason).toBe('STATE_MISMATCH');
  });
});
