/**
 * Private Security Hire — regulated Professional Services category.
 *
 * Design constraints (deliberate, mirroring animalMarketplace + professional
 * services):
 *  • A security listing IS a catalogue product (product_type = SERVICE,
 *    tagged `private-security-hire`) with the usual service_products
 *    extension. Cart, checkout, orders, escrow, wallet, reviews, disputes,
 *    vendor settlement and payout are reused unchanged — no second
 *    marketplace, checkout or money engine.
 *  • FAIL CLOSED everywhere: no enabled per-country policy row, no trading.
 *    No APPROVED, unexpired provider verification, no listing / quote /
 *    booking. Armed services stay off unless a country's policy explicitly
 *    enables them AND the provider holds an approved firearms authorisation.
 *  • Verification is document-based manual review unless an administrator
 *    records an official-registry check; its limitations are stored and
 *    shown. Nothing here fabricates a licence check.
 *  • Money: accepting a quote creates ONE order through the existing
 *    createOrder() with the accepted quote row as the DB-authoritative price
 *    (the auction-winner precedent). Payment goes through the existing
 *    wallet/gateway checkout into escrow; vendor payout releases only via
 *    the existing customer/administrator completion confirmation
 *    (vendorPayout.confirmCompletion) — a provider completion CLAIM never
 *    completes an order or releases funds, and an open dispute blocks
 *    confirmation here as well as in the settlement engine.
 *  • Privacy: a request's exact service address is serialised only to the
 *    customer, an administrator, or the provider whose quote was accepted
 *    (while the assignment is active). Quoting providers see the coarse
 *    city/area only.
 */
import { Prisma } from '@prisma/client';
import {
  getServiceContext,
  withFreshTenantContext,
  withTenantContext,
  withTenantId,
  type RequestContext,
} from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { authIdentityContext } from './auth.service.js';
import { notify } from './notification.service.js';
import { createOrder, updateOrderStatus } from './order.service.js';
import { productVendorContext, resolveProductVendor } from './product.service.js';
import { assertFeatureEnabled } from './platformFeatureControl.service.js';
import { FEATURE_KEYS } from './platformFeatureControl.catalog.js';

/* ------------------------------------------------------------------ *
 * Constants (shared taxonomy — keep in sync with
 * frontend/src/lib/securityHire.ts and mobile serviceCategories)
 * ------------------------------------------------------------------ */

export const PRIVATE_SECURITY_CATEGORY_SLUG = 'private-security-hire';

export interface SecurityServiceTypeDef {
  slug: string;
  name: string;
  description: string;
}

export const SECURITY_SERVICE_TYPES: SecurityServiceTypeDef[] = [
  { slug: 'personal-protection', name: 'Personal protection', description: 'Licensed bodyguards and close-protection professionals.' },
  { slug: 'event-security', name: 'Event security', description: 'Security personnel for weddings, parties, conferences, concerts and other events.' },
  { slug: 'residential-security', name: 'Residential security', description: 'Guards for homes, estates and residential properties.' },
  { slug: 'commercial-security', name: 'Commercial security', description: 'Security personnel for offices, shops, warehouses and business premises.' },
  { slug: 'executive-protection', name: 'Corporate executive protection', description: 'Qualified protection services for executives and business visitors.' },
  { slug: 'construction-site-security', name: 'Construction site security', description: 'Security for construction sites, equipment and materials.' },
  { slug: 'retail-facility-security', name: 'Retail and facility security', description: 'Security personnel for shops, facilities and commercial premises.' },
  { slug: 'security-patrol', name: 'Security patrol services', description: 'Authorized patrol services for eligible properties and locations.' },
  { slug: 'temporary-staffing', name: 'Temporary security staffing', description: 'Short-term security personnel for specific assignments.' },
  { slug: 'security-consultancy', name: 'Licensed security consultancy', description: 'Lawful security assessments and risk-management services.' },
];

export const SECURITY_SERVICE_TYPE_SLUGS = SECURITY_SERVICE_TYPES.map((t) => t.slug);

export const SECURITY_DOCUMENT_TYPES = [
  'BUSINESS_REGISTRATION',
  'OPERATING_LICENCE',
  'OWNER_ID',
  'PERSONNEL_ID',
  'GUARD_LICENCE',
  'TRAINING_CERTIFICATE',
  'INSURANCE',
  'FIREARMS_AUTHORISATION',
  'OTHER',
] as const;

export const SECURITY_VERIFICATION_STATUSES = [
  'NOT_APPLIED', 'PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED', 'EXPIRED', 'REVOKED',
] as const;

export const SECURITY_ARRANGEMENTS = ['ONE_TIME', 'DAILY', 'WEEKLY', 'RECURRING'] as const;

export const SECURITY_REPORT_CATEGORIES = ['MISCONDUCT', 'UNLICENSED', 'SAFETY', 'FRAUD', 'OTHER'] as const;

export function isSecurityServiceType(slug: string | null | undefined): boolean {
  return Boolean(slug && SECURITY_SERVICE_TYPE_SLUGS.includes(slug));
}

