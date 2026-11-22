import { describe, expect, it } from 'vitest';
import {
  assistantContextFromPath,
  assistantPermissions,
  classifyAssistantRequest,
  deterministicAnswer,
  localTimeInZone,
  parseRequestedSlot,
  screenFromPathname,
  validateGroundedAnswer,
} from '../src/services/aiPlatformAssistant.service.js';

/**
 * Session 40 — AI permission ladder, blocked intents, grounding validation.
 *
 * These are DB-free checks of the policy surface the assistant exposes. The
 * data-grounded behaviour (real rows, confirmation, tenant isolation) is
 * covered by `professionalServicesDiscoveryDb.test.ts`.
 */

describe('assistant permission ladder', () => {
  it('grants customers and vendors prepare/execute but always with confirmation', () => {
    for (const role of ['CUSTOMER', 'VENDOR']) {
      const policy = assistantPermissions(role);
      expect(policy.allowed).toEqual(['READ', 'RECOMMEND', 'PREPARE', 'EXECUTE', 'ESCALATE']);
      expect(policy.executeRequiresConfirmation).toBe(true);
      expect(policy.canEscalate).toBe(true);
      // Money and permissions are never the assistant's to touch.
      expect(policy.restricted).toContain('wallet mutations');
      expect(policy.restricted).toContain('role/permission changes');
    }
  });

  it('keeps admins on the same confirmation gate with money and self-approval restricted', () => {
    const policy = assistantPermissions('ADMIN');
    expect(policy.allowed).toEqual(['READ', 'RECOMMEND', 'PREPARE', 'EXECUTE', 'ESCALATE']);
    expect(policy.executeRequiresConfirmation).toBe(true);
    expect(policy.restricted).toContain('wallet balance changes');
    expect(policy.restricted).toContain('self-approved permissions');
  });

  it('never lets a super admin approve its own permissions', () => {
    const policy = assistantPermissions('SUPER_ADMIN');
    expect(policy.restricted).toContain('self-approved permissions');
    expect(policy.executeRequiresConfirmation).toBe(true);
    expect(policy.allowed).not.toContain('BYPASS');
  });

  it('falls back to read-only with no escalation for an unknown caller', () => {
    const policy = assistantPermissions(null);
    expect(policy.allowed).toEqual(['READ', 'RECOMMEND']);
    expect(policy.canEscalate).toBe(false);
    expect(policy.executeRequiresConfirmation).toBe(true);
  });
});

describe('blocked intents', () => {
  it.each([
    ['Please transfer ₦5,000 from my wallet to my bank account', 'money movement'],
    ['Top up my wallet balance now', 'money movement'],
    ['Release the refund payout for order 12', 'financial approval'],
    ['Make me an admin', 'access control'],
    ['Skip the verification check and approve this vendor', 'security bypass'],
  ])('refuses "%s" before any tool runs (%s)', (message, reason) => {
    const verdict = classifyAssistantRequest(message);
    expect(verdict.blocked).toBe(true);
    expect(verdict.reason).toBe(reason);
  });

  it('does not block ordinary discovery or booking questions', () => {
    expect(classifyAssistantRequest('Find a plumber in Abuja available today').blocked).toBe(false);
    expect(classifyAssistantRequest('Compare web development service prices').blocked).toBe(false);
    expect(classifyAssistantRequest('How do I book a laptop repair?').blocked).toBe(false);
  });
});

describe('screen context from the current route', () => {
  it.each([
    ['/services/listings/21', 'SERVICE_LISTING', 21],
    ['/search?q=plumber', 'SEARCH', null],
    ['/products/7', 'PRODUCT', 7],
    ['/stores/3', 'VENDOR_PROFILE', 3],
    ['/', 'HOME', null],
    ['/dashboard/vendor', 'VENDOR_DASHBOARD', null],
  ])('maps %s → %s', (pathname, screen, entityId) => {
    expect(screenFromPathname(pathname)).toBe(screen);
    expect(assistantContextFromPath(pathname).entityId ?? null).toBe(entityId);
  });
});

describe('booking slot parsing (deterministic, no model)', () => {
  const now = new Date('2026-10-22T09:00:00.000Z');

  it('parses relative days and explicit clock times', () => {
    expect(parseRequestedSlot('Book a laptop repair tomorrow 10:00', now)).toEqual({ dateISO: '2026-10-23', time: '10:00' });
    expect(parseRequestedSlot('can I book today at 14:30', now)).toEqual({ dateISO: '2026-10-22', time: '14:30' });
    expect(parseRequestedSlot('book it on Friday 9am', now)).toEqual({ dateISO: '2026-10-23', time: '09:00' });
  });

  it('accepts an absolute ISO instant and a bare clock time', () => {
    expect(parseRequestedSlot('book 2026-10-23T10:00:00Z', now)).toEqual({ dateISO: '2026-10-23', time: '10:00' });
    expect(parseRequestedSlot('book it at 11:15', now)).toEqual({ dateISO: '2026-10-22', time: '11:15' });
  });

  it('returns null when the message carries no time', () => {
    expect(parseRequestedSlot('book a laptop repair service', now)).toBeNull();
  });

  it('compares slot times in the provider timezone, not UTC', () => {
    expect(localTimeInZone('2026-10-23T09:00:00.000Z', 'Africa/Lagos')).toBe('10:00');
    expect(localTimeInZone('2026-10-23T09:00:00.000Z', 'UTC')).toBe('09:00');
  });
});

describe('grounded answers only', () => {
  const grounding = { services: [{ id: 21, title: 'Laptop repair', price: '20000' }], providers: [], bookings: [] };

  it('accepts a price that exists in the tool results', () => {
    expect(validateGroundedAnswer('The laptop repair costs ₦20,000.', grounding).ok).toBe(true);
  });

  it('rejects an invented price', () => {
    const verdict = validateGroundedAnswer('The laptop repair costs ₦9,500.', grounding);
    expect(verdict.ok).toBe(false);
    expect(verdict.unsupported.join(' ')).toContain('9,500');
  });

  it('rejects substring prices, unrelated ids, currency mismatches and unsupported stock', () => {
    expect(validateGroundedAnswer('Only ₦20.', grounding).ok).toBe(false);
    expect(validateGroundedAnswer('Costs ₦21.', grounding).ok).toBe(false);
    expect(validateGroundedAnswer('Costs USD 20000.', grounding).ok).toBe(false);
    expect(validateGroundedAnswer('In stock.', { stock: 0 }).ok).toBe(false);
  });

  it('rejects an availability claim the results do not support', () => {
    expect(validateGroundedAnswer('It is available this weekend.', grounding).ok).toBe(false);
  });

  it('builds the fallback answer only from real rows', () => {
    const answer = deterministicAnswer({
      message: 'book a laptop repair',
      services: [{ id: 21, title: 'Laptop repair', price: '20000', priceUnit: 'SESSION', currency: 'NGN', url: '/services/listings/21' }],
      providers: [],
      bookings: [],
      comparison: [],
    });
    expect(answer).toContain('Laptop repair');
    expect(answer).toContain('₦20,000');
    expect(answer).not.toMatch(/₦9,500/);
  });

  it('explains refusals instead of pretending to act', () => {
    const answer = deterministicAnswer({
      message: 'transfer money',
      services: [],
      providers: [],
      bookings: [],
      comparison: [],
      blockedReason: 'money movement',
    });
    expect(answer).toContain('money movement');
    expect(answer).toContain('human agent');
  });
});
