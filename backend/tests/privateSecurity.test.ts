import { describe, expect, it } from 'vitest';
import {
  SECURITY_SERVICE_TYPES,
  assignmentTransitionAllowed,
  canSeeExactLocation,
  cancellationDecision,
  completionReleaseAllowed,
  evaluateHireRequestPolicy,
  evaluateSecurityEligibility,
  isSecurityServiceType,
  requiredDocumentTypes,
  validateQuoteAmounts,
  verificationLapsed,
  type SecurityDocumentLike,
  type SecurityPolicyLike,
  type SecurityVerificationLike,
} from '../src/services/privateSecurity.service.js';

/**
 * Private Security Hire — pure gate tests.
 *
 * The regulated rules are deterministic and fail closed; these tests pin
 * them without a database. End-to-end DB behaviour lives in
 * privateSecurityDb.test.ts.
 */

const NOW = new Date('2026-10-25T12:00:00.000Z');
const FUTURE = new Date('2027-06-01T00:00:00.000Z');
const PAST = new Date('2026-01-01T00:00:00.000Z');

const ENABLED_POLICY: SecurityPolicyLike = {
  country_code: 'NG',
  is_enabled: true,
  enabled_service_types: ['event-security', 'residential-security', 'personal-protection'],
  prohibited_service_types: [],
  allow_individual_providers: false,
  armed_services_enabled: false,
  require_business_registration: true,
  require_operating_licence: true,
  require_insurance: true,
  require_guard_licences: true,
  required_document_types: [],
  max_personnel_per_request: 100,
  cancellation_free_hours: 48,
};

function approvedDoc(type: string, expiresAt: Date | null = FUTURE): SecurityDocumentLike {
  return { document_type: type, status: 'APPROVED', expires_at: expiresAt };
}

const ALL_DOCS: SecurityDocumentLike[] = [
  approvedDoc('OWNER_ID', null),
  approvedDoc('BUSINESS_REGISTRATION', null),
  approvedDoc('OPERATING_LICENCE'),
  approvedDoc('INSURANCE'),
  approvedDoc('GUARD_LICENCE'),
  approvedDoc('PERSONNEL_ID', null),
];

const APPROVED: SecurityVerificationLike = {
  status: 'APPROVED',
  provider_kind: 'COMPANY',
  country_code: 'NG',
  approved_service_types: ['event-security', 'residential-security'],
  coverage_countries: ['NG'],
  licence_expires_at: FUTURE,
  insurance_expires_at: FUTURE,
  next_reverification_at: FUTURE,
  armed_authorised: false,
};

describe('security service taxonomy', () => {
  it('covers the ten mandated service types with unique slugs', () => {
    expect(SECURITY_SERVICE_TYPES).toHaveLength(10);
    const slugs = SECURITY_SERVICE_TYPES.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of [
      'personal-protection', 'event-security', 'residential-security', 'commercial-security',
      'executive-protection', 'construction-site-security', 'retail-facility-security',
      'security-patrol', 'temporary-staffing', 'security-consultancy',
    ]) {
      expect(isSecurityServiceType(slug)).toBe(true);
    }
    expect(isSecurityServiceType('armed-escort')).toBe(false);
    expect(isSecurityServiceType(null)).toBe(false);
  });
});

describe('requiredDocumentTypes', () => {
  it('always requires owner identity plus the policy-driven evidence', () => {
    expect(requiredDocumentTypes(ENABLED_POLICY, { providerKind: 'COMPANY' })).toEqual(
      expect.arrayContaining(['OWNER_ID', 'BUSINESS_REGISTRATION', 'OPERATING_LICENCE', 'INSURANCE', 'GUARD_LICENCE', 'PERSONNEL_ID']),
    );
    expect(requiredDocumentTypes(ENABLED_POLICY, { providerKind: 'INDIVIDUAL' })).not.toContain('BUSINESS_REGISTRATION');
    expect(requiredDocumentTypes(ENABLED_POLICY, { providerKind: 'COMPANY', armed: true })).toContain('FIREARMS_AUTHORISATION');
  });
});