export function normalizeCountryCode(value: string | null | undefined): string | null {
  if (!value) return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

/* ------------------------------------------------------------------ *
 * Pure decision helpers (unit-tested, no DB)
 * ------------------------------------------------------------------ */

export interface SecurityPolicyLike {
  country_code?: string | null;
  is_enabled?: boolean | null;
  enabled_service_types?: readonly string[] | null;
  prohibited_service_types?: readonly string[] | null;
  allow_individual_providers?: boolean | null;
  armed_services_enabled?: boolean | null;
  require_business_registration?: boolean | null;
  require_operating_licence?: boolean | null;
  require_insurance?: boolean | null;
  require_guard_licences?: boolean | null;
  required_document_types?: readonly string[] | null;
  max_personnel_per_request?: number | null;
  cancellation_free_hours?: number | null;
}

export interface SecurityVerificationLike {
  status?: string | null;
  provider_kind?: string | null;
  country_code?: string | null;
  approved_service_types?: readonly string[] | null;
  coverage_countries?: readonly string[] | null;
  licence_expires_at?: Date | string | null;
  insurance_expires_at?: Date | string | null;
  next_reverification_at?: Date | string | null;
  armed_authorised?: boolean | null;
}

export interface SecurityDocumentLike {
  document_type?: string | null;
  status?: string | null;
  expires_at?: Date | string | null;
}

function atTime(value: Date | string | null | undefined): number | null {
  if (value == null) return null;
  const t = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

/** True when an expiry exists and is not in the future at `at`. */
export function isExpiredAt(expiry: Date | string | null | undefined, at: Date): boolean {
  const t = atTime(expiry);
  return t !== null && t <= at.getTime();
}

/**
 * Document types a provider must hold as APPROVED + unexpired evidence for a
 * policy. Owner identity is always required (you cannot verify a business
 * without verifying who stands behind it); the rest follow the policy flags.
 */
export function requiredDocumentTypes(
  policy: SecurityPolicyLike | null | undefined,
  options: { providerKind?: string | null; armed?: boolean } = {},
): string[] {
  const required = new Set<string>(['OWNER_ID']);
  const kind = (options.providerKind ?? 'COMPANY').toUpperCase();
  if (policy?.require_business_registration !== false && kind !== 'INDIVIDUAL') required.add('BUSINESS_REGISTRATION');
  if (policy?.require_operating_licence !== false) required.add('OPERATING_LICENCE');
  if (policy?.require_insurance !== false) required.add('INSURANCE');
  if (policy?.require_guard_licences !== false) {
    required.add('GUARD_LICENCE');
    required.add('PERSONNEL_ID');
  }
  for (const extra of policy?.required_document_types ?? []) required.add(String(extra).toUpperCase());
  if (options.armed) required.add('FIREARMS_AUTHORISATION');
  return [...required];
}

/** Document types with at least one APPROVED, unexpired document at `at`. */
export function approvedDocumentTypes(documents: readonly SecurityDocumentLike[], at: Date): Set<string> {
  const approved = new Set<string>();
  for (const doc of documents) {
    if (String(doc.status ?? '').toUpperCase() !== 'APPROVED') continue;
    if (isExpiredAt(doc.expires_at, at)) continue;
    if (doc.document_type) approved.add(String(doc.document_type).toUpperCase());
  }
  return approved;
}

export interface SecurityEligibilityDecision {
  allowed: boolean;
  reasons: string[];
}

/**
 * The single eligibility gate for trading regulated security services.
 * Deterministic and fail-closed: every unknown resolves to a reason, never
 * to permission. Used before listing publication, quoting, quote acceptance
 * and direct booking of a security listing.
 */
export function evaluateSecurityEligibility(input: {
  policy?: SecurityPolicyLike | null;
  verification?: SecurityVerificationLike | null;
  documents?: readonly SecurityDocumentLike[];
  serviceType: string;
  countryCode: string;
  armed?: boolean;
  at?: Date;
}): SecurityEligibilityDecision {
  const at = input.at ?? new Date();
  const reasons: string[] = [];
  const policy = input.policy ?? null;
  const verification = input.verification ?? null;
  const country = normalizeCountryCode(input.countryCode);
  const armed = Boolean(input.armed);

  if (!isSecurityServiceType(input.serviceType)) reasons.push('SERVICE_TYPE_UNKNOWN');
  if (!country) reasons.push('COUNTRY_INVALID');

  if (!policy) {
    reasons.push('POLICY_MISSING');
  } else {
    if (policy.is_enabled !== true) reasons.push('COUNTRY_NOT_ENABLED');
    if (country && normalizeCountryCode(policy.country_code) !== country) reasons.push('POLICY_COUNTRY_MISMATCH');
    const enabled = policy.enabled_service_types ?? [];
    const prohibited = policy.prohibited_service_types ?? [];
    if (prohibited.includes(input.serviceType)) reasons.push('SERVICE_TYPE_PROHIBITED_IN_COUNTRY');
    else if (enabled.length > 0 && !enabled.includes(input.serviceType)) reasons.push('SERVICE_TYPE_NOT_ENABLED_IN_COUNTRY');
    else if (enabled.length === 0) reasons.push('SERVICE_TYPE_NOT_ENABLED_IN_COUNTRY');
    if (armed && policy.armed_services_enabled !== true) reasons.push('ARMED_NOT_ENABLED_IN_COUNTRY');
  }

  if (!verification) {
    reasons.push('PROVIDER_NOT_VERIFIED');
  } else {
    const status = String(verification.status ?? 'NOT_APPLIED').toUpperCase();
    if (status !== 'APPROVED') reasons.push(`PROVIDER_${status}`);
    const kind = String(verification.provider_kind ?? 'COMPANY').toUpperCase();
    if (kind === 'INDIVIDUAL' && policy && policy.allow_individual_providers !== true) {
      reasons.push('INDIVIDUAL_PROVIDERS_NOT_ALLOWED');
    }
    if (country && verification.country_code && normalizeCountryCode(verification.country_code) !== country) {
      reasons.push('PROVIDER_COUNTRY_MISMATCH');
    }
    const coverage = (verification.coverage_countries ?? []).map((c) => String(c).toUpperCase());
    if (country && coverage.length > 0 && !coverage.includes(country)) reasons.push('COVERAGE_COUNTRY_NOT_APPROVED');
    if (!(verification.approved_service_types ?? []).includes(input.serviceType)) {
      reasons.push('SERVICE_TYPE_NOT_APPROVED_FOR_PROVIDER');
    }
    if (policy?.require_operating_licence !== false) {
      if (atTime(verification.licence_expires_at) === null) reasons.push('LICENCE_EXPIRY_MISSING');
      else if (isExpiredAt(verification.licence_expires_at, at)) reasons.push('LICENCE_EXPIRED');
    }
    if (policy?.require_insurance !== false) {
      if (atTime(verification.insurance_expires_at) === null) reasons.push('INSURANCE_EXPIRY_MISSING');
      else if (isExpiredAt(verification.insurance_expires_at, at)) reasons.push('INSURANCE_EXPIRED');
    }
    if (isExpiredAt(verification.next_reverification_at, at)) reasons.push('REVERIFICATION_OVERDUE');
    if (armed && verification.armed_authorised !== true) reasons.push('ARMED_NOT_AUTHORISED_FOR_PROVIDER');

    const approved = approvedDocumentTypes(input.documents ?? [], at);
    for (const type of requiredDocumentTypes(policy, { providerKind: kind, armed })) {
      if (!approved.has(type)) reasons.push(`MISSING_DOCUMENT:${type}`);
    }
  }

  return { allowed: reasons.length === 0, reasons };
}

/** Customer-side gate for opening a hire request in a country. Pure. */
export function evaluateHireRequestPolicy(input: {
  policy?: SecurityPolicyLike | null;
  serviceType: string;
  countryCode: string;
  armed?: boolean;
  personnelCount: number;
  startsAt: Date;
  endsAt: Date;
  at?: Date;
}): SecurityEligibilityDecision {
  const at = input.at ?? new Date();
  const reasons: string[] = [];
  const policy = input.policy ?? null;
  const country = normalizeCountryCode(input.countryCode);

  if (!isSecurityServiceType(input.serviceType)) reasons.push('SERVICE_TYPE_UNKNOWN');
  if (!country) reasons.push('COUNTRY_INVALID');
  if (!policy) reasons.push('POLICY_MISSING');
  else {
    if (policy.is_enabled !== true) reasons.push('COUNTRY_NOT_ENABLED');
    const enabled = policy.enabled_service_types ?? [];
    const prohibited = policy.prohibited_service_types ?? [];
    if (prohibited.includes(input.serviceType)) reasons.push('SERVICE_TYPE_PROHIBITED_IN_COUNTRY');
    else if (!enabled.includes(input.serviceType)) reasons.push('SERVICE_TYPE_NOT_ENABLED_IN_COUNTRY');
    if (input.armed && policy.armed_services_enabled !== true) reasons.push('ARMED_NOT_ENABLED_IN_COUNTRY');
    const cap = policy.max_personnel_per_request ?? 200;
    if (input.personnelCount > cap) reasons.push('PERSONNEL_ABOVE_MAXIMUM');
  }
  if (!Number.isInteger(input.personnelCount) || input.personnelCount < 1) reasons.push('PERSONNEL_INVALID');
  if (!(input.endsAt.getTime() > input.startsAt.getTime())) reasons.push('END_NOT_AFTER_START');
  if (input.startsAt.getTime() <= at.getTime()) reasons.push('START_IN_PAST');
  return { allowed: reasons.length === 0, reasons };
}

/** Quote arithmetic guards. Pure. */
export function validateQuoteAmounts(input: {
  totalPrice: number;
  depositAmount?: number;
  personnelCount: number;
  validUntil?: Date | null;
  at?: Date;
}): SecurityEligibilityDecision {
  const at = input.at ?? new Date();
  const reasons: string[] = [];
  if (!Number.isFinite(input.totalPrice) || input.totalPrice <= 0) reasons.push('TOTAL_PRICE_INVALID');
  const deposit = input.depositAmount ?? 0;
  if (!Number.isFinite(deposit) || deposit < 0) reasons.push('DEPOSIT_INVALID');
  if (Number.isFinite(input.totalPrice) && deposit > input.totalPrice) reasons.push('DEPOSIT_EXCEEDS_TOTAL');
  if (!Number.isInteger(input.personnelCount) || input.personnelCount < 1) reasons.push('PERSONNEL_INVALID');
  if (input.validUntil && input.validUntil.getTime() <= at.getTime()) reasons.push('QUOTE_VALIDITY_IN_PAST');
  return { allowed: reasons.length === 0, reasons };
}

const ADDRESS_VISIBLE_ASSIGNMENT_STATUSES = ['PENDING_PAYMENT', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETION_CLAIMED', 'DISPUTED'];
const PLATFORM_ROLES = ['ADMIN', 'SUPER_ADMIN'];

/**
 * Who may see a request's exact service address. Pure. Quoting (not yet
 * accepted) providers never can; the accepted provider can only while the
 * assignment is active.
 */
export function canSeeExactLocation(input: {
  viewerId: number | null | undefined;
  viewerRole?: string | null;
  customerId: number;
  acceptedVendorId?: number | null;
  assignmentStatus?: string | null;
}): boolean {
  if (input.viewerRole && PLATFORM_ROLES.includes(input.viewerRole)) return true;
  if (!input.viewerId) return false;
  if (input.viewerId === input.customerId) return true;
  if (
    input.acceptedVendorId != null
    && input.viewerId === input.acceptedVendorId
    && ADDRESS_VISIBLE_ASSIGNMENT_STATUSES.includes(String(input.assignmentStatus ?? ''))
  ) return true;
  return false;
}

/** Assignment state machine — vendor claims never reach COMPLETED. Pure. */
export const SECURITY_ASSIGNMENT_TRANSITIONS: Record<string, Record<string, string[]>> = {
  // status -> target -> actor relations allowed (CUSTOMER | VENDOR | ADMIN | SYSTEM)
  PENDING_PAYMENT: {
    CONFIRMED: ['SYSTEM'],
    CANCELLED: ['CUSTOMER', 'VENDOR', 'ADMIN'],
  },
  CONFIRMED: {
    IN_PROGRESS: ['VENDOR'],
    CANCELLED: ['CUSTOMER', 'VENDOR', 'ADMIN'],
    DISPUTED: ['CUSTOMER', 'VENDOR', 'ADMIN'],
  },
  IN_PROGRESS: {
    COMPLETION_CLAIMED: ['VENDOR'],
    DISPUTED: ['CUSTOMER', 'VENDOR', 'ADMIN'],
  },
  COMPLETION_CLAIMED: {
    COMPLETED: ['CUSTOMER', 'ADMIN'],
    IN_PROGRESS: ['CUSTOMER', 'ADMIN'],
    DISPUTED: ['CUSTOMER', 'VENDOR', 'ADMIN'],
  },
  DISPUTED: {
    COMPLETED: ['ADMIN'],
    REFUNDED: ['ADMIN'],
    IN_PROGRESS: ['ADMIN'],
    CANCELLED: ['ADMIN'],
  },
  COMPLETED: {},
  CANCELLED: {},
  REFUNDED: {},
};

export function assignmentTransitionAllowed(from: string, to: string, actorRelation: string): boolean {
  return (SECURITY_ASSIGNMENT_TRANSITIONS[from]?.[to] ?? []).includes(actorRelation);
}

export function actorRelationFor(input: {
  actorId: number;
  actorRole: string;
  customerId: number;
  vendorId: number;
}): 'CUSTOMER' | 'VENDOR' | 'ADMIN' | 'OTHER' {
  if (PLATFORM_ROLES.includes(input.actorRole)) return 'ADMIN';
  if (input.actorId === input.customerId) return 'CUSTOMER';
  if (input.actorId === input.vendorId) return 'VENDOR';
  return 'OTHER';
}

const OPEN_DISPUTE_STATUSES = ['OPEN', 'UNDER_REVIEW', 'ESCALATED'];
const PAID_ORDER_STATUSES = ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'];

/**
 * Whether completion may be confirmed (and payout evaluation triggered).
 * Mirrors vendorPayoutTriggers: vendor self-confirmation is never evidence,
 * and disputed funds are never released from this path. Pure.
 */
export function completionReleaseAllowed(input: {
  assignmentStatus: string;
  orderStatus: string;
  disputeStatus?: string | null;
  actorId: number;
  actorRole: string;
  customerId: number;
  vendorId: number;
}): SecurityEligibilityDecision {
  const reasons: string[] = [];
  const relation = actorRelationFor(input);
  if (relation === 'VENDOR') reasons.push('VENDOR_CANNOT_CONFIRM_OWN_COMPLETION');
  else if (relation === 'OTHER') reasons.push('ACTOR_NOT_A_PARTY');
  if (input.assignmentStatus === 'DISPUTED') reasons.push('ASSIGNMENT_DISPUTED');
  else if (!['IN_PROGRESS', 'COMPLETION_CLAIMED'].includes(input.assignmentStatus) && !(relation === 'ADMIN' && input.assignmentStatus === 'CONFIRMED')) {
    reasons.push(`ASSIGNMENT_NOT_COMPLETABLE:${input.assignmentStatus}`);
  }
  if (input.disputeStatus && OPEN_DISPUTE_STATUSES.includes(input.disputeStatus)) reasons.push('DISPUTE_OPEN');
  if (!PAID_ORDER_STATUSES.includes(input.orderStatus)) reasons.push(`ORDER_NOT_PAID:${input.orderStatus}`);
  return { allowed: reasons.length === 0, reasons };
}

export type CancellationAction = 'CANCEL_UNPAID' | 'REFUND_FULL' | 'REQUIRES_REVIEW' | 'NOT_ALLOWED';

/**
 * Deterministic cancellation routing. Pure. Money only moves automatically
 * when it is unambiguous: unpaid orders simply cancel; paid orders refund
 * in full from escrow when the cancelling party is the vendor (cannot
 * fulfil), an administrator, or the customer inside the free-cancellation
 * window before the assignment starts. Everything else goes to review
 * (dispute/admin) — never a silent partial.
 */
export function cancellationDecision(input: {
  assignmentStatus: string;
  orderStatus: string;
  actorRelation: string;
  startsAt: Date;
  freeHours: number;
  hasEscrow: boolean;
  at?: Date;
}): { action: CancellationAction; reasons: string[] } {
  const at = input.at ?? new Date();
  if (['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(input.assignmentStatus)) {
    return { action: 'NOT_ALLOWED', reasons: [`ASSIGNMENT_TERMINAL:${input.assignmentStatus}`] };
  }
  if (input.actorRelation === 'OTHER') return { action: 'NOT_ALLOWED', reasons: ['ACTOR_NOT_A_PARTY'] };
  if (input.assignmentStatus === 'DISPUTED' && input.actorRelation !== 'ADMIN') {
    return { action: 'REQUIRES_REVIEW', reasons: ['ASSIGNMENT_DISPUTED'] };
  }
  if (input.orderStatus === 'PENDING') return { action: 'CANCEL_UNPAID', reasons: [] };
  if (['CANCELLED', 'REFUNDED'].includes(input.orderStatus)) {
    return { action: 'CANCEL_UNPAID', reasons: [] };
  }
  if (!PAID_ORDER_STATUSES.includes(input.orderStatus) || input.orderStatus === 'COMPLETED') {
    return { action: 'REQUIRES_REVIEW', reasons: [`ORDER_STATE:${input.orderStatus}`] };
  }
  if (['IN_PROGRESS', 'COMPLETION_CLAIMED'].includes(input.assignmentStatus) && input.actorRelation !== 'ADMIN') {
    return { action: 'REQUIRES_REVIEW', reasons: ['ASSIGNMENT_ALREADY_STARTED'] };
  }
  if (!input.hasEscrow) return { action: 'REQUIRES_REVIEW', reasons: ['ESCROW_NOT_FOUND'] };
  if (input.actorRelation === 'ADMIN' || input.actorRelation === 'VENDOR') {
    return { action: 'REFUND_FULL', reasons: [] };
  }
  const freeUntil = input.startsAt.getTime() - Math.max(0, input.freeHours) * 3_600_000;
  if (at.getTime() <= freeUntil) return { action: 'REFUND_FULL', reasons: [] };
  return { action: 'REQUIRES_REVIEW', reasons: ['OUTSIDE_FREE_CANCELLATION_WINDOW'] };
}

/** APPROVED verification whose tracked dates have lapsed at `at`. Pure. */
export function verificationLapsed(verification: SecurityVerificationLike, at: Date): boolean {
  if (String(verification.status ?? '').toUpperCase() !== 'APPROVED') return false;
  return isExpiredAt(verification.licence_expires_at, at)
    || isExpiredAt(verification.insurance_expires_at, at)
    || isExpiredAt(verification.next_reverification_at, at);
}

/* ------------------------------------------------------------------ *
 * Contexts + shared loaders
 * ------------------------------------------------------------------ */

export function securityPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'privateSecurity.public',
    requestId: undefined,
  };
}

/** Record-derived write context: the row's own tenant, platform when NULL. */
function recordContext(tenantId: number | null | undefined, userId: number | null): RequestContext {
  return {
    tenantId: tenantId ?? null,
    userId,
    platformRole: tenantId == null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'privateSecurity.service',
    requestId: undefined,
  };
}

async function resolveUserTenant(userId: number): Promise<{ tenant_id: number | null; role_name: string }> {
  const user = await withFreshTenantContext(authIdentityContext(), (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true, role: { select: { name: true } } } }));
  if (!user) throw createError(404, 'USER_NOT_FOUND', 'User not found');
  return { tenant_id: user.tenant_id, role_name: user.role.name };
}

function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;
}

async function notifySafe(userId: number, type: 'MARKETPLACE' | 'ORDER' | 'SECURITY', title: string, body: string, data?: Record<string, unknown>) {
  await notify(userId, { type, title, body, data }).catch(() => undefined);
}

/* ------------------------------------------------------------------ *
 * Per-country policy
 * ------------------------------------------------------------------ */

export async function getSecurityPolicy(countryCode: string) {
  const code = normalizeCountryCode(countryCode);
  if (!code) return null;
  return withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityServicePolicy.findUnique({ where: { country_code: code } }));
}

export async function listSecurityPolicies(options: { enabledOnly?: boolean } = {}) {
  return withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityServicePolicy.findMany({
      where: options.enabledOnly ? { is_enabled: true } : undefined,
      orderBy: { country_code: 'asc' },
      take: 300,
    }));
}

export interface SecurityPolicyInput {
  countryCode: string;
  isEnabled?: boolean;
  regulatorName?: string | null;
  regulatoryNote?: string | null;
  enabledServiceTypes?: string[];
  prohibitedServiceTypes?: string[];
  allowIndividualProviders?: boolean;
  armedServicesEnabled?: boolean;
  requireBusinessRegistration?: boolean;
  requireOperatingLicence?: boolean;
  requireInsurance?: boolean;
  requireGuardLicences?: boolean;
  requiredDocumentTypes?: string[];
  reverificationIntervalDays?: number;
  cancellationFreeHours?: number;
  maxPersonnelPerRequest?: number;
  verificationLimitations?: string | null;
}

