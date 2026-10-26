// ============================================================
// WMPC — Healthcare provider onboarding & verification (2026-10-25)
//
// A WMPC vendor applies for a healthcare provider profile, uploads the
// licences/permit(s) its provider type requires, and cannot be published until
// an authorised administrator has verified them. Verification is state, not a
// badge: it is re-evaluated whenever a licence expires, and the sweep below
// suspends listings when it does.
//
// The provider profile extends `vendor_profiles`; the marketplace vendor
// dashboard keeps working exactly as before (product management, orders,
// settlement). No parallel vendor system is created.
// ============================================================

import { Prisma } from '@prisma/client';
import {
  withTenantContext,
  withTenantId,
  getServiceContext,
} from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import {
  CREDENTIAL_TYPES,
  PROVIDER_TYPES,
  PROVIDER_TYPE_RULES,
  credentialIsValid,
  daysUntil,
  evaluateProviderVerification,
  providerCapabilities,
  publicProviderName,
  requiredCredentialsFor,
  type ProviderType,
} from './healthcareCompliance.js';
import {
  healthcarePlatformContext,
  recordHealthcareAccess,
  recordReviewDecision,
  type HealthcareActor,
} from './healthcareAudit.service.js';
import { healthReference } from './healthcareCrypto.service.js';
import { getRegionPolicy } from './healthcareRegion.service.js';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'healthcare-provider';
}

function normaliseTypes(types: readonly string[]): ProviderType[] {
  const cleaned = [...new Set(types.map((type) => String(type).trim().toUpperCase()))];
  for (const type of cleaned) {
    if (!(PROVIDER_TYPES as readonly string[]).includes(type)) {
      throw createError(400, 'INVALID_PROVIDER_TYPE', `Unknown provider type: ${type}`);
    }
  }
  if (cleaned.length === 0) throw createError(400, 'PROVIDER_TYPE_REQUIRED', 'At least one provider type is required');
  return cleaned as ProviderType[];
}

export interface ProviderApplicationInput {
  legalName: string;
  tradingName?: string;
  providerTypes: string[];
  primaryType?: string;
  registrationNumber?: string;
  regulatorName?: string;
  registrationCountry: string;
  operatingCountries?: string[];
  deliveryCountries?: string[];
  contactPhone?: string;
  contactEmail?: string;
  publicSummary?: string;
  premesisAddress?: Record<string, unknown>;
  offersDelivery?: boolean;
  offersPickup?: boolean;
  acceptsPrescriptions?: boolean;
}

/** Vendor applies (or updates an unverified application). */
export async function applyAsHealthcareProvider(
  userId: number,
  input: ProviderApplicationInput,
  meta: { ipAddress?: string | null; userAgent?: string | null; requestId?: string | null } = {},
) {
  const providerTypes = normaliseTypes(input.providerTypes);
  const primaryType = (input.primaryType ?? providerTypes[0]!).toUpperCase();
  if (!providerTypes.includes(primaryType as ProviderType)) {
    throw createError(400, 'PRIMARY_TYPE_INVALID', 'The primary provider type must be one of the selected types');
  }
  const country = String(input.registrationCountry || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) throw createError(400, 'INVALID_COUNTRY', 'A two-letter registration country is required');
  if (!input.legalName || input.legalName.trim().length < 3) {
    throw createError(400, 'LEGAL_NAME_REQUIRED', 'The registered legal name is required');
  }

  return withTenantContext(getServiceContext('healthcare.provider.apply'), async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, tenant_id: true, role: { select: { name: true } }, vendor_profile: { select: { id: true } } },
    });
    if (!user) throw createError(404, 'USER_NOT_FOUND', 'Account not found');
    if (user.role?.name !== 'VENDOR' && user.role?.name !== 'SUPER_ADMIN') {
      throw createError(403, 'VENDOR_ACCOUNT_REQUIRED', 'A WMPC vendor account is required to offer healthcare on WMPC');
    }
    if (!user.vendor_profile) {
      throw createError(409, 'VENDOR_PROFILE_REQUIRED', 'Complete your WMPC vendor profile before applying for healthcare verification');
    }
    const existing = await tx.healthcareProviderProfile.findUnique({ where: { vendor_user_id: userId } });
    if (existing && ['VERIFIED', 'UNDER_REVIEW', 'SUSPENDED'].includes(existing.status)) {
      throw createError(409, 'APPLICATION_LOCKED', 'This application is already under review or verified. Use the renewal workflow to change verification details.');
    }

    const baseSlug = slugify(input.tradingName || input.legalName);
    const slug = existing?.public_slug ?? `${baseSlug}-${Math.random().toString(36).slice(2, 7)}`;

    const data = {
      vendor_user_id: userId,
      provider_types: providerTypes,
      primary_type: primaryType,
      legal_name: input.legalName.trim(),
      trading_name: input.tradingName?.trim() || null,
      registration_number: input.registrationNumber?.trim() || null,
      regulator_name: input.regulatorName?.trim() || null,
      registration_country: country,
      operating_countries: (input.operatingCountries ?? [country]).map((c) => c.toUpperCase()),
      delivery_countries: (input.deliveryCountries ?? input.operatingCountries ?? [country]).map((c) => c.toUpperCase()),
      contact_phone: input.contactPhone?.trim() || null,
      contact_email: input.contactEmail?.trim() || null,
      public_slug: slug,
      public_summary: input.publicSummary?.trim() || null,
      premises_address: (input.premesisAddress ?? undefined) as Prisma.InputJsonValue | undefined,
      offers_delivery: Boolean(input.offersDelivery),
      offers_pickup: Boolean(input.offersPickup),
      accepts_prescriptions: Boolean(input.acceptsPrescriptions),
      status: existing ? existing.status : 'DRAFT',
    };

    const saved = existing
      ? await tx.healthcareProviderProfile.update({ where: { id: existing.id }, data })
      : await tx.healthcareProviderProfile.create({
          data: withTenantId({ ...data, provider_uid: healthReference('HCP') }),
        });

    await recordReviewDecision(tx, {
      resourceType: 'PROVIDER',
      resourceId: saved.id,
      providerId: saved.id,
      action: 'SUBMITTED',
      previousStatus: existing?.status ?? null,
      newStatus: saved.status,
      reason: existing ? 'Application updated' : 'Application created',
      evidence: {
        providerTypes,
        registrationCountry: country,
        requiredCredentials: requiredCredentialsFor(providerTypes),
      },
      actor: { userId, role: 'VENDOR', ...meta },
      tenantId: user.tenant_id ?? null,
    });
    await recordAdminAudit(userId, 'healthcare.provider.apply', 'healthcare_provider_profile', saved.id, {
      providerTypes,
      registrationCountry: country,
    });
    return { ...saved, required_credentials: requiredCredentialsFor(providerTypes) };
  });
}

