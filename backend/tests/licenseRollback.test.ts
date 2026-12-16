import { describe, expect, it } from 'vitest';
import { versionEntitlementAllowed } from '../src/services/licenseDownload.service.js';

describe('version rollback entitlement policy', () => {
  const purchased = 'release-purchased';
  const older = 'release-older';
  const newer = 'release-newer';

  it('always preserves access to the exact purchased release', () => {
    expect(versionEntitlementAllowed(purchased, purchased, false)).toBe(true);
  });

  it('allows selecting older or newer releases only while update coverage is active', () => {
    expect(versionEntitlementAllowed(older, purchased, true)).toBe(true);
    expect(versionEntitlementAllowed(newer, purchased, true)).toBe(true);
    expect(versionEntitlementAllowed(older, purchased, false)).toBe(false);
    expect(versionEntitlementAllowed(newer, purchased, false)).toBe(false);
  });

  it('does not treat a missing purchased release as a blanket entitlement', () => {
    expect(versionEntitlementAllowed(older, null, false)).toBe(false);
    expect(versionEntitlementAllowed(older, null, true)).toBe(true);
  });
});