export async function upsertSecurityPolicy(actorId: number, input: SecurityPolicyInput) {
  const code = normalizeCountryCode(input.countryCode);
  if (!code) throw createError(400, 'COUNTRY_INVALID', 'A two-letter ISO country code is required');
  const enabled = [...new Set((input.enabledServiceTypes ?? []).map((s) => s.trim()))].filter(Boolean);
  const prohibited = [...new Set((input.prohibitedServiceTypes ?? []).map((s) => s.trim()))].filter(Boolean);
  const unknown = [...enabled, ...prohibited].filter((s) => !isSecurityServiceType(s));
  if (unknown.length) throw createError(400, 'SERVICE_TYPE_UNKNOWN', `Unknown security service type(s): ${unknown.join(', ')}`);
  const clash = enabled.filter((s) => prohibited.includes(s));
  if (clash.length) throw createError(400, 'POLICY_CONFLICT', `Service type(s) cannot be both enabled and prohibited: ${clash.join(', ')}`);
  const docTypes = [...new Set((input.requiredDocumentTypes ?? []).map((s) => s.trim().toUpperCase()))].filter(Boolean);
  const unknownDocs = docTypes.filter((d) => !(SECURITY_DOCUMENT_TYPES as readonly string[]).includes(d));
  if (unknownDocs.length) throw createError(400, 'DOCUMENT_TYPE_UNKNOWN', `Unknown document type(s): ${unknownDocs.join(', ')}`);
  if (input.isEnabled && enabled.length === 0) {
    throw createError(400, 'POLICY_INCOMPLETE', 'Enable at least one service type before launching this country');
  }
  if (input.isEnabled && !input.regulatoryNote?.trim()) {
    throw createError(400, 'POLICY_INCOMPLETE', 'Record the regulatory basis (licensing authority and law) before launching this country');
  }

  const before = await getSecurityPolicy(code);
  const data = {
    is_enabled: Boolean(input.isEnabled),
    regulator_name: input.regulatorName ?? null,
    regulatory_note: input.regulatoryNote ?? null,
    enabled_service_types: enabled,
    prohibited_service_types: prohibited,
    allow_individual_providers: Boolean(input.allowIndividualProviders),
    armed_services_enabled: Boolean(input.armedServicesEnabled),
    require_business_registration: input.requireBusinessRegistration !== false,
    require_operating_licence: input.requireOperatingLicence !== false,
    require_insurance: input.requireInsurance !== false,
    require_guard_licences: input.requireGuardLicences !== false,
    required_document_types: docTypes,
    reverification_interval_days: Math.max(30, Math.min(1825, input.reverificationIntervalDays ?? 365)),
    cancellation_free_hours: Math.max(0, Math.min(720, input.cancellationFreeHours ?? 48)),
    max_personnel_per_request: Math.max(1, Math.min(5000, input.maxPersonnelPerRequest ?? 200)),
    verification_limitations: input.verificationLimitations ?? null,
    updated_by: actorId,
  };
  const actorTenant = (await resolveUserTenant(actorId)).tenant_id;
  const policy = await withTenantContext(recordContext(before?.tenant_id ?? actorTenant, actorId), (dbtx) =>
    dbtx.securityServicePolicy.upsert({
      where: { country_code: code },
      update: data,
      create: withTenantId({ country_code: code, ...data }),
    }));
  await recordAdminAudit(actorId, 'security_policy_upsert', 'security_service_policy', policy.id, {
    countryCode: code, before: before ?? null, after: policy,
  });
  return policy;
}

/** Public catalog: service types + which countries are actually launched. */
export async function publicSecurityCatalog(countryCode?: string) {
  const policies = await listSecurityPolicies({ enabledOnly: true });
  const selected = countryCode ? policies.find((p) => p.country_code === normalizeCountryCode(countryCode)) ?? null : null;
  return {
    category: {
      slug: PRIVATE_SECURITY_CATEGORY_SLUG,
      name: 'Private Security Hire',
      description: 'Hire licensed, WMPC-verified private security providers. Only providers whose operating licence, insurance and personnel credentials have been reviewed can trade here.',
    },
    serviceTypes: SECURITY_SERVICE_TYPES.map((type) => ({
      ...type,
      enabledInSelectedCountry: selected
        ? selected.enabled_service_types.includes(type.slug) && !selected.prohibited_service_types.includes(type.slug)
        : null,
    })),
    launchedCountries: policies.map((p) => ({
      countryCode: p.country_code,
      regulatorName: p.regulator_name,
      regulatoryNote: p.regulatory_note,
      enabledServiceTypes: p.enabled_service_types,
      armedServicesEnabled: p.armed_services_enabled,
      cancellationFreeHours: p.cancellation_free_hours,
      verificationLimitations: p.verification_limitations,
    })),
    selectedCountry: selected
      ? {
          countryCode: selected.country_code,
          regulatorName: selected.regulator_name,
          regulatoryNote: selected.regulatory_note,
          enabledServiceTypes: selected.enabled_service_types,
          armedServicesEnabled: selected.armed_services_enabled,
          allowIndividualProviders: selected.allow_individual_providers,
          cancellationFreeHours: selected.cancellation_free_hours,
          maxPersonnelPerRequest: selected.max_personnel_per_request,
          verificationLimitations: selected.verification_limitations,
        }
      : null,
  };
}

/* ------------------------------------------------------------------ *
 * Provider verification
 * ------------------------------------------------------------------ */

async function loadVerification(vendorId: number) {
  return withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityProviderVerification.findUnique({
      where: { vendor_id: vendorId },
      include: { documents: { orderBy: { created_at: 'desc' } } },
    }));
}

/** Verification status for cross-module gates (null when never applied). */
export async function loadSecurityVerificationStatus(vendorId: number): Promise<string | null> {
  const row = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityProviderVerification.findUnique({ where: { vendor_id: vendorId }, select: { status: true } }));
  return row?.status ?? null;
}

/** Any one approved service type (probe for coarse listing-write gates). */
export async function firstApprovedSecurityServiceType(vendorId: number): Promise<string | null> {
  const row = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityProviderVerification.findUnique({ where: { vendor_id: vendorId }, select: { approved_service_types: true } }));
  return row?.approved_service_types[0] ?? null;
}

/** The vendor's own verification row, created lazily as NOT_APPLIED. */
export async function getMyVerification(vendorId: number) {
  const vendor = await resolveProductVendor(vendorId);
  const existing = await loadVerification(vendorId);
  if (existing) return existing;
  await withTenantContext(productVendorContext(vendor.tenant_id, vendorId), (dbtx) =>
    dbtx.securityProviderVerification.upsert({
      where: { vendor_id: vendorId },
      update: {},
      create: withTenantId({ vendor_id: vendorId, status: 'NOT_APPLIED' }),
    }));
  return loadVerification(vendorId);
}

export interface SecurityApplicationInput {
  providerKind: 'COMPANY' | 'INDIVIDUAL';
  legalName: string;
  businessRegistrationNumber?: string | null;
  countryCode: string;
  operatingLicenceNumber?: string | null;
  licenceIssuer?: string | null;
  licenceExpiresAt?: string | null;
  insuranceProvider?: string | null;
  insurancePolicyNumber?: string | null;
  insuranceExpiresAt?: string | null;
  requestedServiceTypes: string[];
  coverageCountries?: string[];
  coverageStates?: string[];
  coverageCities?: string[];
  applicationData?: Record<string, unknown>;
}

/**
 * Submit (or resubmit) a verification application. Any submission returns
 * the provider to PENDING and suspends their security listings until an
 * administrator re-approves — licence details can never be quietly swapped
 * on a live verified provider.
 */
export async function applyForVerification(vendorId: number, input: SecurityApplicationInput) {
  const vendor = await resolveProductVendor(vendorId);
  const country = normalizeCountryCode(input.countryCode);
  if (!country) throw createError(400, 'COUNTRY_INVALID', 'A two-letter ISO country code is required');
  const requested = [...new Set(input.requestedServiceTypes.map((s) => s.trim()))].filter(Boolean);
  if (!requested.length) throw createError(400, 'SERVICE_TYPE_REQUIRED', 'Request at least one security service type');
  const unknown = requested.filter((s) => !isSecurityServiceType(s));
  if (unknown.length) throw createError(400, 'SERVICE_TYPE_UNKNOWN', `Unknown security service type(s): ${unknown.join(', ')}`);
  if (!input.legalName?.trim()) throw createError(400, 'LEGAL_NAME_REQUIRED', 'The legal business or individual name is required');

  const parseDate = (value: string | null | undefined, field: string) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw createError(400, 'INVALID_DATE', `${field} must be a valid date`);
    return date;
  };

  const coverageCountries = [...new Set((input.coverageCountries ?? [country]).map((c) => normalizeCountryCode(c)).filter(Boolean) as string[])];
  if (!coverageCountries.includes(country)) coverageCountries.push(country);

  const data = {
    status: 'PENDING',
    provider_kind: input.providerKind,
    legal_name: input.legalName.trim(),
    business_registration_number: input.businessRegistrationNumber ?? null,
    country_code: country,
    operating_licence_number: input.operatingLicenceNumber ?? null,
    licence_issuer: input.licenceIssuer ?? null,
    licence_expires_at: parseDate(input.licenceExpiresAt, 'licenceExpiresAt'),
    insurance_provider: input.insuranceProvider ?? null,
    insurance_policy_number: input.insurancePolicyNumber ?? null,
    insurance_expires_at: parseDate(input.insuranceExpiresAt, 'insuranceExpiresAt'),
    requested_service_types: requested,
    approved_service_types: [] as string[],
    coverage_countries: coverageCountries,
    coverage_states: (input.coverageStates ?? []).map((s) => s.trim()).filter(Boolean),
    coverage_cities: (input.coverageCities ?? []).map((s) => s.trim()).filter(Boolean),
    armed_authorised: false,
    application_data: input.applicationData ? asJson(input.applicationData) : undefined,
    submitted_at: new Date(),
    review_note: null,
    suspended_at: null,
    suspension_reason: null,
  };
  const verification = await withTenantContext(productVendorContext(vendor.tenant_id, vendorId), (dbtx) =>
    dbtx.securityProviderVerification.upsert({
      where: { vendor_id: vendorId },
      update: data,
      create: withTenantId({ vendor_id: vendorId, ...data }),
    }));
  await suspendVendorSecurityListings(vendorId, 'VERIFICATION_PENDING').catch(() => undefined);
  return loadVerification(vendorId).then((row) => row ?? verification);
}

export interface SecurityDocumentInput {
  documentType: string;
  title: string;
  documentUrl: string;
  documentNumber?: string | null;
  issuer?: string | null;
  subjectName?: string | null;
  issuedAt?: string | null;
  expiresAt?: string | null;
}

export async function addVerificationDocument(vendorId: number, input: SecurityDocumentInput) {
  const vendor = await resolveProductVendor(vendorId);
  const type = input.documentType.trim().toUpperCase();
  if (!(SECURITY_DOCUMENT_TYPES as readonly string[]).includes(type)) {
    throw createError(400, 'DOCUMENT_TYPE_UNKNOWN', `documentType must be one of: ${SECURITY_DOCUMENT_TYPES.join(', ')}`);
  }
  if (!input.documentUrl?.trim()) throw createError(400, 'DOCUMENT_REQUIRED', 'Upload the document first and provide its URL');
  const verification = await getMyVerification(vendorId);
  if (!verification) throw createError(409, 'VERIFICATION_REQUIRED', 'Start a verification application first');
  const parseDate = (value: string | null | undefined, field: string) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw createError(400, 'INVALID_DATE', `${field} must be a valid date`);
    return date;
  };
  return withTenantContext(productVendorContext(vendor.tenant_id, vendorId), (dbtx) =>
    dbtx.securityProviderDocument.create({
      data: withTenantId({
        verification_id: verification.id,
        vendor_id: vendorId,
        document_type: type,
        title: input.title.trim(),
        document_url: input.documentUrl.trim(),
        document_number: input.documentNumber ?? null,
        issuer: input.issuer ?? null,
        subject_name: input.subjectName ?? null,
        issued_at: parseDate(input.issuedAt, 'issuedAt'),
        expires_at: parseDate(input.expiresAt, 'expiresAt'),
        status: 'PENDING',
      }),
    }));
}

export async function removeVerificationDocument(vendorId: number, documentId: number) {
  const vendor = await resolveProductVendor(vendorId);
  const existing = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityProviderDocument.findUnique({ where: { id: documentId } }));
  if (!existing || existing.vendor_id !== vendorId) throw createError(404, 'NOT_FOUND', 'Document not found');
  await withTenantContext(productVendorContext(vendor.tenant_id, vendorId), (dbtx) =>
    dbtx.securityProviderDocument.delete({ where: { id: documentId } }));
  return { removed: true };
}

/** Suspend every live security listing of a vendor (detail + product). */
export async function suspendVendorSecurityListings(vendorId: number, reason: string) {
  const vendor = await resolveProductVendor(vendorId).catch(() => null);
  const details = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityListingDetail.findMany({ where: { vendor_id: vendorId, status: 'ACTIVE' }, select: { product_id: true } }));
  if (!details.length) return { suspended: 0, reason };
  const ctx = vendor ? productVendorContext(vendor.tenant_id, vendorId) : securityPlatformContext();
  await withTenantContext(ctx, async (dbtx) => {
    await dbtx.securityListingDetail.updateMany({ where: { vendor_id: vendorId, status: 'ACTIVE' }, data: { status: 'SUSPENDED' } });
    await dbtx.product.updateMany({
      where: { id: { in: details.map((d) => d.product_id) }, vendor_id: vendorId, status: 'ACTIVE' },
      data: { status: 'INACTIVE' },
    });
  });
  return { suspended: details.length, reason };
}

