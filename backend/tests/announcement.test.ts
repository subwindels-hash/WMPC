import { describe, it, expect } from 'vitest';
import { announcementTenantContext, deriveStatus, isCritical, normalizeChannels, normalizeLocations, PRIORITY_RANK } from '../src/services/announcement.service.js';

describe('Announcement Bar system', () => {
  it('derives lifecycle from schedule', () => {
    const now = new Date('2026-08-15T12:00:00Z');
    expect(deriveStatus({ startAt: new Date('2026-08-14T00:00:00Z'), endAt: new Date('2026-08-20T00:00:00Z') }, now)).toBe('ACTIVE');
    expect(deriveStatus({ startAt: new Date('2026-08-16T00:00:00Z') }, now)).toBe('SCHEDULED');
    expect(deriveStatus({ endAt: new Date('2026-08-10T00:00:00Z') }, now)).toBe('EXPIRED');
    expect(deriveStatus({ status: 'PAUSED' }, now)).toBe('PAUSED');
    expect(deriveStatus({ status: 'DRAFT' }, now)).toBe('DRAFT');
  });

  it('protects critical and security priority', () => {
    expect(isCritical('EMERGENCY_SYSTEM', 'PROMOTIONAL')).toBe(true);
    expect(isCritical('INFORMATIONAL', 'SECURITY')).toBe(true);
    expect(isCritical('PROMOTIONAL', 'VENDOR_PROMOTION')).toBe(false);
    expect(PRIORITY_RANK.CRITICAL_SYSTEM).toBeGreaterThan(PRIORITY_RANK.PROMOTIONAL);
  });

  it('attributes interaction writes to the owning/user tenant context', () => {
    expect(announcementTenantContext(72, 18)).toMatchObject({ tenantId: 72, userId: 18, platformRole: null });
    expect(announcementTenantContext(null, null)).toMatchObject({ tenantId: null, userId: null, platformRole: 'SUPER_ADMIN' });
  });

  it('normalizes locations and channels without duplicates', () => {
    expect(normalizeChannels(['in_app', 'IN_APP', 'email'])).toEqual(['IN_APP', 'EMAIL']);
    expect(normalizeLocations(['homepage', 'checkout'])).toEqual(['HOMEPAGE', 'CHECKOUT']);
    expect(normalizeChannels()).toEqual(['IN_APP']);
  });
});