export async function getMyProvider(userId: number) {
  return withTenantContext(getServiceContext('healthcare.provider.me'), async (tx) => {
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { vendor_user_id: userId } });
    if (!provider) return null;
    const [credentials, staff] = await Promise.all([
      tx.healthcareProviderCredential.findMany({
        where: { provider_id: provider.id },
        orderBy: { created_at: 'desc' },
        // Never serialize the storage reference of a document to the client
        // list; downloads go through the authorised document endpoint.
        select: {
          id: true, credential_uid: true, credential_type: true, issuer: true, credential_number: true,
          holder_name: true, issued_at: true, expires_at: true, status: true, verification_method: true,
          verified_at: true, rejection_reason: true, mandatory: true, document_mime: true,
          document_sha256: true, created_at: true, updated_at: true,
        },
      }),
      tx.healthcareProviderStaff.findMany({ where: { provider_id: provider.id }, orderBy: { created_at: 'asc' } }),
    ]);
    const now = new Date();
    return {
      ...provider,
      credentials: credentials.map((credential) => ({
        ...credential,
        expires_in_days: daysUntil(credential.expires_at, now),
      })),
      staff,
      required_credentials: requiredCredentialsFor(provider.provider_types),
      capabilities: [...providerCapabilities(provider.provider_types)],
    };
  });
}

export async function addProviderCredential(
  userId: number,
  input: {
    credentialType: string;
    issuer?: string;
    credentialNumber?: string;
    holderName?: string;
    issuedAt?: string;
    expiresAt?: string;
    documentRef?: string;
    documentSha256?: string;
    documentMime?: string;
    mandatory?: boolean;
  },
  meta: { ipAddress?: string | null; userAgent?: string | null; requestId?: string | null } = {},
) {
  const type = String(input.credentialType || '').toUpperCase();
  if (!(CREDENTIAL_TYPES as readonly string[]).includes(type)) {
    throw createError(400, 'INVALID_CREDENTIAL_TYPE', `credentialType must be one of ${CREDENTIAL_TYPES.join(', ')}`);
  }
  const registryTypes = new Set<string>([
    'PHARMACY_PERMIT', 'PHARMACIST_LICENCE', 'PHARMACY_SUPERINTENDENT_LICENCE', 'MEDICAL_LICENCE',
    'FACILITY_LICENCE', 'MEDICAL_DIRECTOR_LICENCE', 'MEDICINE_DISTRIBUTION_PERMIT', 'IMPORT_PERMIT',
    'PRODUCT_REGISTRATION',
  ]);
  if (registryTypes.has(type) && !input.credentialNumber?.trim()) {
    throw createError(400, 'CREDENTIAL_NUMBER_REQUIRED', 'A licence or registration number is required for this document type');
  }
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) throw createError(400, 'INVALID_EXPIRY_DATE', 'The expiry date is not valid');

  return withTenantContext(getServiceContext('healthcare.provider.credential'), async (tx) => {
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { vendor_user_id: userId } });
    if (!provider) throw createError(404, 'PROVIDER_APPLICATION_NOT_FOUND', 'Start a healthcare provider application first');
    if (provider.status === 'SUSPENDED') {
      throw createError(403, 'PROVIDER_SUSPENDED', 'A suspended provider cannot submit new credentials until the review is complete');
    }
    const credential = await tx.healthcareProviderCredential.create({
      data: withTenantId({
        credential_uid: healthReference('CRD'),
        provider_id: provider.id,
        credential_type: type,
        issuer: input.issuer?.trim() || null,
        credential_number: input.credentialNumber?.trim() || null,
        holder_name: input.holderName?.trim() || null,
        issued_at: input.issuedAt ? new Date(input.issuedAt) : null,
        expires_at: expiresAt,
        document_ref: input.documentRef ?? null,
        document_sha256: input.documentSha256 ?? null,
        document_mime: input.documentMime ?? null,
        mandatory: input.mandatory !== false,
        // Every submission starts PENDING: a document is evidence to review,
        // never an automatic verification.
        status: 'PENDING',
      }),
    });
    // Re-submitting a credential resets an otherwise "ready" application to
    // pending so an administrator reviews the new evidence.
    if (provider.status === 'VERIFIED') {
      await tx.healthcareProviderProfile.update({
        where: { id: provider.id },
        data: { status: 'UNDER_REVIEW', verification_level: 'NONE' },
      });
    }
    await recordReviewDecision(tx, {
      resourceType: 'CREDENTIAL',
      resourceId: credential.id,
      providerId: provider.id,
      action: 'SUBMITTED',
      newStatus: credential.status,
      reason: `Credential submitted: ${type}`,
      evidence: { credentialType: type, hasDocument: Boolean(input.documentRef), expiresAt: expiresAt?.toISOString() ?? null },
      actor: { userId, role: 'VENDOR', ...meta },
      tenantId: provider.tenant_id,
    });
    return {
      id: credential.id,
      credential_uid: credential.credential_uid,
      credential_type: credential.credential_type,
      status: credential.status,
      expires_at: credential.expires_at,
    };
  });
}