export async function adminReviewDocument(actorId: number, documentId: number, input: { decision: 'APPROVE' | 'REJECT'; note?: string }) {
  const doc = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityProviderDocument.findUnique({ where: { id: documentId } }));
  if (!doc) throw createError(404, 'NOT_FOUND', 'Document not found');
  const status = input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
  const updated = await withTenantContext(recordContext(doc.tenant_id, actorId), (dbtx) =>
    dbtx.securityProviderDocument.update({
      where: { id: documentId },
      data: { status, reviewer_id: actorId, review_note: input.note ?? null, reviewed_at: new Date() },
    }));
  await recordAdminAudit(actorId, 'security_document_review', 'security_provider_document', documentId, {
    vendorId: doc.vendor_id, documentType: doc.document_type, decision: input.decision, note: input.note ?? null,
  });
  return updated;
}

export type SecurityReviewDecision = 'APPROVE' | 'REJECT' | 'SUSPEND' | 'REINSTATE' | 'REVOKE' | 'REQUEST_CHANGES';

export async function adminReviewVerification(
  actorId: number,
  vendorId: number,
  input: {
    decision: SecurityReviewDecision;
    note?: string;
    approvedServiceTypes?: string[];
    verificationMethod?: string;
    verificationLimitations?: string | null;
    armedAuthorised?: boolean;
  },
) {
  const verification = await loadVerification(vendorId);
  if (!verification) throw createError(404, 'NOT_FOUND', 'No verification record for this vendor');
  const now = new Date();
  const note = input.note?.trim() || null;

  let data: Record<string, unknown>;
  if (input.decision === 'APPROVE' || input.decision === 'REINSTATE') {
    const country = normalizeCountryCode(verification.country_code);
    if (!country) throw createError(400, 'COUNTRY_INVALID', 'The application has no valid operating country');
    const policy = await getSecurityPolicy(country);
    const approvedTypes = [...new Set((input.approvedServiceTypes ?? verification.requested_service_types).map((s) => s.trim()))].filter(Boolean);
    if (!approvedTypes.length) throw createError(400, 'SERVICE_TYPE_REQUIRED', 'Approve at least one service type');
    // Every approved type must pass the full gate with the would-be state.
    const probe = {
      ...verification,
      status: 'APPROVED',
      approved_service_types: approvedTypes,
      armed_authorised: Boolean(input.armedAuthorised),
    };
    for (const serviceType of approvedTypes) {
      const decision = evaluateSecurityEligibility({
        policy,
        verification: probe,
        documents: verification.documents,
        serviceType,
        countryCode: country,
        armed: Boolean(input.armedAuthorised),
        at: now,
      });
      if (!decision.allowed) {
        throw createError(422, 'SECURITY_APPROVAL_BLOCKED', `Cannot approve ${serviceType}: ${decision.reasons.join(', ')}`);
      }
    }
    const intervalDays = policy?.reverification_interval_days ?? 365;
    const candidates = [
      now.getTime() + intervalDays * 86_400_000,
      atTime(verification.licence_expires_at) ?? Number.POSITIVE_INFINITY,
      atTime(verification.insurance_expires_at) ?? Number.POSITIVE_INFINITY,
    ];
    data = {
      status: 'APPROVED',
      approved_service_types: approvedTypes,
      armed_authorised: Boolean(input.armedAuthorised),
      verification_method: input.verificationMethod ?? verification.verification_method ?? 'MANUAL_DOCUMENT_REVIEW',
      verification_limitations: input.verificationLimitations ?? verification.verification_limitations,
      reviewer_id: actorId,
      review_note: note,
      reviewed_at: now,
      next_reverification_at: new Date(Math.min(...candidates)),
      suspended_at: null,
      suspension_reason: null,
    };
  } else if (input.decision === 'REQUEST_CHANGES') {
    data = { status: 'UNDER_REVIEW', reviewer_id: actorId, review_note: note, reviewed_at: now };
  } else if (input.decision === 'REJECT') {
    data = { status: 'REJECTED', approved_service_types: [], armed_authorised: false, reviewer_id: actorId, review_note: note, reviewed_at: now };
  } else if (input.decision === 'SUSPEND') {
    data = { status: 'SUSPENDED', reviewer_id: actorId, review_note: note, reviewed_at: now, suspended_at: now, suspension_reason: note };
  } else {
    data = { status: 'REVOKED', approved_service_types: [], armed_authorised: false, reviewer_id: actorId, review_note: note, reviewed_at: now, suspended_at: now, suspension_reason: note };
  }

  const updated = await withTenantContext(recordContext(verification.tenant_id, actorId), (dbtx) =>
    dbtx.securityProviderVerification.update({ where: { id: verification.id }, data: data as never }));
  if (['REJECT', 'SUSPEND', 'REVOKE'].includes(input.decision)) {
    await suspendVendorSecurityListings(vendorId, `VERIFICATION_${updated.status}`).catch(() => undefined);
  }
  await recordAdminAudit(actorId, 'security_verification_review', 'security_provider_verification', verification.id, {
    vendorId, decision: input.decision, note, before: { status: verification.status }, after: { status: updated.status },
    approvedServiceTypes: updated.approved_service_types,
  });
  await notifySafe(vendorId, 'SECURITY', 'Private Security Hire verification update',
    `Your security provider verification is now ${updated.status}.${note ? ` Note: ${note}` : ''}`,
    { eventKey: `security-verification:${verification.id}:${updated.status}:${updated.updated_at.getTime()}` });
  return loadVerification(vendorId);
}

/**
 * Expiry sweep: lapsed APPROVED verifications become EXPIRED and their
 * listings are suspended. Safe to call from a scheduler or an admin action;
 * idempotent.
 */
export async function expireSecurityVerifications(now = new Date()) {
  const approved = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityProviderVerification.findMany({ where: { status: 'APPROVED' }, take: 2000 }));
  let expired = 0;
  for (const row of approved) {
    if (!verificationLapsed(row, now)) continue;
    await withTenantContext(recordContext(row.tenant_id, null), (dbtx) =>
      dbtx.securityProviderVerification.updateMany({
        where: { id: row.id, status: 'APPROVED' },
        data: { status: 'EXPIRED', review_note: 'Verification expired (licence, insurance or re-verification date passed)' },
      }));
    await suspendVendorSecurityListings(row.vendor_id, 'VERIFICATION_EXPIRED').catch(() => undefined);
    await recordAdminAudit(null, 'security_verification_expired', 'security_provider_verification', row.id, { vendorId: row.vendor_id });
    await notifySafe(row.vendor_id, 'SECURITY', 'Security verification expired',
      'Your Private Security Hire verification has expired. Renew your licence/insurance documents and re-apply to keep trading.',
      { eventKey: `security-verification-expired:${row.id}` });
    expired += 1;
  }
  const staleDocs = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityProviderDocument.updateMany({
      where: { status: 'APPROVED', expires_at: { lte: now } },
      data: { status: 'EXPIRED' },
    }));
  return { expiredVerifications: expired, expiredDocuments: staleDocs.count };
}

/** Hard gate reused by listings, quotes, acceptance and direct bookings. */
export async function assertVendorCanTradeSecurity(
  vendorId: number,
  input: { serviceType: string; countryCode: string; armed?: boolean },
) {
  await assertFeatureEnabled(FEATURE_KEYS.COMMERCE_PRIVATE_SECURITY_HIRE);
  const country = normalizeCountryCode(input.countryCode) ?? '';
  const [policy, verification] = await Promise.all([getSecurityPolicy(country), loadVerification(vendorId)]);
  const decision = evaluateSecurityEligibility({
    policy,
    verification,
    documents: verification?.documents ?? [],
    serviceType: input.serviceType,
    countryCode: country,
    armed: input.armed,
  });
  if (!decision.allowed) {
    throw createError(403, 'SECURITY_NOT_ELIGIBLE', `Private Security Hire is not available for this provider: ${decision.reasons.join(', ')}`);
  }
  return { policy, verification: verification!, decision };
}

/** Public, safe provider summary — never document URLs or ID numbers. */
export function publicProviderSummary(input: {
  verification: {
    vendor_id: number;
    legal_name: string | null;
    provider_kind: string;
    country_code: string | null;
    operating_licence_number: string | null;
    licence_issuer: string | null;
    licence_expires_at: Date | null;
    insurance_provider: string | null;
    insurance_expires_at: Date | null;
    approved_service_types: string[];
    coverage_states: string[];
    coverage_cities: string[];
    armed_authorised: boolean;
    verification_method: string;
    verification_limitations: string | null;
    reviewed_at: Date | null;
  };
  business: {
    businessName: string | null;
    logoUrl: string | null;
    rating: number;
    ratingCount: number;
    completedJobs: number;
    headline: string | null;
  };
}) {
  const v = input.verification;
  return {
    vendorId: v.vendor_id,
    legalName: v.legal_name,
    businessName: input.business.businessName ?? v.legal_name,
    headline: input.business.headline,
    logoUrl: input.business.logoUrl,
    providerKind: v.provider_kind,
    countryCode: v.country_code,
    securityVerified: true,
    approvedServiceTypes: v.approved_service_types,
    coverageStates: v.coverage_states,
    coverageCities: v.coverage_cities,
    licence: {
      number: v.operating_licence_number,
      issuer: v.licence_issuer,
      expiresAt: v.licence_expires_at,
    },
    insurance: { provider: v.insurance_provider, expiresAt: v.insurance_expires_at },
    armedAuthorised: v.armed_authorised,
    verificationMethod: v.verification_method,
    verificationLimitations: v.verification_limitations,
    verifiedAt: v.reviewed_at,
    rating: input.business.rating,
    ratingCount: input.business.ratingCount,
    completedJobs: input.business.completedJobs,
  };
}

async function businessSummaryFor(vendorIds: number[]) {
  if (!vendorIds.length) return new Map<number, { businessName: string | null; logoUrl: string | null; rating: number; ratingCount: number; completedJobs: number; headline: string | null }>();
  const rows = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.user.findMany({
      where: { id: { in: vendorIds } },
      select: {
        id: true,
        vendor_profile: { select: { business_name: true, logo_url: true } },
        professional_service_profile: { select: { headline: true, rating_average: true, rating_count: true, completed_jobs: true } },
      },
    }));
  return new Map(rows.map((row) => [row.id, {
    businessName: row.vendor_profile?.business_name ?? null,
    logoUrl: row.vendor_profile?.logo_url ?? null,
    rating: row.professional_service_profile ? Number(row.professional_service_profile.rating_average) : 0,
    ratingCount: row.professional_service_profile?.rating_count ?? 0,
    completedJobs: row.professional_service_profile?.completed_jobs ?? 0,
    headline: row.professional_service_profile?.headline ?? null,
  }]));
}

/**
 * Verified providers for discovery. A provider appears only while APPROVED
 * and unlapsed for the requested country (and service type when given);
 * unverified vendors are never displayed as security providers.
 */
export async function listVerifiedSecurityProviders(query: { countryCode?: string; serviceType?: string; limit?: number } = {}) {
  const country = normalizeCountryCode(query.countryCode ?? undefined);
  const policy = country ? await getSecurityPolicy(country) : null;
  if (country && (!policy || !policy.is_enabled)) return { countryLaunched: false, providers: [] };
  const rows = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityProviderVerification.findMany({
      where: {
        status: 'APPROVED',
        ...(country ? { country_code: country } : {}),
        ...(query.serviceType ? { approved_service_types: { has: query.serviceType } } : {}),
      },
      include: { documents: { where: { status: 'APPROVED' }, select: { document_type: true, status: true, expires_at: true } } },
      orderBy: { reviewed_at: 'desc' },
      take: Math.max(1, Math.min(100, query.limit ?? 50)),
    }));
  const now = new Date();
  const eligible = rows.filter((row) => {
    const code = normalizeCountryCode(row.country_code) ?? country ?? '';
    const types = query.serviceType ? [query.serviceType] : row.approved_service_types;
    return types.some((serviceType) => evaluateSecurityEligibility({
      policy, verification: row, documents: row.documents, serviceType, countryCode: code, at: now,
    }).allowed);
  });
  const businesses = await businessSummaryFor(eligible.map((r) => r.vendor_id));
  return {
    countryLaunched: country ? true : policiesLaunchedNote(),
    providers: eligible.map((row) => publicProviderSummary({
      verification: row,
      business: businesses.get(row.vendor_id) ?? { businessName: null, logoUrl: null, rating: 0, ratingCount: 0, completedJobs: 0, headline: null },
    })),
  };
}

function policiesLaunchedNote() {
  // Without an explicit country we still only ever returned providers whose
  // own country policy passed the gate above (policy=null fails closed), so
  // an empty list is the honest answer until a country is launched.
  return false;
}

export async function getPublicSecurityProvider(vendorId: number) {
  const verification = await loadVerification(vendorId);
  if (!verification || verification.status !== 'APPROVED') {
    throw createError(404, 'SECURITY_PROVIDER_NOT_FOUND', 'Verified security provider not found');
  }
  const country = normalizeCountryCode(verification.country_code) ?? '';
  const policy = await getSecurityPolicy(country);
  const now = new Date();
  const tradableTypes = verification.approved_service_types.filter((serviceType) =>
    evaluateSecurityEligibility({ policy, verification, documents: verification.documents, serviceType, countryCode: country, at: now }).allowed);
  if (!tradableTypes.length) throw createError(404, 'SECURITY_PROVIDER_NOT_FOUND', 'Verified security provider not found');
  const businesses = await businessSummaryFor([vendorId]);
  return {
    ...publicProviderSummary({
      verification,
      business: businesses.get(vendorId) ?? { businessName: null, logoUrl: null, rating: 0, ratingCount: 0, completedJobs: 0, headline: null },
    }),
    tradableServiceTypes: tradableTypes,
  };
}

