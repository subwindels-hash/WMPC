// ============================================================
// WMPC — Healthcare services (consultations, screenings, clinics)
//
// A verified provider lists a clinical service; the SERVICE/BOOKING product
// remains the commerce object, so price, payment, booking slots, reminders and
// reviews reuse the existing engines. Bookings are made through
// `appointment.service.bookAppointment` — there is no second booking system.
//
// Distinct from wellness: the offering names the licensed professional behind
// it, and WMPC never claims to provide the treatment itself.
// ============================================================

import { Prisma } from '@prisma/client';
import { withTenantContext, withTenantId, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import {
  REQUIRED_CONSENTS_FOR_SERVICE,
  consentsSatisfied,
  publicProviderName,
} from './healthcareCompliance.js';
import {
  healthcarePlatformContext,
  recordReviewDecision,
  recordHealthcareAccess,
  type HealthcareActor,
} from './healthcareAudit.service.js';
import { evaluateRegionCapability } from './healthcareCompliance.js';
import { getRegionPolicy } from './healthcareRegion.service.js';

export const SERVICE_TYPES = [
  'CONSULTATION',
  'SCREENING',
  'VACCINATION',
  'HOME_CARE',
  'TELEHEALTH',
  'DIAGNOSTIC',
  'PHARMACIST_CONSULTATION',
  'WELLNESS_PROGRAMME',
  'OTHER',
] as const;

export async function upsertHealthcareService(
  userId: number,
  input: {
    serviceUid?: string;
    serviceType: string;
    title: string;
    description?: string;
    deliveryMode?: 'IN_PERSON' | 'VIRTUAL' | 'BOTH';
    countryCode: string;
    state?: string;
    city?: string;
    price?: number;
    currency?: string;
    durationMinutes?: number;
    professionalUserId?: number;
    professionalCredentialId?: number;
    productId?: number;
  },
) {
  const serviceType = String(input.serviceType || '').toUpperCase();
  if (!(SERVICE_TYPES as readonly string[]).includes(serviceType)) {
    throw createError(400, 'INVALID_SERVICE_TYPE', `serviceType must be one of ${SERVICE_TYPES.join(', ')}`);
  }
  const country = String(input.countryCode || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) throw createError(400, 'INVALID_COUNTRY', 'A two-letter country code is required');
  return withTenantContext(getServiceContext('healthcare.service.upsert'), async (tx) => {
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { vendor_user_id: userId } });
    if (!provider || provider.status !== 'VERIFIED' || !provider.is_published) {
      throw createError(403, 'PROVIDER_NOT_VERIFIED', 'Only verified, published providers can offer clinical services');
    }
    if (!provider.operating_countries.map((code) => code.toUpperCase()).includes(country)) {
      throw createError(403, 'PROVIDER_NOT_LICENSED_FOR_COUNTRY', 'Your provider profile does not cover this country');
    }
    const policy = await getRegionPolicy(country);
    const capability = serviceType === 'TELEHEALTH' || input.deliveryMode === 'VIRTUAL' ? 'TELEHEALTH' : 'HEALTHCARE_SERVICES';
    const decision = evaluateRegionCapability(policy, capability, country);
    if (!decision.allowed) throw createError(403, decision.code, decision.reason, { countryCode: country });

    if (input.professionalUserId) {
      const staff = await tx.healthcareProviderStaff.findFirst({
        where: { provider_id: provider.id, user_id: input.professionalUserId, is_active: true },
      });
      if (!staff) throw createError(400, 'PROFESSIONAL_NOT_STAFF', 'The named professional must be active staff of this provider');
      if (!staff.licence_number) {
        throw createError(400, 'PROFESSIONAL_LICENCE_REQUIRED', 'A licensed professional must be named on a clinical service');
      }
    }
    if (input.productId) {
      const product = await tx.product.findUnique({ where: { id: input.productId } });
      if (!product || product.vendor_id !== userId) {
        throw createError(403, 'PRODUCT_NOT_OWNED', 'The linked service product must belong to your vendor account');
      }
      if (product.product_type !== 'SERVICE' && product.product_type !== 'BOOKING') {
        throw createError(400, 'PRODUCT_TYPE_INVALID', 'The linked product must be a SERVICE or BOOKING product');
      }
    }
    const data = {
      provider_id: provider.id,
      product_id: input.productId ?? null,
      service_type: serviceType,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      delivery_mode: input.deliveryMode ?? 'IN_PERSON',
      country_code: country,
      state: input.state?.trim() || null,
      city: input.city?.trim() || null,
      price: input.price != null ? new Prisma.Decimal(input.price) : null,
      currency: (input.currency ?? 'NGN').toUpperCase().slice(0, 3),
      duration_minutes: input.durationMinutes ?? null,
      professional_user_id: input.professionalUserId ?? null,
      professional_credential_id: input.professionalCredentialId ?? null,
      status: 'PENDING_REVIEW',
    };
    const existing = input.serviceUid
      ? await tx.healthcareServiceOffering.findUnique({ where: { service_uid: input.serviceUid } })
      : null;
    if (existing && existing.provider_id !== provider.id) {
      throw createError(404, 'SERVICE_NOT_FOUND', 'Service not found');
    }
    const saved = existing
      ? await tx.healthcareServiceOffering.update({ where: { id: existing.id }, data })
      : await tx.healthcareServiceOffering.create({
          data: withTenantId({ ...data, service_uid: `HCS-${Math.random().toString(16).slice(2, 12).toUpperCase()}` }),
        });
    await recordReviewDecision(tx, {
      resourceType: 'SERVICE',
      resourceId: saved.id,
      providerId: provider.id,
      action: 'SUBMITTED',
      previousStatus: existing?.status ?? null,
      newStatus: saved.status,
      reason: 'Clinical service submitted for review',
      actor: { userId, role: 'VENDOR' },
      tenantId: provider.tenant_id,
    });
    return saved;
  });
}