/** Submit the application for administrator review. */
export async function submitProviderVerification(
  userId: number,
  meta: { ipAddress?: string | null; userAgent?: string | null; requestId?: string | null } = {},
) {
  return withTenantContext(getServiceContext('healthcare.provider.submit'), async (tx) => {
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { vendor_user_id: userId } });
    if (!provider) throw createError(404, 'PROVIDER_APPLICATION_NOT_FOUND', 'Start a healthcare provider application first');
    if (['VERIFIED', 'SUSPENDED'].includes(provider.status)) {
      throw createError(409, 'APPLICATION_LOCKED', 'This application is already verified or suspended');
    }
    const credentials = await tx.healthcareProviderCredential.findMany({ where: { provider_id: provider.id } });
    const required = requiredCredentialsFor(provider.provider_types);
    const submittedTypes = new Set(credentials.map((credential) => credential.credential_type));
    const missing = required.filter((type) => !submittedTypes.has(type));
    if (missing.length) {
      throw createError(409, 'CREDENTIALS_MISSING', 'Upload every required licence before requesting verification', { missing });
    }
    const saved = await tx.healthcareProviderProfile.update({
      where: { id: provider.id },
      data: { status: 'PENDING_VERIFICATION' },
    });
    await recordReviewDecision(tx, {
      resourceType: 'PROVIDER',
      resourceId: provider.id,
      providerId: provider.id,
      action: 'SUBMITTED',
      previousStatus: provider.status,
      newStatus: saved.status,
      reason: 'Submitted for verification',
      evidence: { requiredCredentials: required, submitted: [...submittedTypes] },
      actor: { userId, role: 'VENDOR', ...meta },
      tenantId: provider.tenant_id,
    });
    return { status: saved.status, requiredCredentials: required };
  });
}

/** Provider-side staff roster (pharmacists, doctors, technicians). */
export async function addProviderStaff(
  userId: number,
  input: {
    staffUserId?: number;
    staffRole: string;
    fullName: string;
    licenceNumber?: string;
    licenceExpiresAt?: string;
    canReviewPrescriptions?: boolean;
    canDispense?: boolean;
  },
) {
  return withTenantContext(getServiceContext('healthcare.provider.staff'), async (tx) => {
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { vendor_user_id: userId } });
    if (!provider) throw createError(404, 'PROVIDER_APPLICATION_NOT_FOUND', 'Start a healthcare provider application first');
    if (provider.status !== 'VERIFIED') {
      throw createError(403, 'PROVIDER_NOT_VERIFIED', 'Staff can only be added to a verified provider');
    }
    const role = String(input.staffRole || '').trim().toUpperCase();
    const allowed = ['PHARMACIST', 'PHARMACY_TECHNICIAN', 'MEDICAL_DIRECTOR', 'DOCTOR', 'NURSE', 'SUPPORT', 'ADMIN'];
    if (!allowed.includes(role)) throw createError(400, 'INVALID_STAFF_ROLE', `staffRole must be one of ${allowed.join(', ')}`);
    const staffUserId = Number(input.staffUserId ?? userId);
    if (!Number.isInteger(staffUserId) || staffUserId <= 0) {
      throw createError(400, 'INVALID_STAFF_USER', 'staffUserId must be a WMPC user id');
    }
    if (['PHARMACIST', 'MEDICAL_DIRECTOR', 'DOCTOR'].includes(role) && !input.licenceNumber?.trim()) {
      throw createError(400, 'LICENCE_REQUIRED', 'A professional licence number is required for this role');
    }
    const staff = await tx.healthcareProviderStaff.upsert({
      where: { provider_id_user_id: { provider_id: provider.id, user_id: staffUserId } },
      update: {
        staff_role: role,
        full_name: input.fullName.trim(),
        licence_number: input.licenceNumber?.trim() || null,
        licence_expires_at: input.licenceExpiresAt ? new Date(input.licenceExpiresAt) : null,
        can_review_prescriptions: Boolean(input.canReviewPrescriptions),
        can_dispense: Boolean(input.canDispense),
        is_active: true,
      },
      create: withTenantId({
        provider_id: provider.id,
        user_id: staffUserId,
        staff_role: role,
        full_name: input.fullName.trim(),
        licence_number: input.licenceNumber?.trim() || null,
        licence_expires_at: input.licenceExpiresAt ? new Date(input.licenceExpiresAt) : null,
        can_review_prescriptions: Boolean(input.canReviewPrescriptions),
        can_dispense: Boolean(input.canDispense),
        added_by: userId,
      }),
    });
    await recordAdminAudit(userId, 'healthcare.provider.staff.upsert', 'healthcare_provider_staff', staff.id, {
      providerId: provider.id,
      staffRole: role,
    });
    return staff;
  });
}