/* ------------------------------------------------------------------ *
 * Security listings (detail rows over SERVICE products)
 * ------------------------------------------------------------------ */

export interface SecurityListingDetailInput {
  serviceType: string;
  countryCode: string;
  armed?: boolean;
  minPersonnel?: number;
  maxPersonnel?: number | null;
  coverageStates?: string[];
  coverageCities?: string[];
  depositPercent?: number;
  cancellationPolicy?: string | null;
  qualifications?: string[];
}

function validateDetailInput(input: SecurityListingDetailInput) {
  if (!isSecurityServiceType(input.serviceType)) throw createError(400, 'SERVICE_TYPE_UNKNOWN', 'Unknown security service type');
  const country = normalizeCountryCode(input.countryCode);
  if (!country) throw createError(400, 'COUNTRY_INVALID', 'A two-letter ISO country code is required');
  const min = Math.max(1, Math.min(5000, input.minPersonnel ?? 1));
  const max = input.maxPersonnel == null ? null : Math.max(min, Math.min(5000, input.maxPersonnel));
  return {
    country,
    data: {
      service_type: input.serviceType,
      country_code: country,
      armed: Boolean(input.armed),
      min_personnel: min,
      max_personnel: max,
      coverage_states: (input.coverageStates ?? []).map((s) => s.trim()).filter(Boolean),
      coverage_cities: (input.coverageCities ?? []).map((s) => s.trim()).filter(Boolean),
      deposit_percent: Math.max(0, Math.min(100, Math.trunc(input.depositPercent ?? 0))),
      cancellation_policy: input.cancellationPolicy ?? null,
      qualifications: (input.qualifications ?? []).map((s) => s.trim()).filter(Boolean),
    },
  };
}

/**
 * Attach/replace the security detail for a SERVICE product the vendor owns.
 * The vendor must be eligible for the detail's service type + country.
 */
export async function upsertSecurityListingDetail(vendorId: number, productId: number, input: SecurityListingDetailInput) {
  const vendor = await resolveProductVendor(vendorId);
  const { data } = validateDetailInput(input);
  await assertVendorCanTradeSecurity(vendorId, { serviceType: data.service_type, countryCode: data.country_code, armed: data.armed });
  const product = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.product.findUnique({ where: { id: productId }, select: { id: true, vendor_id: true, product_type: true } }));
  if (!product) throw createError(404, 'NOT_FOUND', 'Listing not found');
  if (product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only manage your own listings');
  if (product.product_type !== 'SERVICE') throw createError(400, 'TYPE_MISMATCH', 'Security details apply to service listings only');
  return withTenantContext(productVendorContext(vendor.tenant_id, vendorId), (dbtx) =>
    dbtx.securityListingDetail.upsert({
      where: { product_id: productId },
      update: { ...data, vendor_id: vendorId, status: 'ACTIVE' },
      create: withTenantId({ product_id: productId, vendor_id: vendorId, ...data, status: 'ACTIVE' }),
    }));
}

export async function listSecurityListings(query: {
  countryCode?: string;
  serviceType?: string;
  city?: string;
  state?: string;
  limit?: number;
} = {}) {
  const details = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityListingDetail.findMany({
      where: {
        status: 'ACTIVE',
        ...(query.countryCode ? { country_code: normalizeCountryCode(query.countryCode) ?? '__' } : {}),
        ...(query.serviceType ? { service_type: query.serviceType } : {}),
        product: { status: 'ACTIVE', product_type: 'SERVICE' },
      },
      include: {
        product: {
          select: {
            id: true, name: true, description: true, price: true, currency: true, images: true,
            average_rating: true, rating_count: true, vendor_id: true,
            service_extension: { select: { headline: true, pricing_unit: true, city_name: true, state_name: true, country_name: true } },
          },
        },
      },
      orderBy: { updated_at: 'desc' },
      take: Math.max(1, Math.min(100, query.limit ?? 50)),
    }));
  // Re-check live eligibility per provider — an ACTIVE detail row is never
  // sufficient evidence on its own (licences lapse between sweeps).
  const vendorIds = [...new Set(details.map((d) => d.vendor_id))];
  const verifications = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityProviderVerification.findMany({
      where: { vendor_id: { in: vendorIds } },
      include: { documents: { where: { status: 'APPROVED' }, select: { document_type: true, status: true, expires_at: true } } },
    }));
  const byVendor = new Map(verifications.map((v) => [v.vendor_id, v]));
  const policies = new Map<string, Awaited<ReturnType<typeof getSecurityPolicy>>>();
  const now = new Date();
  const visible = [];
  for (const detail of details) {
    if (query.city && detail.coverage_cities.length && !detail.coverage_cities.some((c) => c.toLowerCase() === query.city!.toLowerCase())) continue;
    if (query.state && detail.coverage_states.length && !detail.coverage_states.some((c) => c.toLowerCase() === query.state!.toLowerCase())) continue;
    if (!policies.has(detail.country_code)) policies.set(detail.country_code, await getSecurityPolicy(detail.country_code));
    const verification = byVendor.get(detail.vendor_id);
    const decision = evaluateSecurityEligibility({
      policy: policies.get(detail.country_code),
      verification,
      documents: verification?.documents ?? [],
      serviceType: detail.service_type,
      countryCode: detail.country_code,
      armed: detail.armed,
      at: now,
    });
    if (!decision.allowed) continue;
    visible.push({
      id: detail.product.id,
      name: detail.product.name,
      headline: detail.product.service_extension?.headline ?? detail.product.name,
      description: detail.product.description,
      price: Number(detail.product.price),
      currency: detail.product.currency,
      pricingUnit: detail.product.service_extension?.pricing_unit ?? 'PROJECT',
      image: (detail.product.images as { images?: string[] } | null)?.images?.[0] ?? null,
      rating: Number(detail.product.average_rating),
      ratingCount: detail.product.rating_count,
      url: `/services/listings/${detail.product.id}`,
      serviceCategory: PRIVATE_SECURITY_CATEGORY_SLUG,
      security: {
        serviceType: detail.service_type,
        countryCode: detail.country_code,
        armed: detail.armed,
        minPersonnel: detail.min_personnel,
        maxPersonnel: detail.max_personnel,
        coverageStates: detail.coverage_states,
        coverageCities: detail.coverage_cities,
        depositPercent: detail.deposit_percent,
        cancellationPolicy: detail.cancellation_policy,
        qualifications: detail.qualifications,
      },
      provider: {
        vendorId: detail.vendor_id,
        legalName: verification?.legal_name ?? null,
        licenceIssuer: verification?.licence_issuer ?? null,
        licenceExpiresAt: verification?.licence_expires_at ?? null,
      },
    });
  }
  return visible;
}

/** Used by professionalService: is this security listing openly bookable? */
export async function assertSecurityListingBookable(productId: number) {
  const detail = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityListingDetail.findUnique({ where: { product_id: productId } }));
  if (!detail) {
    throw createError(403, 'SECURITY_DETAIL_MISSING', 'This security listing is missing its regulated-service details and cannot be booked');
  }
  if (detail.status !== 'ACTIVE') throw createError(403, 'SECURITY_LISTING_SUSPENDED', 'This security listing is suspended');
  await assertVendorCanTradeSecurity(detail.vendor_id, {
    serviceType: detail.service_type,
    countryCode: detail.country_code,
    armed: detail.armed,
  });
  return detail;
}

/* ------------------------------------------------------------------ *
 * Hire requests + quotes
 * ------------------------------------------------------------------ */

type RequestRow = Prisma.SecurityHireRequestGetPayload<object>;
type QuoteRow = Prisma.SecurityHireQuoteGetPayload<object>;
type AssignmentRow = Prisma.SecurityAssignmentGetPayload<object>;

export interface ViewerCtx {
  viewerId: number | null;
  viewerRole?: string | null;
}

export function serializeRequest(
  row: RequestRow & { quotes?: QuoteRow[]; assignment?: (AssignmentRow & { order_status?: string }) | null },
  viewer: ViewerCtx,
  acceptedVendorId?: number | null,
) {
  const assignment = row.assignment ?? null;
  const canSee = canSeeExactLocation({
    viewerId: viewer.viewerId,
    viewerRole: viewer.viewerRole,
    customerId: row.customer_id,
    acceptedVendorId: acceptedVendorId ?? assignment?.vendor_id ?? null,
    assignmentStatus: assignment?.status ?? null,
  });
  return {
    id: row.id,
    customerId: row.customer_id,
    serviceType: row.service_type,
    title: row.title,
    description: row.description,
    personnelCount: row.personnel_count,
    arrangement: row.arrangement,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    timezone: row.timezone,
    location: {
      countryCode: row.country_code,
      state: row.state_name,
      city: row.city_name,
      area: row.area_name,
      exactAddress: canSee ? row.service_address : null,
      exactAddressRestricted: !canSee && Boolean(row.service_address),
    },
    budgetAmount: row.budget_amount != null ? Number(row.budget_amount) : null,
    budgetCurrency: row.budget_currency,
    requiredQualifications: row.required_qualifications,
    armedRequested: row.armed_requested,
    targetVendorId: row.target_vendor_id,
    targetProductId: row.target_product_id,
    status: row.status,
    acceptedQuoteId: row.accepted_quote_id,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.quotes ? { quotes: row.quotes.map((q) => serializeQuote(q)) } : {}),
    ...(assignment ? { assignment: serializeAssignment(assignment) } : {}),
  };
}

export function serializeQuote(row: QuoteRow) {
  return {
    id: row.id,
    requestId: row.request_id,
    vendorId: row.vendor_id,
    productId: row.product_id,
    totalPrice: Number(row.total_price),
    depositAmount: Number(row.deposit_amount),
    currency: row.currency,
    personnelCount: row.personnel_count,
    terms: row.terms,
    cancellationPolicy: row.cancellation_policy,
    notes: row.notes,
    validUntil: row.valid_until,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function serializeAssignment(row: AssignmentRow & { order_status?: string }, viewer?: ViewerCtx) {
  const isPartyOrAdmin = !viewer
    || (viewer.viewerRole ? PLATFORM_ROLES.includes(viewer.viewerRole) : false)
    || viewer.viewerId === row.customer_id
    || viewer.viewerId === row.vendor_id;
  return {
    id: row.id,
    requestId: row.request_id,
    quoteId: row.quote_id,
    orderId: row.order_id,
    orderStatus: row.order_status ?? null,
    orderUrl: `/orders?id=${row.order_id}`,
    customerId: row.customer_id,
    vendorId: row.vendor_id,
    productId: row.product_id,
    serviceType: row.service_type,
    status: row.status,
    agreedPrice: Number(row.agreed_price),
    depositAmount: Number(row.deposit_amount),
    currency: row.currency,
    personnelCount: row.personnel_count,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    assignedPersonnel: isPartyOrAdmin ? row.assigned_personnel : [],
    terms: row.terms_snapshot,
    providerStartedAt: row.provider_started_at,
    completionClaimedAt: row.completion_claimed_at,
    customerConfirmedAt: row.customer_confirmed_at,
    cancelledAt: row.cancelled_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface CreateHireRequestInput {
  serviceType: string;
  title: string;
  description?: string;
  personnelCount: number;
  arrangement?: string;
  startsAt: string;
  endsAt: string;
  timezone?: string;
  countryCode: string;
  stateName?: string;
  cityName?: string;
  areaName?: string;
  serviceAddress?: string;
  budgetAmount?: number;
  budgetCurrency?: string;
  requiredQualifications?: string[];
  armedRequested?: boolean;
  targetVendorId?: number;
  targetProductId?: number;
}

export async function createHireRequest(customerId: number, input: CreateHireRequestInput, idempotencyKey?: string) {
  await assertFeatureEnabled(FEATURE_KEYS.COMMERCE_PRIVATE_SECURITY_HIRE);
  const country = normalizeCountryCode(input.countryCode) ?? '';
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    throw createError(400, 'INVALID_DATE', 'startsAt and endsAt must be valid dates');
  }
  const arrangement = (input.arrangement ?? 'ONE_TIME').toUpperCase();
  if (!(SECURITY_ARRANGEMENTS as readonly string[]).includes(arrangement)) {
    throw createError(400, 'ARRANGEMENT_INVALID', `arrangement must be one of: ${SECURITY_ARRANGEMENTS.join(', ')}`);
  }
  const policy = await getSecurityPolicy(country);
  const decision = evaluateHireRequestPolicy({
    policy,
    serviceType: input.serviceType,
    countryCode: country,
    armed: input.armedRequested,
    personnelCount: input.personnelCount,
    startsAt,
    endsAt,
  });
  if (!decision.allowed) {
    throw createError(422, 'SECURITY_REQUEST_NOT_ALLOWED', `This security request cannot be opened: ${decision.reasons.join(', ')}`);
  }
  if (input.targetVendorId) {
    await assertVendorCanTradeSecurity(input.targetVendorId, {
      serviceType: input.serviceType, countryCode: country, armed: input.armedRequested,
    });
  }
  if (input.targetProductId) {
    const detail = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
      dbtx.securityListingDetail.findUnique({ where: { product_id: input.targetProductId } }));
    if (!detail || detail.status !== 'ACTIVE' || detail.service_type !== input.serviceType) {
      throw createError(400, 'SECURITY_LISTING_MISMATCH', 'The selected listing does not offer this security service type');
    }
    if (input.targetVendorId && detail.vendor_id !== input.targetVendorId) {
      throw createError(400, 'SECURITY_LISTING_MISMATCH', 'The selected listing does not belong to the invited provider');
    }
  }

  if (idempotencyKey) {
    const existing = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
      dbtx.securityHireRequest.findUnique({ where: { idempotency_key: idempotencyKey } }));
    if (existing) {
      if (existing.customer_id !== customerId) throw createError(409, 'IDEMPOTENCY_KEY_CONFLICT', 'This idempotency key belongs to another customer');
      return serializeRequest(existing, { viewerId: customerId });
    }
  }

  const tenantId = (await resolveUserTenant(customerId)).tenant_id;
  const row = await withTenantContext(recordContext(tenantId, customerId), (dbtx) =>
    dbtx.securityHireRequest.create({
      data: withTenantId({
        customer_id: customerId,
        service_type: input.serviceType,
        title: input.title.trim(),
        description: input.description ?? null,
        personnel_count: input.personnelCount,
        arrangement,
        starts_at: startsAt,
        ends_at: endsAt,
        timezone: input.timezone ?? 'Africa/Lagos',
        country_code: country,
        state_name: input.stateName ?? null,
        city_name: input.cityName ?? null,
        area_name: input.areaName ?? null,
        service_address: input.serviceAddress ?? null,
        budget_amount: input.budgetAmount != null ? new Prisma.Decimal(input.budgetAmount) : null,
        budget_currency: (input.budgetCurrency ?? 'NGN').toUpperCase().slice(0, 3),
        required_qualifications: (input.requiredQualifications ?? []).map((s) => s.trim()).filter(Boolean),
        armed_requested: Boolean(input.armedRequested),
        target_vendor_id: input.targetVendorId ?? null,
        target_product_id: input.targetProductId ?? null,
        status: 'OPEN',
        idempotency_key: idempotencyKey ?? null,
        expires_at: startsAt,
      }),
    }));
  if (input.targetVendorId) {
    await notifySafe(input.targetVendorId, 'MARKETPLACE', 'New security hire request',
      `A customer invited you to quote for “${row.title}” (${row.service_type}) in ${row.city_name ?? row.country_code}.`,
      { eventKey: `security-request:${row.id}:target:${input.targetVendorId}` });
  }
  return serializeRequest(row, { viewerId: customerId });
}

async function loadRequest(requestId: number, includeQuotes = false) {
  return withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityHireRequest.findUnique({
      where: { id: requestId },
      include: {
        ...(includeQuotes ? { quotes: { orderBy: { created_at: 'desc' as const } } } : {}),
        assignment: true,
      },
    }));
}