describe('evaluateSecurityEligibility (provider trading gate)', () => {
  const base = { policy: ENABLED_POLICY, verification: APPROVED, documents: ALL_DOCS, serviceType: 'event-security', countryCode: 'NG', at: NOW };

  it('allows an approved provider with valid documents in a launched country', () => {
    expect(evaluateSecurityEligibility(base)).toEqual({ allowed: true, reasons: [] });
  });

  it('fails closed when there is no country policy at all', () => {
    const decision = evaluateSecurityEligibility({ ...base, policy: null });
    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toContain('POLICY_MISSING');
  });

  it('fails closed when the country is not launched', () => {
    const decision = evaluateSecurityEligibility({ ...base, policy: { ...ENABLED_POLICY, is_enabled: false } });
    expect(decision.reasons).toContain('COUNTRY_NOT_ENABLED');
  });

  it('blocks service types the country has not enabled or has prohibited', () => {
    expect(evaluateSecurityEligibility({ ...base, serviceType: 'security-patrol' }).reasons)
      .toContain('SERVICE_TYPE_NOT_ENABLED_IN_COUNTRY');
    const prohibited = evaluateSecurityEligibility({
      ...base,
      policy: { ...ENABLED_POLICY, prohibited_service_types: ['event-security'] },
    });
    expect(prohibited.reasons).toContain('SERVICE_TYPE_PROHIBITED_IN_COUNTRY');
  });

  it('never displays unverified vendors as tradable providers', () => {
    for (const status of ['NOT_APPLIED', 'PENDING', 'UNDER_REVIEW', 'REJECTED', 'SUSPENDED', 'EXPIRED', 'REVOKED']) {
      const decision = evaluateSecurityEligibility({ ...base, verification: { ...APPROVED, status } });
      expect(decision.allowed).toBe(false);
      expect(decision.reasons).toContain(`PROVIDER_${status}`);
    }
    expect(evaluateSecurityEligibility({ ...base, verification: null }).reasons).toContain('PROVIDER_NOT_VERIFIED');
  });

  it('blocks expired licence, insurance and overdue re-verification', () => {
    expect(evaluateSecurityEligibility({ ...base, verification: { ...APPROVED, licence_expires_at: PAST } }).reasons)
      .toContain('LICENCE_EXPIRED');
    expect(evaluateSecurityEligibility({ ...base, verification: { ...APPROVED, insurance_expires_at: PAST } }).reasons)
      .toContain('INSURANCE_EXPIRED');
    expect(evaluateSecurityEligibility({ ...base, verification: { ...APPROVED, next_reverification_at: PAST } }).reasons)
      .toContain('REVERIFICATION_OVERDUE');
    expect(evaluateSecurityEligibility({ ...base, verification: { ...APPROVED, licence_expires_at: null } }).reasons)
      .toContain('LICENCE_EXPIRY_MISSING');
  });

  it('blocks types the provider was not approved for', () => {
    const decision = evaluateSecurityEligibility({ ...base, serviceType: 'personal-protection' });
    expect(decision.reasons).toContain('SERVICE_TYPE_NOT_APPROVED_FOR_PROVIDER');
  });

  it('blocks missing or expired evidence documents', () => {
    const withoutLicence = ALL_DOCS.filter((d) => d.document_type !== 'OPERATING_LICENCE');
    expect(evaluateSecurityEligibility({ ...base, documents: withoutLicence }).reasons)
      .toContain('MISSING_DOCUMENT:OPERATING_LICENCE');
    const expiredGuard = ALL_DOCS.map((d) => (d.document_type === 'GUARD_LICENCE' ? approvedDoc('GUARD_LICENCE', PAST) : d));
    expect(evaluateSecurityEligibility({ ...base, documents: expiredGuard }).reasons)
      .toContain('MISSING_DOCUMENT:GUARD_LICENCE');
    const pendingOnly = ALL_DOCS.map((d) => ({ ...d, status: 'PENDING' }));
    expect(evaluateSecurityEligibility({ ...base, documents: pendingOnly }).allowed).toBe(false);
  });

  it('blocks individual providers unless the country allows them', () => {
    const individual = { ...APPROVED, provider_kind: 'INDIVIDUAL' };
    expect(evaluateSecurityEligibility({ ...base, verification: individual }).reasons)
      .toContain('INDIVIDUAL_PROVIDERS_NOT_ALLOWED');
    const allowed = evaluateSecurityEligibility({
      ...base,
      verification: individual,
      policy: { ...ENABLED_POLICY, allow_individual_providers: true },
    });
    expect(allowed.allowed).toBe(true);
  });

  it('keeps armed services off unless country, provider and firearms evidence all allow', () => {
    expect(evaluateSecurityEligibility({ ...base, armed: true }).reasons).toContain('ARMED_NOT_ENABLED_IN_COUNTRY');
    const armedPolicy = { ...ENABLED_POLICY, armed_services_enabled: true };
    expect(evaluateSecurityEligibility({ ...base, policy: armedPolicy, armed: true }).reasons)
      .toEqual(expect.arrayContaining(['ARMED_NOT_AUTHORISED_FOR_PROVIDER', 'MISSING_DOCUMENT:FIREARMS_AUTHORISATION']));
    const fullyArmed = evaluateSecurityEligibility({
      ...base,
      policy: armedPolicy,
      armed: true,
      verification: { ...APPROVED, armed_authorised: true },
      documents: [...ALL_DOCS, approvedDoc('FIREARMS_AUTHORISATION')],
    });
    expect(fullyArmed).toEqual({ allowed: true, reasons: [] });
  });
});

