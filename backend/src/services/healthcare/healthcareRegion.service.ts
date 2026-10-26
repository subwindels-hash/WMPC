// ============================================================
// WMPC — Country capability policy for pharmacy & healthcare
//
// The pharmacy section is available in a country ONLY when an authorised
// administrator has completed the legal review and activated that country.
// There is no seed data and no default-on country: a missing row means "not
// reviewed", which the storefront reports honestly.
//
// Activation is guarded: the mandatory legal fields must be present, otherwise
// there is nothing for a later inspector (or a customer) to rely on.
// ============================================================

import { Prisma } from '@prisma/client';
import { withTenantContext, withTenantId, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordReviewDecision, healthcarePlatformContext, type HealthcareActor } from './healthcareAudit.service.js';
import { evaluateRegionCapability } from './healthcareCompliance.js';

const MANDATORY_ACTIVATION_FIELDS = [
  'regulator_name',
  'law_reference',
  'pharmacy_licensing_rule',
  'prescription_rule',
  'medicine_registration_rule',
  'data_protection_rule',
] as const;

export interface RegionPolicyInput {
  countryCode: string;
  status?: string;
  pharmacy_enabled?: boolean;
  otc_enabled?: boolean;
  prescription_enabled?: boolean;
  controlled_medicines_enabled?: boolean;
  telehealth_enabled?: boolean;
  provider_types_allowed?: string[];
  medicine_categories_allowed?: string[];
  regulator_name?: string | null;
  regulator_reference?: string | null;
  pharmacy_licensing_rule?: string | null;
  prescription_rule?: string | null;
  medicine_registration_rule?: string | null;
  import_rule?: string | null;
  delivery_rule?: string | null;
  professional_practice_rule?: string | null;
  data_protection_rule?: string | null;
  law_reference?: string | null;
  legal_basis_notes?: string | null;
  prescription_retention_days?: number;
  access_log_retention_days?: number;
  require_pharmacist_review?: boolean;
  require_identity_verification?: boolean;
}

export const REGION_STATUSES = ['NOT_CONFIGURED', 'LEGAL_REVIEW', 'ACTIVE', 'SUSPENDED', 'PROHIBITED'] as const;

/** Read one country policy. Public read; contains no personal data. */
export async function getRegionPolicy(countryCode: string) {
  const code = String(countryCode || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) {
    throw createError(400, 'INVALID_COUNTRY', 'A two-letter ISO country code is required');
  }
  return withTenantContext(healthcarePlatformContext('healthcare.region.read'), async (tx) =>
    tx.healthcareRegionPolicy.findUnique({ where: { country_code: code } }),
  );
}

/** All configured countries, for the admin console. */
export async function listRegionPolicies() {
  return withTenantContext(healthcarePlatformContext('healthcare.region.list'), async (tx) =>
    tx.healthcareRegionPolicy.findMany({ orderBy: { country_code: 'asc' } }),
  );
}

/**
 * What customers may see: capability flags for ACTIVE countries only. Legal
 * notes, reviewer ids and internal rule text stay on the admin surface.
 */
export async function publicAvailability() {
  return withTenantContext(healthcarePlatformContext('healthcare.region.public'), async (tx) => {
    const rows = await tx.healthcareRegionPolicy.findMany({ orderBy: { country_code: 'asc' } });
    return {
      countries: rows
        .filter((row) => row.status === 'ACTIVE')
        .map((row) => ({
          countryCode: row.country_code,
          pharmacy: row.pharmacy_enabled,
          otc: row.otc_enabled,
          prescription: row.prescription_enabled,
          controlled: row.controlled_medicines_enabled,
          telehealth: row.telehealth_enabled,
          providerTypes: row.provider_types_allowed,
          medicineCategories: row.medicine_categories_allowed,
          pharmacistReviewRequired: row.require_pharmacist_review,
        })),
      // Honest disclosure instead of a fake catalogue: these countries have no
      // lawful pharmacy capability configured yet.
      pendingCountries: rows
        .filter((row) => row.status === 'LEGAL_REVIEW')
        .map((row) => row.country_code),
      policyVersion: '2026-10-25',
    };
  });
}

/** Region decision used by every write path (publishing, checkout, bookings). */
export async function requireRegionCapability(
  countryCode: string | null | undefined,
  capability: Parameters<typeof evaluateRegionCapability>[1],
) {
  const code = String(countryCode || '').trim().toUpperCase();
  const policy = code ? await getRegionPolicy(code) : null;
  const decision = evaluateRegionCapability(policy, capability, code);
  if (!decision.allowed) {
    throw createError(403, decision.code, decision.reason, { countryCode: code || null, capability });
  }
  return policy!;
}

export function assertActivationEvidence(input: RegionPolicyInput): void {
  if (input.status !== 'ACTIVE') return;
  const missing = MANDATORY_ACTIVATION_FIELDS.filter((field) => {
    const value = (input as unknown as Record<string, unknown>)[field];
    return !value || String(value).trim().length < 3;
  });
  if (missing.length > 0) {
    throw createError(
      400,
      'REGION_ACTIVATION_INCOMPLETE',
      'A country cannot be activated until its legal basis is recorded',
      { missingFields: missing },
    );
  }
  if (!input.pharmacy_enabled && !input.telehealth_enabled) {
    throw createError(400, 'REGION_ACTIVATION_EMPTY', 'Activate at least one capability (pharmacy or healthcare services)');
  }
}

/**
 * Create or update a country policy. Only ADMIN and SUPER_ADMIN reach this
 * service (the route enforces it); control administrators get read-only access.
 */