export async function listProviderStaff(userId: number) {
  return withTenantContext(getServiceContext('healthcare.provider.staff.list'), async (tx) => {
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { vendor_user_id: userId } });
    if (!provider) return [];
    return tx.healthcareProviderStaff.findMany({ where: { provider_id: provider.id }, orderBy: { created_at: 'asc' } });
  });
}

/**
 * Is this user an ACTIVE professional at the provider with the given
 * permission (and, where required, a valid licence)? Used by prescription
 * review and dispensing. Holding the VENDOR role is not sufficient.
 */
export async function resolveAuthorisedStaff(
  userId: number,
  providerId: number,
  permission: 'REVIEW_PRESCRIPTIONS' | 'DISPENSE',
): Promise<{ staffId: number; providerId: number; staffRole: string; licenceNumber: string | null }> {
  return withTenantContext(getServiceContext('healthcare.provider.staff.authorise'), async (tx) => {
    const staff = await tx.healthcareProviderStaff.findFirst({
      where: {
        provider_id: providerId,
        user_id: userId,
        is_active: true,
        ...(permission === 'REVIEW_PRESCRIPTIONS'
          ? { can_review_prescriptions: true }
          : { can_dispense: true }),
      },
    });
    if (!staff) {
      throw createError(403, 'NOT_AUTHORISED_CLINICAL_STAFF', 'Only authorised clinical staff of this provider may perform this action');
    }
    const now = new Date();
    if (staff.licence_expires_at && staff.licence_expires_at.getTime() <= now.getTime()) {
      throw createError(403, 'STAFF_LICENCE_EXPIRED', 'Your professional licence on file has expired — verification is required before clinical actions');
    }
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { id: providerId } });
    if (!provider || provider.status !== 'VERIFIED') {
      throw createError(403, 'PROVIDER_NOT_VERIFIED', 'Clinical actions require a verified provider');
    }
    if ((provider.suspended_scope ?? []).length > 0) {
      throw createError(403, 'PROVIDER_SUSPENDED', 'This provider is suspended from clinical activity');
    }
    return {
      staffId: staff.id,
      providerId,
      staffRole: staff.staff_role,
      licenceNumber: staff.licence_number,
    };
  });
}

// ------------------------------------------------------------------
// Administrator review
// ------------------------------------------------------------------

export async function listProvidersForReview(filter: { status?: string; limit?: number } = {}) {
  return withTenantContext(healthcarePlatformContext('healthcare.provider.admin.list'), async (tx) => {
    const providers = await tx.healthcareProviderProfile.findMany({
      where: filter.status ? { status: filter.status } : {},
      orderBy: [{ status: 'asc' }, { created_at: 'asc' }],
      take: Math.min(200, Math.max(1, filter.limit ?? 100)),
    });
    const ids = providers.map((provider) => provider.id);
    const [credentials, decisions] = await Promise.all([
      ids.length
        ? tx.healthcareProviderCredential.findMany({ where: { provider_id: { in: ids } }, orderBy: { created_at: 'desc' } })
        : Promise.resolve([]),
      ids.length
        ? tx.healthcareReviewDecision.findMany({ where: { provider_id: { in: ids }, resource_type: 'PROVIDER' }, orderBy: { id: 'desc' } })
        : Promise.resolve([]),
    ]);
    const now = new Date();
    return providers.map((provider) => {
      const providerCredentials = credentials.filter((credential) => credential.provider_id === provider.id);
      return {
        ...provider,
        credentials: providerCredentials.map((credential) => ({
          ...credential,
          // The storage reference is deliberately withheld from list payloads.
          document_ref: undefined,
          expires_in_days: daysUntil(credential.expires_at, now),
          valid: credentialIsValid(credential, now),
        })),
        required_credentials: requiredCredentialsFor(provider.provider_types),
        latest_decision: decisions.find((decision) => decision.resource_id === provider.id) ?? null,
      };
    });
  });
}