describe('evaluateHireRequestPolicy (customer gate)', () => {
  const base = {
    policy: ENABLED_POLICY,
    serviceType: 'event-security',
    countryCode: 'NG',
    personnelCount: 4,
    startsAt: new Date('2026-11-01T09:00:00.000Z'),
    endsAt: new Date('2026-11-01T17:00:00.000Z'),
    at: NOW,
  };

  it('allows a well-formed request in a launched country', () => {
    expect(evaluateHireRequestPolicy(base)).toEqual({ allowed: true, reasons: [] });
  });

  it('fails closed without a launched country', () => {
    expect(evaluateHireRequestPolicy({ ...base, policy: null }).reasons).toContain('POLICY_MISSING');
    expect(evaluateHireRequestPolicy({ ...base, policy: { ...ENABLED_POLICY, is_enabled: false } }).reasons)
      .toContain('COUNTRY_NOT_ENABLED');
  });

  it('rejects armed requests where armed services are not enabled', () => {
    expect(evaluateHireRequestPolicy({ ...base, armed: true }).reasons).toContain('ARMED_NOT_ENABLED_IN_COUNTRY');
  });

  it('rejects bad schedules and oversized personnel counts', () => {
    expect(evaluateHireRequestPolicy({ ...base, endsAt: base.startsAt }).reasons).toContain('END_NOT_AFTER_START');
    expect(evaluateHireRequestPolicy({ ...base, startsAt: PAST }).reasons).toContain('START_IN_PAST');
    expect(evaluateHireRequestPolicy({ ...base, personnelCount: 101 }).reasons).toContain('PERSONNEL_ABOVE_MAXIMUM');
    expect(evaluateHireRequestPolicy({ ...base, personnelCount: 0 }).reasons).toContain('PERSONNEL_INVALID');
  });
});