export async function upsertRegionPolicy(actor: HealthcareActor, input: RegionPolicyInput) {
  const code = String(input.countryCode || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) throw createError(400, 'INVALID_COUNTRY', 'A two-letter ISO country code is required');
  if (input.status && !(REGION_STATUSES as readonly string[]).includes(input.status)) {
    throw createError(400, 'INVALID_REGION_STATUS', `status must be one of ${REGION_STATUSES.join(', ')}`);
  }
  if (input.status === 'PROHIBITED' && (input.pharmacy_enabled || input.prescription_enabled || input.telehealth_enabled)) {
    throw createError(400, 'PROHIBITED_REGION_CANNOT_ENABLE', 'A prohibited country cannot have any healthcare capability enabled');
  }
  assertActivationEvidence(input);

  const tenantId = getServiceContext('healthcare.region.write').tenantId ?? null;
  return withTenantContext(getServiceContext('healthcare.region.write'), async (tx) => {
    const existing = await tx.healthcareRegionPolicy.findUnique({ where: { country_code: code } });
    const now = new Date();
    const data = {
      country_code: code,
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.pharmacy_enabled !== undefined ? { pharmacy_enabled: input.pharmacy_enabled } : {}),
      ...(input.otc_enabled !== undefined ? { otc_enabled: input.otc_enabled } : {}),
      ...(input.prescription_enabled !== undefined ? { prescription_enabled: input.prescription_enabled } : {}),
      ...(input.controlled_medicines_enabled !== undefined ? { controlled_medicines_enabled: input.controlled_medicines_enabled } : {}),
      ...(input.telehealth_enabled !== undefined ? { telehealth_enabled: input.telehealth_enabled } : {}),
      ...(input.provider_types_allowed !== undefined ? { provider_types_allowed: input.provider_types_allowed } : {}),
      ...(input.medicine_categories_allowed !== undefined ? { medicine_categories_allowed: input.medicine_categories_allowed } : {}),
      ...(input.regulator_name !== undefined ? { regulator_name: input.regulator_name } : {}),
      ...(input.regulator_reference !== undefined ? { regulator_reference: input.regulator_reference } : {}),
      ...(input.pharmacy_licensing_rule !== undefined ? { pharmacy_licensing_rule: input.pharmacy_licensing_rule } : {}),
      ...(input.prescription_rule !== undefined ? { prescription_rule: input.prescription_rule } : {}),
      ...(input.medicine_registration_rule !== undefined ? { medicine_registration_rule: input.medicine_registration_rule } : {}),
      ...(input.import_rule !== undefined ? { import_rule: input.import_rule } : {}),
      ...(input.delivery_rule !== undefined ? { delivery_rule: input.delivery_rule } : {}),
      ...(input.professional_practice_rule !== undefined ? { professional_practice_rule: input.professional_practice_rule } : {}),
      ...(input.data_protection_rule !== undefined ? { data_protection_rule: input.data_protection_rule } : {}),
      ...(input.law_reference !== undefined ? { law_reference: input.law_reference } : {}),
      ...(input.legal_basis_notes !== undefined ? { legal_basis_notes: input.legal_basis_notes } : {}),
      ...(input.prescription_retention_days !== undefined ? { prescription_retention_days: input.prescription_retention_days } : {}),
      ...(input.access_log_retention_days !== undefined ? { access_log_retention_days: input.access_log_retention_days } : {}),
      ...(input.require_pharmacist_review !== undefined ? { require_pharmacist_review: input.require_pharmacist_review } : {}),
      ...(input.require_identity_verification !== undefined ? { require_identity_verification: input.require_identity_verification } : {}),
      ...(input.status === 'ACTIVE'
        ? {
            activated_by: actor.userId,
            activated_at: existing?.activated_at ?? now,
            reviewed_by: actor.userId,
            reviewed_at: now,
            suspension_reason: null,
          }
        : {}),
      ...(input.status === 'SUSPENDED' ? { suspension_reason: input.legal_basis_notes ?? 'Suspended by administrator' } : {}),
    };
    const saved = existing
      ? await tx.healthcareRegionPolicy.update({ where: { country_code: code }, data })
      : await tx.healthcareRegionPolicy.create({ data: withTenantId({ ...data, status: input.status ?? 'NOT_CONFIGURED' }) });

    if (existing?.status !== saved.status) {
      await recordReviewDecision(tx, {
        resourceType: 'REGION',
        resourceId: saved.id,
        action: saved.status === 'ACTIVE' ? 'ACTIVATED' : saved.status === 'SUSPENDED' ? 'SUSPENDED' : 'REVIEWED',
        previousStatus: existing?.status ?? null,
        newStatus: saved.status,
        reason: input.legal_basis_notes ?? input.status ?? null,
        // Evidence stored with the decision is the legal basis, never the
        // internal free-text notes of another country or a personal record.
        evidence: {
          countryCode: code,
          regulator: saved.regulator_name,
          lawReference: saved.law_reference,
          capabilities: {
            pharmacy: saved.pharmacy_enabled,
            otc: saved.otc_enabled,
            prescription: saved.prescription_enabled,
            controlled: saved.controlled_medicines_enabled,
            telehealth: saved.telehealth_enabled,
          },
        },
        actor,
        tenantId,
      });
    }
    return saved;
  });
}

/** Suspend a country immediately (regulator instruction, safety event). */
export async function suspendRegion(actor: HealthcareActor, countryCode: string, reason: string) {
  const code = countryCode.trim().toUpperCase();
  return upsertRegionPolicy(actor, {
    countryCode: code,
    status: 'SUSPENDED',
    legal_basis_notes: reason,
  });
}

export type { Prisma };