export async function reviewProviderCredential(
  actor: HealthcareActor,
  credentialId: number,
  input: {
    decision: 'VERIFIED' | 'REJECTED' | 'UNDER_REVIEW';
    verificationMethod?: 'DOCUMENT_REVIEW' | 'REGULATOR_API' | 'REGULATOR_PORTAL' | 'IN_PERSON';
    verificationReference?: string;
    reason?: string;
  },
) {
  return withTenantContext(getServiceContext('healthcare.provider.admin.credential'), async (tx) => {
    const credential = await tx.healthcareProviderCredential.findUnique({ where: { id: credentialId } });
    if (!credential) throw createError(404, 'CREDENTIAL_NOT_FOUND', 'Credential not found');
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { id: credential.provider_id } });
    if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
    if (input.decision === 'REJECTED' && !input.reason?.trim()) {
      throw createError(400, 'REJECTION_REASON_REQUIRED', 'A rejection reason is required');
    }
    if (input.decision === 'VERIFIED' && credential.expires_at && credential.expires_at.getTime() <= Date.now()) {
      throw createError(409, 'CREDENTIAL_EXPIRED', 'An expired licence cannot be marked verified');
    }
    const method = input.verificationMethod ?? 'DOCUMENT_REVIEW';
    if (input.decision === 'VERIFIED' && method !== 'DOCUMENT_REVIEW' && !input.verificationReference?.trim()) {
      throw createError(400, 'VERIFICATION_REFERENCE_REQUIRED', 'A regulator reference is required for a non-document verification');
    }
    const saved = await tx.healthcareProviderCredential.update({
      where: { id: credentialId },
      data: {
        status: input.decision,
        verification_method: method,
        verification_reference: input.verificationReference?.trim() || null,
        verified_by: input.decision === 'VERIFIED' ? actor.userId : null,
        verified_at: input.decision === 'VERIFIED' ? new Date() : null,
        rejection_reason: input.decision === 'REJECTED' ? input.reason!.trim() : null,
      },
    });
    await recordReviewDecision(tx, {
      resourceType: 'CREDENTIAL',
      resourceId: credential.id,
      providerId: provider.id,
      action: input.decision === 'VERIFIED' ? 'APPROVED' : input.decision === 'REJECTED' ? 'REJECTED' : 'INFO_REQUESTED',
      previousStatus: credential.status,
      newStatus: saved.status,
      reason: input.reason ?? null,
      evidence: {
        credentialType: credential.credential_type,
        credentialNumber: credential.credential_number,
        verificationMethod: method,
        verificationReference: input.verificationReference ?? null,
      },
      actor,
      tenantId: provider.tenant_id,
    });
    await recordAdminAudit(actor.userId, 'healthcare.credential.review', 'healthcare_provider_credential', saved.id, {
      decision: saved.status,
      providerId: provider.id,
    });
    // A verified credential may complete the provider's set; re-evaluate.
    await refreshProviderVerificationState(tx, provider.id, actor);
    return saved;
  });
}

/**
 * Recompute verification from the evidence on file. Runs after every credential
 * decision and on the licence-expiry sweep.
 */
async function refreshProviderVerificationState(
  tx: Prisma.TransactionClient,
  providerId: number,
  actor: HealthcareActor,
) {
  const provider = await tx.healthcareProviderProfile.findUnique({ where: { id: providerId } });
  if (!provider) return null;
  if (provider.status === 'SUSPENDED' || provider.status === 'REJECTED') return provider;
  const credentials = await tx.healthcareProviderCredential.findMany({ where: { provider_id: providerId } });
  const now = new Date();
  const evaluation = evaluateProviderVerification({
    providerTypes: provider.provider_types,
    credentials,
    now,
  });
  if (!evaluation.verifiable) {
    if (provider.status === 'VERIFIED') {
      const saved = await tx.healthcareProviderProfile.update({
        where: { id: providerId },
        data: { status: 'RENEWAL_DUE', verification_level: 'NONE' },
      });
      await recordReviewDecision(tx, {
        resourceType: 'PROVIDER',
        resourceId: providerId,
        providerId,
        action: 'EXPIRED',
        previousStatus: provider.status,
        newStatus: saved.status,
        reason: evaluation.reasons.join('; ') || 'Verification evidence incomplete',
        actor,
        tenantId: provider.tenant_id,
      });
      return saved;
    }
    return provider;
  }
  const regulatorVerified = credentials
    .filter((credential) => credentialIsValid(credential, now) && credential.verification_method !== 'DOCUMENT_REVIEW')
    .length > 0;
  const saved = await tx.healthcareProviderProfile.update({
    where: { id: providerId },
    data: {
      status: evaluation.status,
      verification_level: regulatorVerified ? 'REGULATOR_VERIFIED' : 'DOCUMENT_VERIFIED',
      verified_at: provider.verified_at ?? now,
      next_review_at: nextReviewDate(credentials, now),
      verification_expires_at: earliestExpiry(credentials, now),
    },
  });
  if (provider.status !== saved.status || provider.verification_level !== saved.verification_level) {
    await recordReviewDecision(tx, {
      resourceType: 'PROVIDER',
      resourceId: providerId,
      providerId,
      action: saved.status === 'VERIFIED' ? 'APPROVED' : 'RENEWED',
      previousStatus: provider.status,
      newStatus: saved.status,
      reason: saved.status === 'RENEWAL_DUE'
        ? `Renewal due: ${evaluation.expiringSoon.join(', ') || 'licence nearing expiry'}`
        : 'All mandatory credentials verified',
      evidence: {
        verificationLevel: saved.verification_level,
        verifiedCredentials: credentials.filter((c) => c.status === 'VERIFIED').map((c) => c.credential_type),
        expiringSoon: evaluation.expiringSoon,
      },
      actor,
      tenantId: provider.tenant_id,
    });
  }
  return saved;
}