describe('validateQuoteAmounts', () => {
  it('accepts a sound quote and rejects deposit > total or dead validity', () => {
    expect(validateQuoteAmounts({ totalPrice: 100000, depositAmount: 30000, personnelCount: 4, at: NOW }).allowed).toBe(true);
    expect(validateQuoteAmounts({ totalPrice: 100000, depositAmount: 100001, personnelCount: 4, at: NOW }).reasons)
      .toContain('DEPOSIT_EXCEEDS_TOTAL');
    expect(validateQuoteAmounts({ totalPrice: 0, personnelCount: 1, at: NOW }).reasons).toContain('TOTAL_PRICE_INVALID');
    expect(validateQuoteAmounts({ totalPrice: 5000, personnelCount: 1, validUntil: PAST, at: NOW }).reasons)
      .toContain('QUOTE_VALIDITY_IN_PAST');
  });
});

describe('canSeeExactLocation (privacy rule)', () => {
  const base = { customerId: 10, acceptedVendorId: 20, assignmentStatus: 'CONFIRMED' };

  it('allows the customer and administrators', () => {
    expect(canSeeExactLocation({ ...base, viewerId: 10 })).toBe(true);
    expect(canSeeExactLocation({ ...base, viewerId: 99, viewerRole: 'ADMIN' })).toBe(true);
    expect(canSeeExactLocation({ ...base, viewerId: 99, viewerRole: 'SUPER_ADMIN' })).toBe(true);
  });

  it('allows only the accepted provider, only while the assignment is active', () => {
    expect(canSeeExactLocation({ ...base, viewerId: 20 })).toBe(true);
    expect(canSeeExactLocation({ ...base, viewerId: 20, assignmentStatus: 'COMPLETED' })).toBe(false);
    expect(canSeeExactLocation({ ...base, viewerId: 20, assignmentStatus: 'CANCELLED' })).toBe(false);
    expect(canSeeExactLocation({ ...base, viewerId: 20, assignmentStatus: null })).toBe(false);
  });

  it('never allows quoting strangers or anonymous viewers', () => {
    expect(canSeeExactLocation({ ...base, viewerId: 30 })).toBe(false);
    expect(canSeeExactLocation({ ...base, viewerId: null })).toBe(false);
    expect(canSeeExactLocation({ ...base, viewerId: undefined })).toBe(false);
  });
});

describe('assignment state machine + completion gate', () => {
  it('a provider claim can never complete an assignment', () => {
    expect(assignmentTransitionAllowed('IN_PROGRESS', 'COMPLETION_CLAIMED', 'VENDOR')).toBe(true);
    expect(assignmentTransitionAllowed('COMPLETION_CLAIMED', 'COMPLETED', 'VENDOR')).toBe(false);
    expect(assignmentTransitionAllowed('IN_PROGRESS', 'COMPLETED', 'VENDOR')).toBe(false);
    expect(assignmentTransitionAllowed('COMPLETION_CLAIMED', 'COMPLETED', 'CUSTOMER')).toBe(true);
    expect(assignmentTransitionAllowed('COMPLETION_CLAIMED', 'COMPLETED', 'ADMIN')).toBe(true);
  });

  it('completion release requires a paid, undisputed assignment confirmed by customer/admin', () => {
    const ok = completionReleaseAllowed({
      assignmentStatus: 'COMPLETION_CLAIMED', orderStatus: 'PAID', disputeStatus: null,
      actorId: 10, actorRole: 'CUSTOMER', customerId: 10, vendorId: 20,
    });
    expect(ok).toEqual({ allowed: true, reasons: [] });

    const vendorAttempt = completionReleaseAllowed({
      assignmentStatus: 'COMPLETION_CLAIMED', orderStatus: 'PAID', disputeStatus: null,
      actorId: 20, actorRole: 'VENDOR', customerId: 10, vendorId: 20,
    });
    expect(vendorAttempt.reasons).toContain('VENDOR_CANNOT_CONFIRM_OWN_COMPLETION');

    const disputed = completionReleaseAllowed({
      assignmentStatus: 'COMPLETION_CLAIMED', orderStatus: 'PAID', disputeStatus: 'OPEN',
      actorId: 10, actorRole: 'CUSTOMER', customerId: 10, vendorId: 20,
    });
    expect(disputed.reasons).toContain('DISPUTE_OPEN');

    const unpaid = completionReleaseAllowed({
      assignmentStatus: 'IN_PROGRESS', orderStatus: 'PENDING', disputeStatus: null,
      actorId: 10, actorRole: 'CUSTOMER', customerId: 10, vendorId: 20,
    });
    expect(unpaid.reasons).toContain('ORDER_NOT_PAID:PENDING');
  });
});