export async function listMyHealthcareServices(userId: number) {
  return withTenantContext(getServiceContext('healthcare.service.mine'), async (tx) => {
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { vendor_user_id: userId } });
    if (!provider) return [];
    return tx.healthcareServiceOffering.findMany({ where: { provider_id: provider.id }, orderBy: { created_at: 'desc' } });
  });
}

/** Public service directory — verified providers, active offerings only. */
export async function listPublicHealthcareServices(filter: {
  country: string;
  serviceType?: string;
  city?: string;
  q?: string;
  limit?: number;
}) {
  const country = String(filter.country || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) throw createError(400, 'COUNTRY_REQUIRED', 'A country is required');
  const policy = await getRegionPolicy(country);
  const decision = evaluateRegionCapability(policy, 'HEALTHCARE_SERVICES', country);
  if (!decision.allowed) return { items: [], unavailable: true, reason: decision.reason, code: decision.code, country };
  return withTenantContext(healthcarePlatformContext('healthcare.service.public'), async (tx) => {
    const providers = await tx.healthcareProviderProfile.findMany({
      where: { status: 'VERIFIED', is_published: true, operating_countries: { has: country } },
      select: { id: true, public_slug: true, legal_name: true, trading_name: true, verification_level: true, primary_type: true },
    });
    if (providers.length === 0) return { items: [], unavailable: false, reason: null, code: 'NO_PROVIDERS', country };
    const rows = await tx.healthcareServiceOffering.findMany({
      where: {
        provider_id: { in: providers.map((provider) => provider.id) },
        status: 'ACTIVE',
        country_code: country,
        ...(filter.serviceType ? { service_type: filter.serviceType.toUpperCase() } : {}),
        ...(filter.city ? { city: { contains: filter.city, mode: 'insensitive' } } : {}),
        ...(filter.q ? { OR: [
          { title: { contains: filter.q, mode: 'insensitive' } },
          { description: { contains: filter.q, mode: 'insensitive' } },
        ] } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: Math.min(60, Math.max(1, filter.limit ?? 30)),
    });
    return {
      items: rows.map((row) => {
        const provider = providers.find((candidate) => candidate.id === row.provider_id)!;
        return {
          serviceUid: row.service_uid,
          serviceType: row.service_type,
          title: row.title,
          description: row.description,
          deliveryMode: row.delivery_mode,
          countryCode: row.country_code,
          city: row.city,
          price: row.price,
          currency: row.currency,
          durationMinutes: row.duration_minutes,
          provider: {
            slug: provider.public_slug,
            name: publicProviderName(provider),
            verificationLevel: provider.verification_level,
            providerType: provider.primary_type,
          },
          // Explicit: WMPC is the marketplace, not the clinician.
          deliveredBy: 'INDEPENDENT_LICENSED_PROVIDER',
        };
      }),
      unavailable: false,
      reason: null,
      code: 'OK',
      country,
    };
  });
}

export async function reviewHealthcareService(
  actor: HealthcareActor,
  serviceUid: string,
  input: { decision: 'APPROVE' | 'REJECT' | 'SUSPEND'; reason?: string },
) {
  return withTenantContext(getServiceContext('healthcare.service.review'), async (tx) => {
    const service = await tx.healthcareServiceOffering.findUnique({ where: { service_uid: serviceUid } });
    if (!service) throw createError(404, 'SERVICE_NOT_FOUND', 'Service not found');
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { id: service.provider_id } });
    if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
    if (input.decision === 'APPROVE') {
      if (provider.status !== 'VERIFIED') {
        throw createError(409, 'PROVIDER_NOT_VERIFIED', 'Cannot approve a service from an unverified provider');
      }
      const policy = await getRegionPolicy(service.country_code);
      const capability = service.delivery_mode === 'VIRTUAL' ? 'TELEHEALTH' : 'HEALTHCARE_SERVICES';
      const decision = evaluateRegionCapability(policy, capability, service.country_code);
      if (!decision.allowed) throw createError(403, decision.code, decision.reason);
      const saved = await tx.healthcareServiceOffering.update({
        where: { id: service.id },
        data: { status: 'ACTIVE', approved_by: actor.userId, approved_at: new Date() },
      });
      await recordReviewDecision(tx, {
        resourceType: 'SERVICE', resourceId: service.id, providerId: provider.id,
        action: 'APPROVED', previousStatus: service.status, newStatus: saved.status,
        reason: input.reason ?? 'Service approved', actor, tenantId: provider.tenant_id,
      });
      await recordAdminAudit(actor.userId, 'healthcare.service.approve', 'healthcare_service_offering', service.id, {});
      return saved;
    }
    if (!input.reason?.trim()) throw createError(400, 'REASON_REQUIRED', 'A reason is required for this decision');
    const saved = await tx.healthcareServiceOffering.update({
      where: { id: service.id },
      data: { status: input.decision === 'REJECT' ? 'REJECTED' : 'SUSPENDED' },
    });
    await recordReviewDecision(tx, {
      resourceType: 'SERVICE', resourceId: service.id, providerId: provider.id,
      action: input.decision === 'REJECT' ? 'REJECTED' : 'SUSPENDED',
      previousStatus: service.status, newStatus: saved.status, reason: input.reason,
      actor, tenantId: provider.tenant_id,
    });
    return saved;
  });
}