function nextReviewDate(credentials: Array<{ expires_at: Date | null }>, now: Date): Date {
  const dates = credentials
    .map((credential) => credential.expires_at)
    .filter((date): date is Date => Boolean(date))
    .map((date) => date.getTime())
    .filter((time) => time > now.getTime());
  if (dates.length === 0) return new Date(now.getTime() + 180 * 86_400_000);
  const earliest = new Date(Math.min(...dates));
  return new Date(earliest.getTime() - 30 * 86_400_000);
}

function earliestExpiry(credentials: Array<{ expires_at: Date | null }>, now: Date): Date | null {
  const dates = credentials
    .map((credential) => credential.expires_at)
    .filter((date): date is Date => Boolean(date))
    .map((date) => date.getTime())
    .filter((time) => time > now.getTime());
  return dates.length ? new Date(Math.min(...dates)) : null;
}

/**
 * Administrator decision on a provider application. Approval is impossible
 * while any required credential is missing, unverified, expired or revoked.
 */
export async function reviewProviderApplication(
  actor: HealthcareActor,
  providerId: number,
  input: { action: 'APPROVE' | 'REJECT' | 'SUSPEND' | 'REINSTATE' | 'REQUEST_INFO'; reason?: string; suspendedScope?: string[] },
) {
  return withTenantContext(getServiceContext('healthcare.provider.admin.decide'), async (tx) => {
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { id: providerId } });
    if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
    if (['APPROVE', 'REJECT', 'REQUEST_INFO'].includes(input.action) && !input.reason?.trim()) {
      throw createError(400, 'REASON_REQUIRED', 'A reason is required for this decision');
    }
    const now = new Date();
    const credentials = await tx.healthcareProviderCredential.findMany({ where: { provider_id: providerId } });
    const evaluation = evaluateProviderVerification({
      providerTypes: provider.provider_types,
      credentials,
      now,
    });

    if (input.action === 'APPROVE') {
      if (!evaluation.verifiable) {
        throw createError(409, 'VERIFICATION_INCOMPLETE', 'Cannot verify this provider until every required credential is verified', {
          missing: evaluation.missing,
          invalid: evaluation.invalid,
        });
      }
      const saved = await tx.healthcareProviderProfile.update({
        where: { id: providerId },
        data: {
          status: evaluation.status,
          verification_level: credentials.some((c) => c.verification_method !== 'DOCUMENT_REVIEW')
            ? 'REGULATOR_VERIFIED'
            : 'DOCUMENT_VERIFIED',
          is_published: true,
          verified_at: now,
          next_review_at: nextReviewDate(credentials, now),
          verification_expires_at: earliestExpiry(credentials, now),
          reviewer_id: actor.userId,
          suspended_reason: null,
          suspended_scope: [],
        },
      });
      await tx.vendorProfile.updateMany({
        where: { user_id: provider.vendor_user_id },
        // `is_verified` is the general marketplace trust flag. Healthcare
        // verification is separate and stricter; it is reflected here only
        // once the healthcare review has actually completed.
        data: { is_verified: true },
      });
      await recordReviewDecision(tx, {
        resourceType: 'PROVIDER',
        resourceId: providerId,
        providerId,
        action: 'APPROVED',
        previousStatus: provider.status,
        newStatus: saved.status,
        reason: input.reason,
        evidence: {
          verificationLevel: saved.verification_level,
          credentials: credentials.map((c) => ({
            type: c.credential_type,
            number: c.credential_number,
            method: c.verification_method,
            expiresAt: c.expires_at?.toISOString() ?? null,
          })),
        },
        actor,
        tenantId: provider.tenant_id,
      });
      await recordAdminAudit(actor.userId, 'healthcare.provider.approve', 'healthcare_provider_profile', providerId, {
        verificationLevel: saved.verification_level,
      });
      return saved;
    }

    if (input.action === 'REJECT') {
      const saved = await tx.healthcareProviderProfile.update({
        where: { id: providerId },
        data: { status: 'REJECTED', is_published: false, verification_level: 'NONE', reviewer_id: actor.userId },
      });
      await recordReviewDecision(tx, {
        resourceType: 'PROVIDER', resourceId: providerId, providerId,
        action: 'REJECTED', previousStatus: provider.status, newStatus: saved.status,
        reason: input.reason, actor, tenantId: provider.tenant_id,
      });
      await recordAdminAudit(actor.userId, 'healthcare.provider.reject', 'healthcare_provider_profile', providerId, {});
      return saved;
    }

    if (input.action === 'SUSPEND') {
      const scope = input.suspendedScope?.length ? input.suspendedScope : ['LISTINGS', 'DISPENSING', 'SERVICES'];
      const saved = await tx.healthcareProviderProfile.update({
        where: { id: providerId },
        data: {
          status: 'SUSPENDED',
          is_published: false,
          suspended_reason: input.reason ?? 'Suspended pending review',
          suspended_scope: scope,
        },
      });
      // Suspend everything the provider could sell, immediately.
      await tx.healthcareMedicine.updateMany({
        where: { provider_id: providerId, listing_status: { in: ['APPROVED', 'PUBLISHED', 'PENDING_REVIEW'] } },
        data: { listing_status: 'SUSPENDED' },
      });
      await tx.healthcareServiceOffering.updateMany({
        where: { provider_id: providerId, status: { in: ['ACTIVE', 'PENDING_REVIEW'] } },
        data: { status: 'SUSPENDED' },
      });
      await tx.healthcareProviderStaff.updateMany({ where: { provider_id: providerId }, data: { is_active: false } });
      await recordReviewDecision(tx, {
        resourceType: 'PROVIDER', resourceId: providerId, providerId,
        action: 'SUSPENDED', previousStatus: provider.status, newStatus: saved.status,
        reason: input.reason, evidence: { scope }, actor, tenantId: provider.tenant_id,
      });
      await recordAdminAudit(actor.userId, 'healthcare.provider.suspend', 'healthcare_provider_profile', providerId, { scope });
      return saved;
    }

    if (input.action === 'REINSTATE') {
      if (!evaluation.verifiable) {
        throw createError(409, 'VERIFICATION_INCOMPLETE', 'A suspended provider cannot be reinstated until every licence is valid', {
          missing: evaluation.missing,
          invalid: evaluation.invalid,
        });
      }
      const saved = await tx.healthcareProviderProfile.update({
        where: { id: providerId },
        data: {
          status: evaluation.status,
          is_published: true,
          suspended_reason: null,
          suspended_scope: [],
          verified_at: now,
          reviewer_id: actor.userId,
        },
      });
      await recordReviewDecision(tx, {
        resourceType: 'PROVIDER', resourceId: providerId, providerId,
        action: 'REINSTATED', previousStatus: provider.status, newStatus: saved.status,
        reason: input.reason, actor, tenantId: provider.tenant_id,
      });
      return saved;
    }

    // REQUEST_INFO
    const saved = await tx.healthcareProviderProfile.update({
      where: { id: providerId },
      data: { status: 'UNDER_REVIEW', reviewer_id: actor.userId },
    });
    await recordReviewDecision(tx, {
      resourceType: 'PROVIDER', resourceId: providerId, providerId,
      action: 'INFO_REQUESTED', previousStatus: provider.status, newStatus: saved.status,
      reason: input.reason, actor, tenantId: provider.tenant_id,
    });
    return saved;
  });
}