describe('cancellationDecision', () => {
  const startsAt = new Date('2026-11-10T09:00:00.000Z');

  it('cancels unpaid assignments without moving money', () => {
    expect(cancellationDecision({
      assignmentStatus: 'PENDING_PAYMENT', orderStatus: 'PENDING', actorRelation: 'CUSTOMER',
      startsAt, freeHours: 48, hasEscrow: false, at: NOW,
    }).action).toBe('CANCEL_UNPAID');
  });

  it('refunds in full inside the free window, for vendor bail-outs and admins', () => {
    expect(cancellationDecision({
      assignmentStatus: 'CONFIRMED', orderStatus: 'PAID', actorRelation: 'CUSTOMER',
      startsAt, freeHours: 48, hasEscrow: true, at: NOW,
    }).action).toBe('REFUND_FULL');
    expect(cancellationDecision({
      assignmentStatus: 'CONFIRMED', orderStatus: 'PAID', actorRelation: 'VENDOR',
      startsAt, freeHours: 48, hasEscrow: true, at: new Date('2026-11-10T08:00:00.000Z'),
    }).action).toBe('REFUND_FULL');
  });

  it('routes late or started cancellations to review instead of moving money', () => {
    expect(cancellationDecision({
      assignmentStatus: 'CONFIRMED', orderStatus: 'PAID', actorRelation: 'CUSTOMER',
      startsAt, freeHours: 48, hasEscrow: true, at: new Date('2026-11-09T12:00:00.000Z'),
    })).toEqual({ action: 'REQUIRES_REVIEW', reasons: ['OUTSIDE_FREE_CANCELLATION_WINDOW'] });
    expect(cancellationDecision({
      assignmentStatus: 'IN_PROGRESS', orderStatus: 'PAID', actorRelation: 'CUSTOMER',
      startsAt, freeHours: 48, hasEscrow: true, at: NOW,
    }).action).toBe('REQUIRES_REVIEW');
    expect(cancellationDecision({
      assignmentStatus: 'CONFIRMED', orderStatus: 'PAID', actorRelation: 'CUSTOMER',
      startsAt, freeHours: 48, hasEscrow: false, at: NOW,
    })).toEqual({ action: 'REQUIRES_REVIEW', reasons: ['ESCROW_NOT_FOUND'] });
  });

  it('refuses terminal assignments and strangers', () => {
    expect(cancellationDecision({
      assignmentStatus: 'COMPLETED', orderStatus: 'COMPLETED', actorRelation: 'CUSTOMER',
      startsAt, freeHours: 48, hasEscrow: true, at: NOW,
    }).action).toBe('NOT_ALLOWED');
    expect(cancellationDecision({
      assignmentStatus: 'CONFIRMED', orderStatus: 'PAID', actorRelation: 'OTHER',
      startsAt, freeHours: 48, hasEscrow: true, at: NOW,
    }).action).toBe('NOT_ALLOWED');
  });
});

describe('verificationLapsed', () => {
  it('detects lapsed approved verifications only', () => {
    expect(verificationLapsed(APPROVED, NOW)).toBe(false);
    expect(verificationLapsed({ ...APPROVED, licence_expires_at: PAST }, NOW)).toBe(true);
    expect(verificationLapsed({ ...APPROVED, insurance_expires_at: PAST }, NOW)).toBe(true);
    expect(verificationLapsed({ ...APPROVED, status: 'PENDING', licence_expires_at: PAST }, NOW)).toBe(false);
  });
});