/**
 * Book a clinical service. Consent to share health information with the
 * provider is required (the provider needs it to deliver care), and virtual
 * services additionally require the country to permit telehealth.
 */
export async function bookHealthcareService(
  customerId: number,
  input: { serviceUid: string; slotStart: string; slotEnd: string; notes?: string; timezone?: string },
  meta: { ipAddress?: string | null; userAgent?: string | null; requestId?: string | null } = {},
) {
  const start = new Date(input.slotStart);
  const end = new Date(input.slotEnd);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    throw createError(400, 'INVALID_SLOT', 'A valid appointment slot is required');
  }
  return withTenantContext(getServiceContext('healthcare.service.book'), async (tx) => {
    const service = await tx.healthcareServiceOffering.findUnique({ where: { service_uid: input.serviceUid } });
    if (!service || service.status !== 'ACTIVE') {
      throw createError(404, 'SERVICE_NOT_FOUND', 'Service not found');
    }
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { id: service.provider_id } });
    if (!provider || provider.status !== 'VERIFIED' || !provider.is_published) {
      throw createError(409, 'PROVIDER_NOT_AVAILABLE', 'This provider is not currently available for bookings');
    }
    const policy = await getRegionPolicy(service.country_code);
    const capability = service.delivery_mode === 'VIRTUAL' ? 'TELEHEALTH' : 'HEALTHCARE_SERVICES';
    const decision = evaluateRegionCapability(policy, capability, service.country_code);
    if (!decision.allowed) throw createError(403, decision.code, decision.reason);

    // Telehealth is a separately regulated capability: it has its own flag and
    // its own country switch. Enabling in-person services never enables it.
    const [{ assertFeatureEnabled }, { FEATURE_KEYS }] = await Promise.all([
      import('../platformFeatureControl.service.js'),
      import('../platformFeatureControl.catalog.js'),
    ]);
    await assertFeatureEnabled(FEATURE_KEYS.COMMERCE_PHARMACY_SERVICES);
    if (service.delivery_mode === 'VIRTUAL') {
      await assertFeatureEnabled(FEATURE_KEYS.COMMERCE_PHARMACY_TELEHEALTH);
    }

    const consents = await tx.healthcareConsent.findMany({ where: { user_id: customerId } });
    const consentState = consentsSatisfied(consents, REQUIRED_CONSENTS_FOR_SERVICE);
    if (!consentState.satisfied) {
      throw createError(403, 'CONSENT_REQUIRED', 'Consent is required to share your health information with the provider', {
        missing: consentState.missing,
      });
    }
    if (!service.product_id) {
      throw createError(409, 'SERVICE_NOT_BOOKABLE', 'This service has no bookable product yet');
    }
    const { bookAppointment } = await import('../appointment.service.js');
    const appointment = await bookAppointment({
      productId: service.product_id,
      vendorId: provider.vendor_user_id,
      customerId,
      slotStart: start,
      slotEnd: end,
      timezone: input.timezone,
      notes: input.notes,
    });
    await recordHealthcareAccess({
      actor: { userId: customerId, role: 'CUSTOMER', actorType: 'PATIENT', ...meta },
      patientUserId: customerId,
      resourceType: 'PROVIDER',
      resourceId: provider.id,
      action: 'SHARE',
      purpose: 'APPOINTMENT_BOOKING',
      lawfulBasis: 'PATIENT_CONSENT',
      metadata: { serviceUid: service.service_uid },
    });
    return {
      appointment,
      provider: { slug: provider.public_slug, name: publicProviderName(provider) },
      // WMPC is the marketplace; the provider delivers the care.
      fulfilledBy: 'INDEPENDENT_LICENSED_PROVIDER',
      notice: 'WMPC does not provide medical treatment. The appointment is delivered by the independently licensed provider named on this booking.',
    };
  });
}



/** Administrator queue for clinical-service approval. */
export async function listServicesForReview(filter: { status?: string; limit?: number } = {}) {
  return withTenantContext(healthcarePlatformContext('healthcare.service.admin.list'), async (tx) => {
    const rows = await tx.healthcareServiceOffering.findMany({
      where: filter.status ? { status: filter.status } : {},
      orderBy: [{ status: 'asc' }, { created_at: 'asc' }],
      take: Math.min(200, Math.max(1, filter.limit ?? 100)),
    });
    const providerIds = [...new Set(rows.map((row) => row.provider_id))];
    const providers = providerIds.length
      ? await tx.healthcareProviderProfile.findMany({
          where: { id: { in: providerIds } },
          select: {
            id: true, public_slug: true, legal_name: true, trading_name: true,
            status: true, is_published: true, provider_types: true, registration_country: true,
          },
        })
      : [];
    return rows.map((row) => ({
      ...row,
      provider: providers.find((provider) => provider.id === row.provider_id) ?? null,
    }));
  });
}