export async function getRequestForViewer(requestId: number, viewer: ViewerCtx & { roleName?: string }) {
  const row = await loadRequest(requestId, true);
  if (!row) throw createError(404, 'NOT_FOUND', 'Security hire request not found');
  const isAdmin = viewer.viewerRole ? PLATFORM_ROLES.includes(viewer.viewerRole) : false;
  const isCustomer = viewer.viewerId === row.customer_id;
  const vendorQuote = row.quotes?.find((q) => q.vendor_id === viewer.viewerId);
  const isInvolvedVendor = Boolean(vendorQuote) || row.target_vendor_id === viewer.viewerId || row.assignment?.vendor_id === viewer.viewerId;
  if (!isAdmin && !isCustomer && !isInvolvedVendor) {
    // A verified vendor may view an OPEN, untargeted (or self-targeted)
    // brief to decide whether to quote — with the address redacted and
    // without other vendors' quotes.
    if (row.status !== 'OPEN' || (row.target_vendor_id != null && row.target_vendor_id !== viewer.viewerId)) {
      throw createError(404, 'NOT_FOUND', 'Security hire request not found');
    }
    const verification = viewer.viewerId ? await loadVerification(viewer.viewerId) : null;
    if (!verification || verification.status !== 'APPROVED') throw createError(404, 'NOT_FOUND', 'Security hire request not found');
  }
  const acceptedVendorId = row.assignment?.vendor_id
    ?? row.quotes?.find((q) => q.id === row.accepted_quote_id)?.vendor_id
    ?? null;
  const view = serializeRequest(row, viewer, acceptedVendorId);
  if (!isAdmin && !isCustomer) {
    view.quotes = (row.quotes ?? []).filter((q) => q.vendor_id === viewer.viewerId).map((q) => serializeQuote(q));
  }
  return view;
}

export async function listMyRequests(customerId: number) {
  const rows = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityHireRequest.findMany({
      where: { customer_id: customerId },
      include: { quotes: { orderBy: { created_at: 'desc' } }, assignment: true },
      orderBy: { created_at: 'desc' },
      take: 100,
    }));
  return rows.map((row) => serializeRequest(row, { viewerId: customerId }, row.assignment?.vendor_id ?? null));
}

/** Open briefs a verified vendor may quote on (address always redacted). */
export async function listOpenRequestsForVendor(vendorId: number, query: { serviceType?: string; limit?: number } = {}) {
  const verification = await loadVerification(vendorId);
  if (!verification || verification.status !== 'APPROVED') {
    throw createError(403, 'SECURITY_NOT_ELIGIBLE', 'Only verified security providers can browse hire requests');
  }
  const country = normalizeCountryCode(verification.country_code) ?? '';
  const policy = await getSecurityPolicy(country);
  const tradable = verification.approved_service_types.filter((serviceType) =>
    evaluateSecurityEligibility({ policy, verification, documents: verification.documents, serviceType, countryCode: country }).allowed);
  if (!tradable.length) return [];
  const rows = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityHireRequest.findMany({
      where: {
        status: 'OPEN',
        country_code: country,
        service_type: { in: query.serviceType ? [query.serviceType] : tradable },
        OR: [{ target_vendor_id: null }, { target_vendor_id: vendorId }],
        starts_at: { gt: new Date() },
      },
      orderBy: { created_at: 'desc' },
      take: Math.max(1, Math.min(100, query.limit ?? 50)),
    }));
  return rows.map((row) => serializeRequest(row, { viewerId: vendorId }, null));
}

export async function cancelRequest(customerId: number, requestId: number, reason?: string) {
  const row = await loadRequest(requestId);
  if (!row) throw createError(404, 'NOT_FOUND', 'Security hire request not found');
  if (row.customer_id !== customerId) throw createError(403, 'FORBIDDEN', 'Only the customer can cancel this request');
  if (row.assignment) throw createError(409, 'ASSIGNMENT_EXISTS', 'This request is booked — cancel the assignment instead');
  const updated = await withTenantContext(recordContext(row.tenant_id, customerId), async (dbtx) => {
    const claimed = await dbtx.securityHireRequest.updateMany({
      where: { id: requestId, status: 'OPEN' },
      data: { status: 'CANCELLED', cancelled_at: new Date(), cancellation_reason: reason ?? null },
    });
    if (claimed.count === 0) throw createError(409, 'STATE_CHANGED', 'This request is no longer open');
    await dbtx.securityHireQuote.updateMany({ where: { request_id: requestId, status: 'PENDING' }, data: { status: 'WITHDRAWN' } });
    return dbtx.securityHireRequest.findUniqueOrThrow({ where: { id: requestId } });
  });
  return serializeRequest(updated, { viewerId: customerId });
}

export interface SubmitQuoteInput {
  productId: number;
  totalPrice: number;
  depositAmount?: number;
  currency?: string;
  personnelCount: number;
  terms?: string;
  cancellationPolicy?: string;
  notes?: string;
  validUntil?: string;
}

export async function submitQuote(vendorId: number, requestId: number, input: SubmitQuoteInput) {
  const vendor = await resolveProductVendor(vendorId);
  const request = await loadRequest(requestId);
  if (!request) throw createError(404, 'NOT_FOUND', 'Security hire request not found');
  if (request.status !== 'OPEN') throw createError(409, 'REQUEST_NOT_OPEN', 'This request is no longer open for quotes');
  if (request.starts_at.getTime() <= Date.now()) throw createError(409, 'REQUEST_EXPIRED', 'This request has already started');
  if (request.target_vendor_id != null && request.target_vendor_id !== vendorId) {
    throw createError(403, 'FORBIDDEN', 'This request was sent to a specific provider');
  }
  await assertVendorCanTradeSecurity(vendorId, {
    serviceType: request.service_type,
    countryCode: request.country_code,
    armed: request.armed_requested,
  });
  const detail = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityListingDetail.findUnique({ where: { product_id: input.productId } }));
  if (!detail || detail.vendor_id !== vendorId || detail.status !== 'ACTIVE') {
    throw createError(400, 'SECURITY_LISTING_REQUIRED', 'Quote through one of your active security listings');
  }
  if (detail.service_type !== request.service_type) {
    throw createError(400, 'SECURITY_LISTING_MISMATCH', 'That listing does not offer the requested service type');
  }
  if (input.personnelCount < detail.min_personnel || (detail.max_personnel != null && input.personnelCount > detail.max_personnel)) {
    throw createError(400, 'PERSONNEL_OUT_OF_RANGE', 'Personnel count is outside the range this listing offers');
  }
  const validUntil = input.validUntil ? new Date(input.validUntil) : null;
  if (validUntil && Number.isNaN(validUntil.getTime())) throw createError(400, 'INVALID_DATE', 'validUntil must be a valid date');
  const amounts = validateQuoteAmounts({
    totalPrice: input.totalPrice,
    depositAmount: input.depositAmount,
    personnelCount: input.personnelCount,
    validUntil,
  });
  if (!amounts.allowed) throw createError(400, 'QUOTE_INVALID', `Invalid quote: ${amounts.reasons.join(', ')}`);

  const data = {
    product_id: input.productId,
    total_price: new Prisma.Decimal(input.totalPrice),
    deposit_amount: new Prisma.Decimal(input.depositAmount ?? 0),
    currency: (input.currency ?? request.budget_currency ?? 'NGN').toUpperCase().slice(0, 3),
    personnel_count: input.personnelCount,
    terms: input.terms ?? null,
    cancellation_policy: input.cancellationPolicy ?? detail.cancellation_policy,
    notes: input.notes ?? null,
    valid_until: validUntil,
    status: 'PENDING',
  };
  const quote = await withTenantContext(productVendorContext(vendor.tenant_id, vendorId), async (dbtx) => {
    const existing = await dbtx.securityHireQuote.findUnique({
      where: { request_id_vendor_id: { request_id: requestId, vendor_id: vendorId } },
    }).catch(() => null);
    if (existing && existing.status !== 'PENDING') {
      throw createError(409, 'QUOTE_FINALISED', 'Your quote on this request can no longer be changed');
    }
    return dbtx.securityHireQuote.upsert({
      where: { request_id_vendor_id: { request_id: requestId, vendor_id: vendorId } },
      update: data,
      create: withTenantId({ request_id: requestId, vendor_id: vendorId, ...data }),
    });
  });
  await notifySafe(request.customer_id, 'MARKETPLACE', 'New security quote received',
    `A verified provider quoted ${quote.currency} ${Number(quote.total_price).toLocaleString()} for “${request.title}”.`,
    { eventKey: `security-quote:${quote.id}:${quote.updated_at.getTime()}` });
  return serializeQuote(quote);
}

export async function listMyQuotes(vendorId: number) {
  const rows = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityHireQuote.findMany({
      where: { vendor_id: vendorId },
      include: { request: { select: { id: true, title: true, service_type: true, status: true, starts_at: true, city_name: true, country_code: true } } },
      orderBy: { created_at: 'desc' },
      take: 100,
    }));
  return rows.map((row) => ({
    ...serializeQuote(row),
    requestTitle: row.request.title,
    requestStatus: row.request.status,
    serviceType: row.request.service_type,
    startsAt: row.request.starts_at,
    city: row.request.city_name,
    countryCode: row.request.country_code,
  }));
}

export async function withdrawQuote(vendorId: number, quoteId: number) {
  const quote = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityHireQuote.findUnique({ where: { id: quoteId } }));
  if (!quote || quote.vendor_id !== vendorId) throw createError(404, 'NOT_FOUND', 'Quote not found');
  const updated = await withTenantContext(recordContext(quote.tenant_id, vendorId), async (dbtx) => {
    const claimed = await dbtx.securityHireQuote.updateMany({
      where: { id: quoteId, status: 'PENDING' },
      data: { status: 'WITHDRAWN', responded_at: new Date() },
    });
    if (claimed.count === 0) throw createError(409, 'STATE_CHANGED', 'This quote can no longer be withdrawn');
    return dbtx.securityHireQuote.findUniqueOrThrow({ where: { id: quoteId } });
  });
  return serializeQuote(updated);
}

export async function rejectQuote(customerId: number, quoteId: number) {
  const quote = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityHireQuote.findUnique({ where: { id: quoteId }, include: { request: { select: { customer_id: true } } } }));
  if (!quote) throw createError(404, 'NOT_FOUND', 'Quote not found');
  if (quote.request.customer_id !== customerId) throw createError(403, 'FORBIDDEN', 'Only the customer can reject this quote');
  const updated = await withTenantContext(recordContext(quote.tenant_id, customerId), async (dbtx) => {
    const claimed = await dbtx.securityHireQuote.updateMany({
      where: { id: quoteId, status: 'PENDING' },
      data: { status: 'REJECTED', responded_at: new Date() },
    });
    if (claimed.count === 0) throw createError(409, 'STATE_CHANGED', 'This quote can no longer be rejected');
    return dbtx.securityHireQuote.findUniqueOrThrow({ where: { id: quoteId } });
  });
  return serializeQuote(updated);
}