// ------------------------------------------------------------------
// Public directory
// ------------------------------------------------------------------

/**
 * Public provider directory. Only VERIFIED, published providers appear, and
 * only non-sensitive fields are returned: never a licence number, a contact
 * email, an internal note or a document reference.
 */
export async function listPublicProviders(filter: {
  country?: string;
  type?: string;
  q?: string;
  page?: number;
  limit?: number;
  capability?: string;
}) {
  return withTenantContext(healthcarePlatformContext('healthcare.provider.public'), async (tx) => {
    const page = Math.max(1, Number(filter.page) || 1);
    const limit = Math.min(60, Math.max(1, Number(filter.limit) || 20));
    const where: Prisma.HealthcareProviderProfileWhereInput = {
      status: 'VERIFIED',
      is_published: true,
      ...(filter.country ? { operating_countries: { has: filter.country.toUpperCase() } } : {}),
      ...(filter.type ? { provider_types: { has: filter.type.toUpperCase() } } : {}),
      ...(filter.q
        ? {
            OR: [
              { legal_name: { contains: filter.q, mode: 'insensitive' } },
              { trading_name: { contains: filter.q, mode: 'insensitive' } },
              { public_summary: { contains: filter.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      tx.healthcareProviderProfile.findMany({
        where,
        orderBy: [{ primary_type: 'asc' }, { trading_name: 'asc' }, { legal_name: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          public_slug: true, provider_types: true, primary_type: true, legal_name: true, trading_name: true,
          public_summary: true, logo_url: true, operating_countries: true, offers_delivery: true,
          offers_pickup: true, accepts_prescriptions: true, verification_level: true, verified_at: true,
        },
      }),
      tx.healthcareProviderProfile.count({ where }),
    ]);
    const items = rows
      .filter((row) => !filter.capability || providerCapabilities(row.provider_types).has(filter.capability))
      .map((row) => ({ ...row, display_name: publicProviderName(row), is_verified: true }));
    return { items, page, limit, total };
  });
}

export async function getPublicProvider(slug: string) {
  return withTenantContext(healthcarePlatformContext('healthcare.provider.public.detail'), async (tx) => {
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { public_slug: slug } });
    if (!provider || provider.status !== 'VERIFIED' || !provider.is_published) {
      throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
    }
    const [services, medicineCount] = await Promise.all([
      tx.healthcareServiceOffering.findMany({
        where: { provider_id: provider.id, status: 'ACTIVE' },
        select: {
          service_uid: true, service_type: true, title: true, description: true, delivery_mode: true,
          country_code: true, city: true, price: true, currency: true, duration_minutes: true,
        },
        take: 24,
      }),
      tx.healthcareMedicine.count({ where: { provider_id: provider.id, listing_status: 'PUBLISHED' } }),
    ]);
    return {
      slug: provider.public_slug,
      display_name: publicProviderName(provider),
      provider_types: provider.provider_types,
      primary_type: provider.primary_type,
      public_summary: provider.public_summary,
      logo_url: provider.logo_url,
      country: provider.registration_country,
      operating_countries: provider.operating_countries,
      offers_delivery: provider.offers_delivery,
      offers_pickup: provider.offers_pickup,
      accepts_prescriptions: provider.accepts_prescriptions,
      verification_level: provider.verification_level,
      verified_at: provider.verified_at,
      capabilities: [...providerCapabilities(provider.provider_types)],
      services,
      published_medicines: medicineCount,
    };
  });
}

/** Provider record + credential validity for internal write paths. */
export async function loadVerifiedProvider(providerId: number) {
  return withTenantContext(getServiceContext('healthcare.provider.load'), async (tx) => {
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { id: providerId } });
    if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
    const credentials = await tx.healthcareProviderCredential.findMany({ where: { provider_id: providerId } });
    const evaluation = evaluateProviderVerification({
      providerTypes: provider.provider_types,
      credentials,
      now: new Date(),
    });
    if (provider.status !== 'VERIFIED' || !evaluation.verifiable) {
      throw createError(403, 'PROVIDER_NOT_VERIFIED', 'This provider is not currently verified for healthcare commerce', {
        status: provider.status,
        blockers: [...evaluation.missing, ...evaluation.invalid],
      });
    }
    return provider;
  });
}

// ------------------------------------------------------------------
// Licence expiry sweep
// ------------------------------------------------------------------

/**
 * Runs hourly. Expires stale credentials, downgrades the provider, suspends
 * affected listings and records a decision for each change — so a pharmacy
 * cannot keep selling on a lapsed licence because nobody looked.
 */
export async function sweepHealthcareLicences(now = new Date()) {
  return withTenantContext(
    { ...healthcarePlatformContext('healthcare.provider.sweep'), tenantId: null },
    async (tx) => {
      const expired = await tx.healthcareProviderCredential.findMany({
        where: { status: 'VERIFIED', expires_at: { not: null, lte: now } },
      });
      let credentialsExpired = 0;
      const affectedProviders = new Set<number>();
      for (const credential of expired) {
        await tx.healthcareProviderCredential.update({
          where: { id: credential.id },
          data: { status: 'EXPIRED' },
        });
        credentialsExpired += 1;
        affectedProviders.add(credential.provider_id);
      }

      let providersSuspended = 0;
      for (const providerId of affectedProviders) {
        const provider = await tx.healthcareProviderProfile.findUnique({ where: { id: providerId } });
        if (!provider) continue;
        const credentials = await tx.healthcareProviderCredential.findMany({ where: { provider_id: providerId } });
        const evaluation = evaluateProviderVerification({ providerTypes: provider.provider_types, credentials, now });
        if (evaluation.verifiable) continue;
        if (provider.status === 'VERIFIED') {
          await tx.healthcareProviderProfile.update({
            where: { id: providerId },
            data: { status: 'EXPIRED', is_published: false, verification_level: 'NONE' },
          });
          providersSuspended += 1;
        }
        const suspendedListings = await tx.healthcareMedicine.updateMany({
          where: { provider_id: providerId, listing_status: 'PUBLISHED' },
          data: { listing_status: 'SUSPENDED' },
        });
        await tx.healthcareServiceOffering.updateMany({
          where: { provider_id: providerId, status: 'ACTIVE' },
          data: { status: 'SUSPENDED' },
        });
        await recordReviewDecision(tx, {
          resourceType: 'PROVIDER',
          resourceId: providerId,
          providerId,
          action: 'EXPIRED',
          previousStatus: provider.status,
          newStatus: 'EXPIRED',
          reason: `Licence expired: ${evaluation.invalid.join(', ') || evaluation.missing.join(', ')}`,
          evidence: { suspendedListings: suspendedListings.count },
          actor: { userId: null, role: 'SYSTEM' },
          tenantId: provider.tenant_id,
        });
      }

      // Providers nearing expiry are flagged for renewal, not suspended.
      const renewalWindow = new Date(now.getTime() + 30 * 86_400_000);
      const due = await tx.healthcareProviderProfile.findMany({
        where: { status: 'VERIFIED', verification_expires_at: { not: null, lte: renewalWindow } },
      });
      let renewalsFlagged = 0;
      for (const provider of due) {
        await tx.healthcareProviderProfile.update({ where: { id: provider.id }, data: { status: 'RENEWAL_DUE' } });
        renewalsFlagged += 1;
      }

      return { credentialsExpired, providersSuspended, renewalsFlagged };
    },
  );
}

/** Exposed for the admin console: expiring licences in the next N days. */
export async function listExpiringCredentials(days = 30) {
  const now = new Date();
  const until = new Date(now.getTime() + Math.max(1, days) * 86_400_000);
  return withTenantContext(healthcarePlatformContext('healthcare.provider.admin.expiring'), async (tx) =>
    tx.healthcareProviderCredential.findMany({
      where: { status: 'VERIFIED', expires_at: { not: null, lte: until } },
      orderBy: { expires_at: 'asc' },
      select: {
        id: true, provider_id: true, credential_type: true, credential_number: true,
        expires_at: true, issuer: true, status: true,
      },
    }),
  );
}

/** Used by the admin console when it opens a provider's audit trail. */
export async function auditProviderRecord(actor: HealthcareActor, providerId: number) {
  await recordHealthcareAccess({
    actor: { ...actor, actorType: 'ADMIN' },
    resourceType: 'PROVIDER',
    resourceId: providerId,
    action: 'VIEW',
    purpose: 'PROVIDER_VERIFICATION_REVIEW',
    lawfulBasis: 'REGULATORY_OVERSIGHT',
    metadata: { surface: 'admin_review_center' },
  });
}

// Re-export for tests and call sites that only import this module.
export { getRegionPolicy };