/* ------------------------------------------------------------------ *
 * Accepting a quote -> existing Order + assignment
 * ------------------------------------------------------------------ */

export async function acceptQuote(customerId: number, quoteId: number, input: { paymentMethod?: string } = {}) {
  const existingAssignment = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityAssignment.findUnique({ where: { quote_id: quoteId } }));
  if (existingAssignment) {
    if (existingAssignment.customer_id !== customerId) throw createError(403, 'FORBIDDEN', 'This assignment belongs to another customer');
    return { assignment: serializeAssignment(existingAssignment), orderId: existingAssignment.order_id, replayed: true };
  }

  const quote = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityHireQuote.findUnique({ where: { id: quoteId }, include: { request: true } }));
  if (!quote) throw createError(404, 'NOT_FOUND', 'Quote not found');
  const request = quote.request;
  if (request.customer_id !== customerId) throw createError(403, 'FORBIDDEN', 'Only the customer can accept this quote');
  if (!quote.product_id) throw createError(409, 'QUOTE_INCOMPLETE', 'This quote is not linked to a security listing');
  if (quote.valid_until && quote.valid_until.getTime() <= Date.now()) {
    throw createError(409, 'QUOTE_EXPIRED', 'This quote has expired — ask the provider to re-quote');
  }
  // Eligibility is re-checked at acceptance: approval at quote time is not
  // enough if a licence has since lapsed or the provider was suspended.
  await assertVendorCanTradeSecurity(quote.vendor_id, {
    serviceType: request.service_type,
    countryCode: request.country_code,
    armed: request.armed_requested,
  });

  // Claim quote + request atomically (exactly one accepted quote per request).
  await withTenantContext(recordContext(request.tenant_id, customerId), async (dbtx) => {
    const quoteClaim = await dbtx.securityHireQuote.updateMany({
      where: { id: quoteId, status: 'PENDING' },
      data: { status: 'ACCEPTED', responded_at: new Date() },
    });
    if (quoteClaim.count === 0) throw createError(409, 'QUOTE_NO_LONGER_AVAILABLE', 'This quote is no longer available');
    const requestClaim = await dbtx.securityHireRequest.updateMany({
      where: { id: request.id, status: 'OPEN', accepted_quote_id: null },
      data: { status: 'ACCEPTED', accepted_quote_id: quoteId },
    });
    if (requestClaim.count === 0) throw createError(409, 'REQUEST_NO_LONGER_OPEN', 'This request already has an accepted quote');
    await dbtx.securityHireQuote.updateMany({
      where: { request_id: request.id, status: 'PENDING' },
      data: { status: 'REJECTED', responded_at: new Date() },
    });
  });

  let order: { id: number };
  try {
    order = await createOrder({
      customerId,
      vendorId: quote.vendor_id,
      items: [{
        productId: quote.product_id,
        productName: request.title,
        quantity: 1,
        unitPrice: Number(quote.total_price),
      }],
      paymentMethod: input.paymentMethod ?? 'WALLET',
      currency: quote.currency,
      // Coarse location only on the order row; the exact address stays on
      // the hire request behind its redaction rule.
      shippingAddress: { city: request.city_name, state: request.state_name, country: request.country_code, area: request.area_name },
      notes: `Private Security Hire assignment for request #${request.id} (${request.service_type})`,
      idempotencyKey: `security-quote:${quoteId}`,
      securityQuote: { quoteId, unitPrice: Number(quote.total_price) },
    });
  } catch (error) {
    // Compensate the claim so the customer can choose another provider.
    await withTenantContext(recordContext(request.tenant_id, customerId), async (dbtx) => {
      await dbtx.securityHireRequest.updateMany({
        where: { id: request.id, status: 'ACCEPTED', accepted_quote_id: quoteId },
        data: { status: 'OPEN', accepted_quote_id: null },
      });
      await dbtx.securityHireQuote.updateMany({
        where: { id: quoteId, status: 'ACCEPTED' },
        data: { status: 'PENDING', responded_at: null },
      });
    }).catch(() => undefined);
    throw error;
  }

  const assignment = await withTenantContext(recordContext(request.tenant_id, customerId), (dbtx) =>
    dbtx.securityAssignment.create({
      data: withTenantId({
        request_id: request.id,
        quote_id: quoteId,
        order_id: order.id,
        customer_id: customerId,
        vendor_id: quote.vendor_id,
        product_id: quote.product_id!,
        service_type: request.service_type,
        status: 'PENDING_PAYMENT',
        agreed_price: quote.total_price,
        deposit_amount: quote.deposit_amount,
        currency: quote.currency,
        personnel_count: quote.personnel_count,
        starts_at: request.starts_at,
        ends_at: request.ends_at,
        terms_snapshot: asJson({
          terms: quote.terms,
          cancellationPolicy: quote.cancellation_policy,
          arrangement: request.arrangement,
          timezone: request.timezone,
          requiredQualifications: request.required_qualifications,
          armedRequested: request.armed_requested,
          paymentTerms: 'FULL_AMOUNT_HELD_IN_ESCROW_UNTIL_VERIFIED_COMPLETION',
        }),
      }),
    }));
  await withTenantContext(recordContext(request.tenant_id, customerId), (dbtx) =>
    dbtx.securityHireRequest.update({ where: { id: request.id }, data: { status: 'BOOKED' } }));

  await notifySafe(quote.vendor_id, 'ORDER', 'Security quote accepted',
    `Your quote for “${request.title}” was accepted. The exact service address is now visible on the assignment. Payment is held in escrow until verified completion.`,
    { eventKey: `security-assignment:${assignment.id}:accepted` });
  await notifySafe(customerId, 'ORDER', 'Security assignment booked',
    `Complete payment for order #${order.id} to confirm your security assignment. Funds stay in escrow until you confirm completion.`,
    { eventKey: `security-assignment:${assignment.id}:booked` });
  return { assignment: serializeAssignment(assignment), orderId: order.id, replayed: false };
}

/* ------------------------------------------------------------------ *
 * Assignment lifecycle
 * ------------------------------------------------------------------ */

async function loadAssignment(assignmentId: number) {
  return withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        order: { select: { id: true, status: true, order_number: true, dispute: { select: { id: true, status: true } }, escrow: { select: { id: true, status: true } } } },
        request: { select: { id: true, title: true, country_code: true } },
      },
    }));
}

/** PENDING_PAYMENT -> CONFIRMED once the linked order is actually paid. */
export async function syncAssignmentPaymentState(assignmentId: number) {
  const row = await loadAssignment(assignmentId);
  if (!row) throw createError(404, 'NOT_FOUND', 'Assignment not found');
  if (row.status === 'PENDING_PAYMENT' && PAID_ORDER_STATUSES.includes(String(row.order.status))) {
    const updated = await withTenantContext(recordContext(row.tenant_id, null), async (dbtx) => {
      await dbtx.securityAssignment.updateMany({ where: { id: assignmentId, status: 'PENDING_PAYMENT' }, data: { status: 'CONFIRMED' } });
      return dbtx.securityAssignment.findUniqueOrThrow({ where: { id: assignmentId } });
    });
    return { ...updated, order_status: String(row.order.status) };
  }
  return { ...row, order_status: String(row.order.status) };
}

async function transitionAssignment(
  assignmentId: number,
  actor: { id: number; role: string },
  to: string,
  extra: Record<string, unknown> = {},
) {
  const row = await loadAssignment(assignmentId);
  if (!row) throw createError(404, 'NOT_FOUND', 'Assignment not found');
  const relation = actorRelationFor({ actorId: actor.id, actorRole: actor.role, customerId: row.customer_id, vendorId: row.vendor_id });
  if (!assignmentTransitionAllowed(row.status, to, relation)) {
    throw createError(409, 'ASSIGNMENT_TRANSITION_NOT_ALLOWED', `A ${relation.toLowerCase()} cannot move an assignment from ${row.status} to ${to}`);
  }
  const updated = await withTenantContext(recordContext(row.tenant_id, actor.id), async (dbtx) => {
    const claimed = await dbtx.securityAssignment.updateMany({
      where: { id: assignmentId, status: row.status },
      data: { status: to, ...extra } as never,
    });
    if (claimed.count === 0) throw createError(409, 'STATE_CHANGED', 'Assignment state changed concurrently — refresh and retry');
    return dbtx.securityAssignment.findUniqueOrThrow({ where: { id: assignmentId } });
  });
  return { row, updated, relation };
}

export async function vendorStartAssignment(
  vendorId: number,
  assignmentId: number,
  input: { assignedPersonnel?: Array<{ name: string; licenceNumber?: string }> } = {},
) {
  const synced = await syncAssignmentPaymentState(assignmentId);
  if (synced.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Only the assigned provider can start this assignment');
  if (synced.status !== 'CONFIRMED') {
    throw createError(409, 'ASSIGNMENT_NOT_CONFIRMED', synced.status === 'PENDING_PAYMENT'
      ? 'The customer has not completed payment yet'
      : `Assignment is ${synced.status}`);
  }
  const personnel = (input.assignedPersonnel ?? []).slice(0, 500).map((p) => ({
    name: String(p.name ?? '').trim(),
    licenceNumber: p.licenceNumber ? String(p.licenceNumber).trim() : null,
  })).filter((p) => p.name);
  const { updated } = await transitionAssignment(assignmentId, { id: vendorId, role: 'VENDOR' }, 'IN_PROGRESS', {
    provider_started_at: new Date(),
    ...(personnel.length ? { assigned_personnel: asJson(personnel) } : {}),
  });
  await notifySafe(updated.customer_id, 'ORDER', 'Security assignment started',
    'Your security provider has started the assignment. Confirm completion only after the service is fully delivered.',
    { eventKey: `security-assignment:${assignmentId}:started` });
  return serializeAssignment(updated);
}

/**
 * Provider completion CLAIM. Deliberately does not touch the order, escrow
 * or payout: it only asks the customer to confirm.
 */
export async function claimAssignmentCompletion(vendorId: number, assignmentId: number, note?: string) {
  const { updated } = await transitionAssignment(assignmentId, { id: vendorId, role: 'VENDOR' }, 'COMPLETION_CLAIMED', {
    completion_claimed_at: new Date(),
    completion_claim_note: note ?? null,
  });
  await notifySafe(updated.customer_id, 'ORDER', 'Provider says the assignment is complete',
    'Please confirm completion if the security service was delivered as agreed — your confirmation releases the escrowed payment. If anything is wrong, open a dispute instead.',
    { eventKey: `security-assignment:${assignmentId}:claimed:${updated.completion_claimed_at?.getTime()}` });
  return serializeAssignment(updated);
}

export async function rejectCompletionClaim(customerId: number, assignmentId: number, reason?: string) {
  const { updated } = await transitionAssignment(assignmentId, { id: customerId, role: 'CUSTOMER' }, 'IN_PROGRESS', {
    completion_claim_note: reason ? `Claim rejected: ${reason}` : 'Claim rejected by customer',
  });
  await notifySafe(updated.vendor_id, 'ORDER', 'Completion claim not confirmed',
    `The customer has not confirmed completion${reason ? `: ${reason}` : ''}. The assignment remains in progress and escrowed funds stay held.`,
    { eventKey: `security-assignment:${assignmentId}:claim-rejected:${Date.now()}` });
  return serializeAssignment(updated);
}

/**
 * Customer/administrator completion confirmation — the ONLY security-hire
 * path into order completion and payout evaluation (via the existing
 * vendorPayout.confirmCompletion, which itself rejects vendor actors).
 */
export async function confirmAssignmentCompletion(
  actor: { id: number; role: string },
  assignmentId: number,
  note?: string,
) {
  const row = await loadAssignment(assignmentId);
  if (!row) throw createError(404, 'NOT_FOUND', 'Assignment not found');
  const gate = completionReleaseAllowed({
    assignmentStatus: row.status,
    orderStatus: String(row.order.status),
    disputeStatus: row.order.dispute?.status ?? null,
    actorId: actor.id,
    actorRole: actor.role,
    customerId: row.customer_id,
    vendorId: row.vendor_id,
  });
  if (!gate.allowed) {
    throw createError(gate.reasons.includes('VENDOR_CANNOT_CONFIRM_OWN_COMPLETION') ? 403 : 409,
      'COMPLETION_NOT_ALLOWED', `Completion cannot be confirmed: ${gate.reasons.join(', ')}`);
  }
  const { confirmCompletion } = await import('./vendorPayout.service.js');
  const confirmation = await confirmCompletion({
    orderId: row.order_id,
    actorId: actor.id,
    actorRole: actor.role,
    note: note ?? `Security assignment #${assignmentId} completion confirmed`,
  });
  const updated = await withTenantContext(recordContext(row.tenant_id, actor.id), async (dbtx) => {
    await dbtx.securityAssignment.updateMany({
      where: { id: assignmentId, status: { in: ['IN_PROGRESS', 'COMPLETION_CLAIMED', 'CONFIRMED'] } },
      data: { status: 'COMPLETED', customer_confirmed_at: new Date() },
    });
    await dbtx.securityHireRequest.updateMany({ where: { id: row.request_id }, data: { status: 'COMPLETED' } });
    return dbtx.securityAssignment.findUniqueOrThrow({ where: { id: assignmentId } });
  });
  // Reflect the completed job on the provider's professional profile stats.
  await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.professionalServiceProfile.updateMany({
      where: { user_id: row.vendor_id },
      data: { completed_jobs: { increment: 1 } },
    })).catch(() => undefined);
  await recordAdminAudit(actor.id, 'security_assignment_completed', 'security_assignment', assignmentId, {
    orderId: row.order_id, confirmation,
  });
  await notifySafe(row.vendor_id, 'ORDER', 'Assignment completion confirmed',
    'The customer confirmed completion. Your payout now follows the standard WMPC service-completion settlement policy.',
    { eventKey: `security-assignment:${assignmentId}:completed` });
  return { assignment: serializeAssignment({ ...updated, order_status: 'COMPLETED' }), confirmation };
}

export async function cancelAssignment(actor: { id: number; role: string }, assignmentId: number, reason?: string) {
  const row = await loadAssignment(assignmentId);
  if (!row) throw createError(404, 'NOT_FOUND', 'Assignment not found');
  const relation = actorRelationFor({ actorId: actor.id, actorRole: actor.role, customerId: row.customer_id, vendorId: row.vendor_id });
  const policy = await getSecurityPolicy(row.request.country_code);
  const decision = cancellationDecision({
    assignmentStatus: row.status,
    orderStatus: String(row.order.status),
    actorRelation: relation,
    startsAt: row.starts_at,
    freeHours: policy?.cancellation_free_hours ?? 0,
    hasEscrow: Boolean(row.order.escrow),
  });
  if (decision.action === 'NOT_ALLOWED') {
    throw createError(409, 'CANCELLATION_NOT_ALLOWED', `This assignment cannot be cancelled: ${decision.reasons.join(', ')}`);
  }
  if (decision.action === 'REQUIRES_REVIEW') {
    throw createError(409, 'CANCELLATION_REQUIRES_REVIEW',
      `This cancellation needs WMPC review (${decision.reasons.join(', ')}). Open a dispute on the assignment and an administrator will resolve the escrowed funds.`);
  }

  if (decision.action === 'CANCEL_UNPAID') {
    if (String(row.order.status) === 'PENDING') {
      await updateOrderStatus(row.order_id, 'CANCELLED', actor.id, reason ?? 'Security assignment cancelled before payment').catch((error) => {
        if ((error as { code?: string }).code !== 'INVALID_STATUS_TRANSITION') throw error;
      });
    }
  } else {
    // REFUND_FULL: reuse the escrow refund (credits the customer wallet,
    // flips the order to REFUNDED, writes escrow events + audit).
    const { refundEscrow } = await import('./escrow.service.js');
    await refundEscrow(row.order.escrow!.id, actor.id, reason ?? 'Security assignment cancelled — full escrow refund');
  }

  const finalStatus = decision.action === 'REFUND_FULL' ? 'REFUNDED' : 'CANCELLED';
  const updated = await withTenantContext(recordContext(row.tenant_id, actor.id), async (dbtx) => {
    await dbtx.securityAssignment.updateMany({
      where: { id: assignmentId, status: { notIn: ['COMPLETED', 'CANCELLED', 'REFUNDED'] } },
      data: { status: finalStatus, cancelled_at: new Date(), cancelled_by: actor.id, cancellation_reason: reason ?? null },
    });
    await dbtx.securityHireRequest.updateMany({
      where: { id: row.request_id, status: { in: ['ACCEPTED', 'BOOKED'] } },
      data: { status: 'CANCELLED', cancelled_at: new Date(), cancellation_reason: reason ?? null },
    });
    return dbtx.securityAssignment.findUniqueOrThrow({ where: { id: assignmentId } });
  });
  await recordAdminAudit(actor.id, 'security_assignment_cancelled', 'security_assignment', assignmentId, {
    orderId: row.order_id, action: decision.action, reason: reason ?? null, relation,
  });
  const counterparty = relation === 'CUSTOMER' ? row.vendor_id : row.customer_id;
  await notifySafe(counterparty, 'ORDER', 'Security assignment cancelled',
    finalStatus === 'REFUNDED'
      ? 'The assignment was cancelled and the escrowed payment was refunded in full.'
      : 'The unpaid security assignment was cancelled.',
    { eventKey: `security-assignment:${assignmentId}:cancelled` });
  return serializeAssignment(updated);
}

export async function openAssignmentDispute(actor: { id: number; role: string }, assignmentId: number, reason: string, details?: string) {
  const row = await loadAssignment(assignmentId);
  if (!row) throw createError(404, 'NOT_FOUND', 'Assignment not found');
  const relation = actorRelationFor({ actorId: actor.id, actorRole: actor.role, customerId: row.customer_id, vendorId: row.vendor_id });
  if (!assignmentTransitionAllowed(row.status, 'DISPUTED', relation)) {
    throw createError(409, 'DISPUTE_NOT_ALLOWED', `A dispute cannot be opened from ${row.status} by this actor`);
  }
  const { openDispute } = await import('./dispute.service.js');
  const dispute = await openDispute(actor.id, row.order_id, reason, details);
  const updated = await withTenantContext(recordContext(row.tenant_id, actor.id), async (dbtx) => {
    await dbtx.securityAssignment.updateMany({
      where: { id: assignmentId, status: row.status },
      data: { status: 'DISPUTED' },
    });
    return dbtx.securityAssignment.findUniqueOrThrow({ where: { id: assignmentId } });
  });
  await recordAdminAudit(actor.id, 'security_assignment_disputed', 'security_assignment', assignmentId, {
    orderId: row.order_id, disputeId: dispute.id, reason,
  });
  return { assignment: serializeAssignment(updated), dispute };
}

export async function listMyAssignments(userId: number, role: string) {
  const where = role === 'VENDOR' ? { vendor_id: userId } : { customer_id: userId };
  const rows = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityAssignment.findMany({
      where,
      include: {
        order: { select: { status: true, order_number: true } },
        request: { select: { title: true, city_name: true, state_name: true, country_code: true, area_name: true, service_address: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    }));
  // Lazy payment sync so dashboards never show a stale PENDING_PAYMENT.
  const out = [];
  for (const row of rows) {
    let current: (AssignmentRow & { order_status?: string }) = { ...row, order_status: String(row.order.status) };
    if (row.status === 'PENDING_PAYMENT' && PAID_ORDER_STATUSES.includes(String(row.order.status))) {
      current = await syncAssignmentPaymentState(row.id).catch(() => current);
    }
    const canSee = canSeeExactLocation({
      viewerId: userId,
      viewerRole: role,
      customerId: row.customer_id,
      acceptedVendorId: row.vendor_id,
      assignmentStatus: current.status,
    });
    out.push({
      ...serializeAssignment(current, { viewerId: userId, viewerRole: role }),
      orderNumber: row.order.order_number,
      title: row.request.title,
      location: {
        countryCode: row.request.country_code,
        state: row.request.state_name,
        city: row.request.city_name,
        area: row.request.area_name,
        exactAddress: canSee ? row.request.service_address : null,
        exactAddressRestricted: !canSee && Boolean(row.request.service_address),
      },
    });
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * Reports
 * ------------------------------------------------------------------ */

export async function reportSecurityProvider(
  reporterId: number,
  input: { vendorId: number; assignmentId?: number; requestId?: number; category?: string; description: string },
) {
  const category = (input.category ?? 'MISCONDUCT').toUpperCase();
  if (!(SECURITY_REPORT_CATEGORIES as readonly string[]).includes(category)) {
    throw createError(400, 'REPORT_CATEGORY_INVALID', `category must be one of: ${SECURITY_REPORT_CATEGORIES.join(', ')}`);
  }
  if (reporterId === input.vendorId) throw createError(400, 'INVALID_INPUT', 'You cannot report yourself');
  if (!input.description?.trim()) throw createError(400, 'INVALID_INPUT', 'Describe what happened');
  const tenantId = (await resolveUserTenant(reporterId)).tenant_id;
  const report = await withTenantContext(recordContext(tenantId, reporterId), (dbtx) =>
    dbtx.securityProviderReport.create({
      data: withTenantId({
        reporter_id: reporterId,
        vendor_id: input.vendorId,
        assignment_id: input.assignmentId ?? null,
        request_id: input.requestId ?? null,
        category,
        description: input.description.trim(),
        status: 'OPEN',
      }),
    }));
  await recordAdminAudit(reporterId, 'security_provider_reported', 'security_provider_report', report.id, {
    vendorId: input.vendorId, category,
  });
  return report;
}

export async function listSecurityReports(query: { status?: string; vendorId?: number } = {}) {
  return withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityProviderReport.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.vendorId ? { vendor_id: query.vendorId } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 200,
    }));
}

export async function resolveSecurityReport(
  actorId: number,
  reportId: number,
  input: { status: 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED'; note?: string; suspendVendor?: boolean },
) {
  const report = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityProviderReport.findUnique({ where: { id: reportId } }));
  if (!report) throw createError(404, 'NOT_FOUND', 'Report not found');
  const terminal = ['RESOLVED', 'DISMISSED'].includes(input.status);
  const updated = await withTenantContext(recordContext(report.tenant_id, actorId), (dbtx) =>
    dbtx.securityProviderReport.update({
      where: { id: reportId },
      data: {
        status: input.status,
        admin_note: input.note ?? report.admin_note,
        resolved_by: terminal ? actorId : report.resolved_by,
        resolved_at: terminal ? new Date() : report.resolved_at,
      },
    }));
  if (input.suspendVendor) {
    await adminReviewVerification(actorId, report.vendor_id, {
      decision: 'SUSPEND',
      note: `Suspended following report #${reportId}${input.note ? `: ${input.note}` : ''}`,
    }).catch(() => undefined);
  }
  await recordAdminAudit(actorId, 'security_report_resolved', 'security_provider_report', reportId, {
    status: input.status, suspendVendor: Boolean(input.suspendVendor), note: input.note ?? null,
  });
  return updated;
}

/* ------------------------------------------------------------------ *
 * Admin reads
 * ------------------------------------------------------------------ */

export async function listVerificationsForAdmin(query: { status?: string; countryCode?: string } = {}) {
  return withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityProviderVerification.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.countryCode ? { country_code: normalizeCountryCode(query.countryCode) ?? '__' } : {}),
      },
      include: { documents: { orderBy: { created_at: 'desc' } } },
      orderBy: [{ status: 'asc' }, { submitted_at: 'desc' }],
      take: 200,
    }));
}

export async function getVerificationForAdmin(vendorId: number) {
  const verification = await loadVerification(vendorId);
  if (!verification) throw createError(404, 'NOT_FOUND', 'No verification record for this vendor');
  const policy = verification.country_code ? await getSecurityPolicy(verification.country_code) : null;
  return { verification, policy, requiredDocumentTypes: requiredDocumentTypes(policy, { providerKind: verification.provider_kind, armed: verification.armed_authorised }) };
}

export async function listAssignmentsForAdmin(query: { status?: string } = {}) {
  const rows = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityAssignment.findMany({
      where: query.status ? { status: query.status } : undefined,
      include: { order: { select: { status: true, order_number: true, dispute: { select: { id: true, status: true } } } } },
      orderBy: { created_at: 'desc' },
      take: 200,
    }));
  return rows.map((row) => ({
    ...serializeAssignment({ ...row, order_status: String(row.order.status) }, { viewerId: null, viewerRole: 'ADMIN' }),
    orderNumber: row.order.order_number,
    dispute: row.order.dispute,
  }));
}

export async function listRequestsForAdmin(query: { status?: string } = {}) {
  const rows = await withFreshTenantContext(securityPlatformContext(), (dbtx) =>
    dbtx.securityHireRequest.findMany({
      where: query.status ? { status: query.status } : undefined,
      include: { quotes: { orderBy: { created_at: 'desc' } }, assignment: true },
      orderBy: { created_at: 'desc' },
      take: 200,
    }));
  return rows.map((row) => serializeRequest(row, { viewerId: null, viewerRole: 'ADMIN' }, row.assignment?.vendor_id ?? null));
}

export async function securityHireAnalytics() {
  return withFreshTenantContext(securityPlatformContext(), async (dbtx) => {
    const [policies, verifications, requests, assignments, reports] = await Promise.all([
      dbtx.securityServicePolicy.groupBy({ by: ['is_enabled'], _count: true }),
      dbtx.securityProviderVerification.groupBy({ by: ['status'], _count: true }),
      dbtx.securityHireRequest.groupBy({ by: ['status'], _count: true }),
      dbtx.securityAssignment.groupBy({ by: ['status'], _count: true }),
      dbtx.securityProviderReport.groupBy({ by: ['status'], _count: true }),
    ]);
    const byStatus = (rows: Array<{ status?: string; is_enabled?: boolean; _count: number }>, key: string) =>
      Object.fromEntries(rows.map((r) => [String((r as Record<string, unknown>)[key]), r._count]));
    return {
      policiesByEnabled: byStatus(policies as never, 'is_enabled'),
      verificationsByStatus: byStatus(verifications as never, 'status'),
      requestsByStatus: byStatus(requests as never, 'status'),
      assignmentsByStatus: byStatus(assignments as never, 'status'),
      reportsByStatus: byStatus(reports as never, 'status'),
    };
  });
}
