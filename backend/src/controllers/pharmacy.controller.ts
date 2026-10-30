// ============================================================
// WMPC — Pharmacy & Healthcare HTTP surface
//
// One controller for the vertical, grouped by audience:
//   public    — categories, availability, provider directory, catalogue
//   customer  — consent, prescriptions, documents, services, pharmacy orders
//   vendor    — provider application, credentials, staff, listings, reviews
//   admin     — verification, listings, regions, incidents, audit
//
// Everything sensitive is owner-scoped or capability-gated; no endpoint
// accepts a patient id from the client.
// ============================================================

import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import * as region from '../services/healthcare/healthcareRegion.service.js';
import * as providers from '../services/healthcare/healthcareProvider.service.js';
import * as catalogue from '../services/healthcare/healthcareCatalogue.service.js';
import * as prescriptions from '../services/healthcare/prescription.service.js';
import * as orders from '../services/healthcare/healthcareOrder.service.js';
import * as services from '../services/healthcare/healthcareServiceOffering.service.js';
import * as incidents from '../services/healthcare/healthcareIncident.service.js';
import * as audit from '../services/healthcare/healthcareAudit.service.js';
import * as documents from '../services/healthcare/healthcareDocuments.service.js';
import {
  HEALTHCARE_CATEGORIES,
  MEDICINE_TYPES,
  PROVIDER_TYPES,
  SERVICE_META,
  evaluateRegionCapability,
  type RegionCapability,
} from '../services/healthcare/healthcareCompliance.js';
import { answerHealthQuestion, HEALTH_ASSISTANT_DISCLAIMER } from '../services/healthcare/healthAssistant.service.js';
import { listHealthArticles, getHealthArticle } from '../services/healthcare/healthEducation.service.js';
import { benefitsOverview, checkBenefitsCover } from '../services/healthcare/healthBenefits.service.js';
import { healthcareActorFromRequest, healthcareVendorActor } from '../middleware/healthcare.middleware.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { scanBufferForMalware } from '../services/malwareScanner.service.js';

function userId(req: Request): number {
  if (!req.user?.userId) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.user.userId;
}

function country(value: unknown): string {
  const code = String(value ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) {
    throw createError(400, 'COUNTRY_REQUIRED', 'A two-letter destination country is required');
  }
  return code;
}

// ------------------------------------------------------------------
// Public
// ------------------------------------------------------------------

/**
 * The section hub. Honest by design: it lists the categories WMPC supports and
 * the countries where the service is actually available, and states plainly
 * where it is not.
 */
export async function getHealthcareOverview(req: Request, res: Response, next: NextFunction) {
  try {
    const availability = await region.publicAvailability();
    const requested = typeof req.query.country === 'string' ? req.query.country.toUpperCase() : null;
    const current = requested && /^[A-Z]{2}$/.test(requested)
      ? {
          country: requested,
          policy: await region.getRegionPolicy(requested).catch(() => null),
        }
      : null;
    const requestedPolicy = current?.policy;
    successResponse(res, {
      categories: HEALTHCARE_CATEGORIES,
      availability,
      currentCountry: requested,
      availableHere: Boolean(requestedPolicy && requestedPolicy.status === 'ACTIVE'),
      unavailableReason: requestedPolicy && requestedPolicy.status === 'ACTIVE'
        ? null
        : `Pharmacy and healthcare services are not yet available${requested ? ` in ${requested}` : ''}. WMPC is completing licensing and prescription-handling requirements for each country before enabling sales.`,
      disclosures: {
        marketplaceRole: 'WMPC is a marketplace. Medicines are supplied by independently licensed pharmacies; clinical services are delivered by independently licensed professionals.',
        prescriptionPolicy: 'Prescription-only medicines require a valid prescription and review by a licensed pharmacist. WMPC checkout cannot bypass this.',
        verificationPolicy: 'A provider appears as verified only after WMPC has reviewed the required licences and permits.',
      },
      supportedProviderTypes: PROVIDER_TYPES,
      medicineTypes: MEDICINE_TYPES,
      serviceMeta: SERVICE_META,
    });
  } catch (error) { next(error); }
}

export async function getHealthcareAvailability(req: Request, res: Response, next: NextFunction) {
  try {
    const code = country(req.query.country ?? req.query.countryCode);
    const policy = await region.getRegionPolicy(code);
    const capabilities = {
      pharmacy: regionDecision(policy, 'PHARMACY', code),
      otc: regionDecision(policy, 'OTC', code),
      prescription: regionDecision(policy, 'PRESCRIPTION', code),
      controlled: regionDecision(policy, 'CONTROLLED', code),
      telehealth: regionDecision(policy, 'TELEHEALTH', code),
      healthcareServices: regionDecision(policy, 'HEALTHCARE_SERVICES', code),
    };
    successResponse(res, {
      country: code,
      configured: Boolean(policy),
      status: policy?.status ?? 'NOT_CONFIGURED',
      capabilities,
      pharmacistReviewRequired: policy?.require_pharmacist_review ?? true,
      retentionDays: policy?.prescription_retention_days ?? null,
      disclosure: policy?.status === 'ACTIVE'
        ? `Pharmacy services are available in ${code}.`
        : `Pharmacy services are not yet available in ${code}.`,
    });
  } catch (error) { next(error); }
}

function regionDecision(
  policy: Awaited<ReturnType<typeof region.getRegionPolicy>>,
  capability: RegionCapability,
  code: string,
) {
  return evaluateRegionCapability(policy, capability, code);
}

export async function listHealthcareProviders(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      country: z.string().length(2).optional(),
      type: z.string().optional(),
      capability: z.string().optional(),
      q: z.string().max(120).optional(),
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(60).optional(),
    }).parse(req.query);
    const result = await providers.listPublicProviders(query);
    successResponse(res, result.items, 200, {
      pagination: { page: result.page, limit: result.limit, total: result.total, totalPages: Math.ceil(result.total / result.limit) },
    });
  } catch (error) { next(error); }
}

export async function getHealthcareProvider(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await providers.getPublicProvider(String(req.params.slug)));
  } catch (error) { next(error); }
}

export async function listHealthcareMedicines(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      country: z.string().length(2),
      q: z.string().max(120).optional(),
      medicineType: z.string().optional(),
      provider: z.string().optional(),
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(60).optional(),
    }).parse(req.query);
    const result = await catalogue.listPublicMedicines(query);
    successResponse(res, result.items, 200, {
      unavailable: result.unavailable,
      reason: result.reason,
      code: result.code,
      country: result.country,
      pagination: { page: result.page, limit: result.limit, total: result.total, totalPages: result.limit ? Math.ceil(result.total / result.limit) : 0 },
    });
  } catch (error) { next(error); }
}

export async function getHealthcareMedicine(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) throw createError(400, 'INVALID_PRODUCT', 'Invalid product id');
    successResponse(res, await catalogue.getPublicMedicine(productId, country(req.query.country)));
  } catch (error) { next(error); }
}

export async function listHealthcareServices(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      country: z.string().length(2),
      serviceType: z.string().optional(),
      city: z.string().max(80).optional(),
      q: z.string().max(120).optional(),
      limit: z.coerce.number().int().min(1).max(60).optional(),
    }).parse(req.query);
    const result = await services.listPublicHealthcareServices(query);
    successResponse(res, result.items, 200, {
      unavailable: result.unavailable,
      reason: result.reason,
      code: result.code,
      country: result.country,
    });
  } catch (error) { next(error); }
}

export async function getPrescriptionRequirements(_req: Request, res: Response, next: NextFunction) {
  try {
    const { REQUIRED_CONSENTS_FOR_PRESCRIPTION, HEALTHCARE_CONSENT_VERSION, HEALTHCARE_CONSENT_PURPOSES } = await import('../services/healthcare/healthcareCompliance.js');
    successResponse(res, {
      steps: [
        'Grant consent for prescription processing and sharing with the dispensing pharmacy.',
        'Upload or enter your prescription, including the prescriber’s name, licence number and issue date.',
        'A licensed pharmacist verifies the prescription and the items.',
        'Only after approval can a prescription-only medicine be added to an order and paid for.',
      ],
      requiredConsents: REQUIRED_CONSENTS_FOR_PRESCRIPTION,
      consentPurposes: HEALTHCARE_CONSENT_PURPOSES,
      consentVersion: HEALTHCARE_CONSENT_VERSION,
      prescriptionsAreEncrypted: true,
      retention: 'Prescription records are retained for the period required by the applicable country policy, then the clinical payload is destroyed.',
    });
  } catch (error) { next(error); }
}

export async function reportIncident(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      type: z.string(),
      description: z.string().min(10).max(4000),
      severity: z.string().optional(),
      providerId: z.number().int().positive().optional(),
      productId: z.number().int().positive().optional(),
      orderId: z.number().int().positive().optional(),
      prescriptionId: z.number().int().positive().optional(),
    }).strict().parse(req.body);
    const result = await incidents.reportHealthcareIncident(req.user?.userId ?? null, body, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    });
    successResponse(res, result, 201);
  } catch (error) { next(error); }
}

// ------------------------------------------------------------------
// Customer — consent, documents, prescriptions
// ------------------------------------------------------------------

export async function getMyHealthcareConsents(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await prescriptions.getMyConsents(userId(req)));
  } catch (error) { next(error); }
}

export async function setMyHealthcareConsent(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      purpose: z.string(),
      granted: z.boolean(),
      policyVersion: z.string().max(40).optional(),
    }).strict().parse(req.body);
    successResponse(res, await prescriptions.recordConsent(userId(req), body, { ipAddress: req.ip ?? null }));
  } catch (error) { next(error); }
}

/**
 * Encrypted document intake (prescription scans, licence copies). The file is
 * encrypted before storage, never written to the public uploads root, and only
 * an opaque reference is returned.
 */
export async function uploadHealthcareDocument(req: Request, res: Response, next: NextFunction) {
  try {
    const file = (req as Request & { file?: { buffer: Buffer; mimetype: string; size: number } }).file;
    if (!file) throw createError(400, 'DOCUMENT_REQUIRED', 'Attach a document');
    await scanBufferForMalware(file.buffer);
    const stored = await documents.storeHealthcareDocument({ buffer: file.buffer, mime: file.mimetype });
    successResponse(res, {
      documentRef: stored.ref,
      sha256: stored.sha256,
      mime: stored.mime,
      size: stored.size,
      notice: 'Stored encrypted. The document is only readable by authorised recipients and is never included in notifications or public pages.',
    }, 201);
  } catch (error) { next(error); }
}

export async function submitPrescription(req: Request, res: Response, next: NextFunction) {
  try {
    const item = z.object({
      name: z.string().min(1).max(200),
      strength: z.string().max(80).optional(),
      dosageForm: z.string().max(80).optional(),
      quantity: z.number().int().min(1).max(1000),
      directions: z.string().max(1000).optional(),
      substitutionAllowed: z.boolean().optional(),
      medicineId: z.number().int().positive().optional(),
    });
    const body = z.object({
      payload: z.object({
        prescriber: z.object({
          name: z.string().min(2).max(160),
          licenceNumber: z.string().min(2).max(80),
          clinicName: z.string().max(160).optional(),
          countryCode: z.string().length(2),
          contactPhone: z.string().max(40).optional(),
        }),
        patient: z.object({
          fullName: z.string().min(2).max(160),
          dateOfBirth: z.string().max(40).optional(),
          phone: z.string().max(40).optional(),
          address: z.string().max(400).optional(),
        }),
        issuedAt: z.string(),
        validUntil: z.string().optional(),
        items: z.array(item).min(1).max(40),
        notes: z.string().max(2000).optional(),
      }),
      channel: z.enum(['UPLOAD', 'CLINIC', 'TELEHEALTH', 'TRANSFER']).optional(),
      assignedProviderId: z.number().int().positive().nullable().optional(),
      documentRef: z.string().max(80).nullable().optional(),
      documentSha256: z.string().length(64).nullable().optional(),
      documentMime: z.string().max(120).nullable().optional(),
    }).strict().parse(req.body);
    const result = await prescriptions.submitPrescription(userId(req), {
      ...body,
      payload: { ...body.payload, prescriber: { ...body.payload.prescriber, countryCode: body.payload.prescriber.countryCode.toUpperCase() } },
    }, { ipAddress: req.ip ?? null, userAgent: req.header('user-agent') ?? null });
    successResponse(res, result, 201);
  } catch (error) { next(error); }
}

export async function listMyPrescriptions(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await prescriptions.listMyPrescriptions(userId(req)));
  } catch (error) { next(error); }
}

export async function getMyPrescription(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await prescriptions.getMyPrescription(userId(req), String(req.params.ref), {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    }));
  } catch (error) { next(error); }
}

export async function getMyPrescriptionAccess(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await prescriptions.getMyPrescriptionAccessLog(userId(req), String(req.params.ref)));
  } catch (error) { next(error); }
}

export async function cancelMyPrescription(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await prescriptions.cancelPrescription(userId(req), String(req.params.ref)));
  } catch (error) { next(error); }
}

export async function deleteMyPrescription(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await prescriptions.deleteMyPrescription(userId(req), String(req.params.ref)));
  } catch (error) { next(error); }
}

export async function bookHealthcareService(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      slotStart: z.string(),
      slotEnd: z.string(),
      timezone: z.string().max(60).optional(),
      notes: z.string().max(1000).optional(),
    }).strict().parse(req.body);
    successResponse(res, await services.bookHealthcareService(userId(req), {
      serviceUid: String(req.params.serviceUid),
      ...body,
    }, { ipAddress: req.ip ?? null, userAgent: req.header('user-agent') ?? null }), 201);
  } catch (error) { next(error); }
}

export async function listMyPharmacyOrders(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await orders.listMyPharmacyOrders(userId(req)));
  } catch (error) { next(error); }
}

export async function getPharmacyOrderManifest(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await orders.getDispenseManifest(userId(req), Number(req.params.orderId)));
  } catch (error) { next(error); }
}

export async function listMyIncidents(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await incidents.listMyHealthcareIncidents(userId(req)));
  } catch (error) { next(error); }
}

export async function getMyPrescriptionFlags(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      productIds: z.string().min(1).max(2000),
    }).parse(req.query);
    const ids = query.productIds.split(',').map(Number).filter((id) => Number.isInteger(id) && id > 0).slice(0, 100);
    successResponse(res, await orders.productPrescriptionFlags(ids));
  } catch (error) { next(error); }
}

// ------------------------------------------------------------------
// Vendor / provider
// ------------------------------------------------------------------

export async function applyAsHealthcareProvider(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      legalName: z.string().min(3).max(200),
      tradingName: z.string().max(200).optional(),
      providerTypes: z.array(z.string()).min(1).max(6),
      primaryType: z.string().optional(),
      registrationNumber: z.string().max(80).optional(),
      regulatorName: z.string().max(160).optional(),
      registrationCountry: z.string().length(2),
      operatingCountries: z.array(z.string().length(2)).max(20).optional(),
      deliveryCountries: z.array(z.string().length(2)).max(20).optional(),
      contactPhone: z.string().max(40).optional(),
      contactEmail: z.string().email().max(160).optional(),
      publicSummary: z.string().max(600).optional(),
      offersDelivery: z.boolean().optional(),
      offersPickup: z.boolean().optional(),
      acceptsPrescriptions: z.boolean().optional(),
    }).strict().parse(req.body);
    const actor = await healthcareVendorActor(req);
    successResponse(res, await providers.applyAsHealthcareProvider(userId(req), body, {
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    }), 201);
  } catch (error) { next(error); }
}

export async function getMyHealthcareProvider(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await providers.getMyProvider(userId(req)));
  } catch (error) { next(error); }
}

export async function addHealthcareCredential(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      credentialType: z.string(),
      issuer: z.string().max(160).optional(),
      credentialNumber: z.string().max(120).optional(),
      holderName: z.string().max(160).optional(),
      issuedAt: z.string().optional(),
      expiresAt: z.string().optional(),
      documentRef: z.string().max(80).optional(),
      documentSha256: z.string().length(64).optional(),
      documentMime: z.string().max(120).optional(),
      mandatory: z.boolean().optional(),
    }).strict().parse(req.body);
    successResponse(res, await providers.addProviderCredential(userId(req), body, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    }), 201);
  } catch (error) { next(error); }
}

export async function submitHealthcareVerification(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await providers.submitProviderVerification(userId(req), {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    }));
  } catch (error) { next(error); }
}

export async function listHealthcareStaff(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await providers.listProviderStaff(userId(req)));
  } catch (error) { next(error); }
}

export async function addHealthcareStaff(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      staffUserId: z.number().int().positive().optional(),
      staffRole: z.string(),
      fullName: z.string().min(2).max(160),
      licenceNumber: z.string().max(120).optional(),
      licenceExpiresAt: z.string().optional(),
      canReviewPrescriptions: z.boolean().optional(),
      canDispense: z.boolean().optional(),
    }).strict().parse(req.body);
    successResponse(res, await providers.addProviderStaff(userId(req), body), 201);
  } catch (error) { next(error); }
}

export async function listMyMedicines(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await catalogue.listMyMedicines(userId(req)));
  } catch (error) { next(error); }
}

export async function upsertMyMedicine(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      productId: z.number().int().positive(),
      medicineType: z.string(),
      genericName: z.string().max(200).optional(),
      brandName: z.string().max(200).optional(),
      manufacturer: z.string().max(200).optional(),
      strength: z.string().max(80).optional(),
      dosageForm: z.string().max(80).optional(),
      packageSize: z.string().max(80).optional(),
      ingredients: z.record(z.string(), z.any()).optional(),
      activeIngredients: z.array(z.string().max(120)).max(40).optional(),
      approvedIndications: z.string().max(4000).optional(),
      warnings: z.string().max(4000).optional(),
      storageConditions: z.string().max(500).optional(),
      productRegistrationNumber: z.string().max(120).optional(),
      registrationCountry: z.string().length(2).optional(),
      registrationExpiresAt: z.string().optional(),
      isControlled: z.boolean().optional(),
      controlledSchedule: z.string().max(40).optional(),
      prescriptionRequired: z.boolean().optional(),
      pharmacistReviewRequired: z.boolean().optional(),
      importRestricted: z.boolean().optional(),
      coldChainRequired: z.boolean().optional(),
      maxQuantityPerOrder: z.number().int().positive().max(1000).optional(),
      leafletUrl: z.string().url().max(500).optional(),
      approvedInformation: z.record(z.string(), z.any()).optional(),
      regulatoryStatus: z.string().max(40).optional(),
    }).strict().parse(req.body);
    successResponse(res, await catalogue.upsertMedicineListing(userId(req), body), 201);
  } catch (error) { next(error); }
}

export async function listMedicineBatches(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await catalogue.listMedicineBatches(userId(req), Number(req.params.productId)));
  } catch (error) { next(error); }
}

export async function addMedicineBatch(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      batchNumber: z.string().min(1).max(80),
      expiryDate: z.string(),
      quantityReceived: z.number().int().positive().max(1_000_000),
      supplier: z.string().max(200).optional(),
      storageLocation: z.string().max(120).optional(),
    }).strict().parse(req.body);
    successResponse(res, await catalogue.addMedicineBatch(userId(req), Number(req.params.productId), body), 201);
  } catch (error) { next(error); }
}

export async function submitMyMedicine(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await catalogue.submitMedicineForReview(userId(req), Number(req.params.productId)));
  } catch (error) { next(error); }
}

export async function listMyHealthcareServices(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await services.listMyHealthcareServices(userId(req)));
  } catch (error) { next(error); }
}

export async function upsertMyHealthcareService(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      serviceUid: z.string().max(60).optional(),
      serviceType: z.string(),
      title: z.string().min(3).max(200),
      description: z.string().max(4000).optional(),
      deliveryMode: z.enum(['IN_PERSON', 'VIRTUAL', 'BOTH']).optional(),
      countryCode: z.string().length(2),
      state: z.string().max(80).optional(),
      city: z.string().max(80).optional(),
      price: z.number().nonnegative().optional(),
      currency: z.string().length(3).optional(),
      durationMinutes: z.number().int().positive().max(1440).optional(),
      professionalUserId: z.number().int().positive().optional(),
      professionalCredentialId: z.number().int().positive().optional(),
      productId: z.number().int().positive().optional(),
    }).strict().parse(req.body);
    successResponse(res, await services.upsertHealthcareService(userId(req), body), 201);
  } catch (error) { next(error); }
}

export async function listPharmacyPrescriptionQueue(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      status: z.string().optional(),
      includeUnassigned: z.coerce.boolean().optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    }).parse(req.query);
    successResponse(res, await prescriptions.listPharmacyPrescriptionQueue(userId(req), query, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    }));
  } catch (error) { next(error); }
}

export async function reviewPrescription(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      decision: z.enum(['APPROVED', 'PARTIALLY_APPROVED', 'REJECTED', 'INFO_REQUESTED']),
      items: z.array(z.object({
        itemId: z.number().int().positive(),
        approvedQuantity: z.number().int().positive().optional(),
        status: z.enum(['APPROVED', 'REJECTED', 'SUBSTITUTED']).optional(),
        note: z.string().max(600).optional(),
      })).max(40).optional(),
      checklist: z.record(z.string(), z.union([z.boolean(), z.string()])).optional(),
      notes: z.string().max(2000).optional(),
      rejectionCode: z.string().max(60).optional(),
      claim: z.boolean().optional(),
    }).strict().parse(req.body);
    successResponse(res, await prescriptions.reviewPrescription(userId(req), String(req.params.ref), body, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    }));
  } catch (error) { next(error); }
}

export async function listProviderPharmacyOrders(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({ status: z.string().optional() }).parse(req.query);
    successResponse(res, await orders.listProviderPharmacyOrders(userId(req), query.status));
  } catch (error) { next(error); }
}

export async function reviewPharmacyOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      action: z.enum(['APPROVE', 'REJECT', 'HOLD', 'DISPENSE']),
      note: z.string().max(1000).optional(),
      deliveryMethod: z.enum(['DELIVERY', 'PICKUP', 'COLD_CHAIN_COURIER']).optional(),
    }).strict().parse(req.body);
    successResponse(res, await orders.reviewAndDispensePharmacyOrder(userId(req), Number(req.params.orderId), body, {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    }));
  } catch (error) { next(error); }
}

export async function cancelPharmacyOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ reason: z.string().min(3).max(500) }).strict().parse(req.body);
    successResponse(res, await orders.cancelPharmacyOrder(userId(req), Number(req.params.orderId), body));
  } catch (error) { next(error); }
}

// ------------------------------------------------------------------
// Administrator
// ------------------------------------------------------------------

export async function adminListProviders(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({ status: z.string().optional(), limit: z.coerce.number().int().min(1).max(200).optional() }).parse(req.query);
    successResponse(res, await providers.listProvidersForReview(query));
  } catch (error) { next(error); }
}

export async function adminReviewProvider(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      action: z.enum(['APPROVE', 'REJECT', 'SUSPEND', 'REINSTATE', 'REQUEST_INFO']),
      reason: z.string().max(2000).optional(),
      suspendedScope: z.array(z.enum(['LISTINGS', 'DISPENSING', 'SERVICES'])).max(3).optional(),
    }).strict().parse(req.body);
    const actor = await healthcareActorFromRequest(req);
    successResponse(res, await providers.reviewProviderApplication(actor, Number(req.params.providerId), body));
  } catch (error) { next(error); }
}

export async function adminReviewCredential(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      decision: z.enum(['VERIFIED', 'REJECTED', 'UNDER_REVIEW']),
      verificationMethod: z.enum(['DOCUMENT_REVIEW', 'REGULATOR_API', 'REGULATOR_PORTAL', 'IN_PERSON']).optional(),
      verificationReference: z.string().max(200).optional(),
      reason: z.string().max(2000).optional(),
    }).strict().parse(req.body);
    const actor = await healthcareActorFromRequest(req);
    successResponse(res, await providers.reviewProviderCredential(actor, Number(req.params.credentialId), body));
  } catch (error) { next(error); }
}

export async function adminListMedicines(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({ status: z.string().optional(), limit: z.coerce.number().int().min(1).max(200).optional() }).parse(req.query);
    successResponse(res, await catalogue.listMedicinesForReview(query));
  } catch (error) { next(error); }
}

export async function adminReviewMedicine(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      decision: z.enum(['APPROVE', 'REJECT', 'SUSPEND', 'RECALL']),
      reason: z.string().max(2000).optional(),
    }).strict().parse(req.body);
    const actor = await healthcareActorFromRequest(req);
    successResponse(res, await catalogue.reviewMedicineListing(actor, Number(req.params.medicineId), body));
  } catch (error) { next(error); }
}

export async function adminListServices(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({ status: z.string().optional(), limit: z.coerce.number().int().min(1).max(200).optional() }).parse(req.query);
    successResponse(res, await services.listServicesForReview(query));
  } catch (error) { next(error); }
}

export async function adminReviewService(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      decision: z.enum(['APPROVE', 'REJECT', 'SUSPEND']),
      reason: z.string().max(2000).optional(),
    }).strict().parse(req.body);
    const actor = await healthcareActorFromRequest(req);
    successResponse(res, await services.reviewHealthcareService(actor, String(req.params.serviceUid), body));
  } catch (error) { next(error); }
}

export async function adminListRegions(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await region.listRegionPolicies());
  } catch (error) { next(error); }
}

export async function adminUpsertRegion(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      countryCode: z.string().length(2),
      status: z.enum(['NOT_CONFIGURED', 'LEGAL_REVIEW', 'ACTIVE', 'SUSPENDED', 'PROHIBITED']).optional(),
      pharmacy_enabled: z.boolean().optional(),
      otc_enabled: z.boolean().optional(),
      prescription_enabled: z.boolean().optional(),
      controlled_medicines_enabled: z.boolean().optional(),
      telehealth_enabled: z.boolean().optional(),
      provider_types_allowed: z.array(z.string()).max(10).optional(),
      medicine_categories_allowed: z.array(z.string()).max(20).optional(),
      regulator_name: z.string().max(200).nullable().optional(),
      regulator_reference: z.string().max(200).nullable().optional(),
      pharmacy_licensing_rule: z.string().max(4000).nullable().optional(),
      prescription_rule: z.string().max(4000).nullable().optional(),
      medicine_registration_rule: z.string().max(4000).nullable().optional(),
      import_rule: z.string().max(4000).nullable().optional(),
      delivery_rule: z.string().max(4000).nullable().optional(),
      professional_practice_rule: z.string().max(4000).nullable().optional(),
      data_protection_rule: z.string().max(4000).nullable().optional(),
      law_reference: z.string().max(4000).nullable().optional(),
      legal_basis_notes: z.string().max(4000).nullable().optional(),
      prescription_retention_days: z.number().int().min(30).max(36500).optional(),
      access_log_retention_days: z.number().int().min(30).max(36500).optional(),
      require_pharmacist_review: z.boolean().optional(),
      require_identity_verification: z.boolean().optional(),
    }).strict().parse(req.body);
    const actor = await healthcareActorFromRequest(req);
    successResponse(res, await region.upsertRegionPolicy(actor, body));
  } catch (error) { next(error); }
}

export async function adminSuspendRegion(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ reason: z.string().min(5).max(2000) }).strict().parse(req.body);
    const actor = await healthcareActorFromRequest(req);
    successResponse(res, await region.suspendRegion(actor, String(req.params.countryCode), body.reason));
  } catch (error) { next(error); }
}

export async function adminListIncidents(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({ status: z.string().optional(), severity: z.string().optional(), limit: z.coerce.number().int().min(1).max(200).optional() }).parse(req.query);
    successResponse(res, await incidents.listHealthcareIncidentsForAdmin(query));
  } catch (error) { next(error); }
}

export async function adminGetIncident(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = await healthcareActorFromRequest(req);
    successResponse(res, await incidents.openHealthcareIncident(actor, String(req.params.ref)));
  } catch (error) { next(error); }
}

export async function adminActOnIncident(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      action: z.enum(['TRIAGE', 'INVESTIGATE', 'RESOLVE', 'DISMISS', 'RECALL_LISTING', 'SUSPEND_PROVIDER']),
      actionTaken: z.string().max(2000).optional(),
      reason: z.string().max(2000).optional(),
    }).strict().parse(req.body);
    const actor = await healthcareActorFromRequest(req);
    successResponse(res, await incidents.triageHealthcareIncident(actor, String(req.params.ref), body));
  } catch (error) { next(error); }
}

export async function adminIncidentStats(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await incidents.healthcareIncidentStats());
  } catch (error) { next(error); }
}

export async function adminAccessLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      patientUserId: z.coerce.number().int().positive().optional(),
      resourceType: z.string().optional(),
      resourceId: z.coerce.number().int().positive().optional(),
      limit: z.coerce.number().int().min(1).max(500).optional(),
    }).parse(req.query);
    successResponse(res, await audit.listAccessLogs(query));
  } catch (error) { next(error); }
}

export async function adminReviewDecisions(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      resourceType: z.string().optional(),
      resourceId: z.coerce.number().int().positive().optional(),
      providerId: z.coerce.number().int().positive().optional(),
      limit: z.coerce.number().int().min(1).max(200).optional(),
    }).parse(req.query);
    successResponse(res, await audit.listReviewDecisions(query));
  } catch (error) { next(error); }
}

export async function adminVerifyAuditChain(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({ chain: z.enum(['access', 'review']).default('access') }).parse(req.query);
    successResponse(res, await audit.verifyChain(query.chain));
  } catch (error) { next(error); }
}

export async function adminExpiringCredentials(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({ days: z.coerce.number().int().min(1).max(365).optional() }).parse(req.query);
    successResponse(res, await providers.listExpiringCredentials(query.days));
  } catch (error) { next(error); }
}

export async function adminRunHealthcareSweep(_req: Request, res: Response, next: NextFunction) {
  try {
    const licences = await providers.sweepHealthcareLicences();
    const batches = await catalogue.sweepMedicineBatches();
    successResponse(res, { licences, batches });
  } catch (error) { next(error); }
}

export async function adminHealthcareStats(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await catalogue.healthcareAdminStats());
  } catch (error) { next(error); }
}

// ---- WMPC Health: assistant, education, benefits, wellness -------------

export async function healthAssistantCapabilities(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, {
      name: 'WMPC Health Assistant',
      can: ['General health education', 'Explain medical terminology', 'Help navigate WMPC Health', 'Find verified providers'],
      cannot: ['Diagnose', 'Prescribe or advise personal dosage', 'Interpret personal test results', 'Replace professional medical care'],
      disclaimer: HEALTH_ASSISTANT_DISCLAIMER,
    });
  } catch (error) { next(error); }
}

export async function askHealthAssistant(req: Request, res: Response, next: NextFunction) {
  try {
    userId(req);
    const { question } = z.object({ question: z.string().min(2).max(1000) }).parse(req.body);
    successResponse(res, answerHealthQuestion(question));
  } catch (error) { next(error); }
}

export async function listEducation(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, listHealthArticles(), 200, {
      notice: 'General health education only. These articles do not diagnose or treat and do not replace advice from your own clinician.',
    });
  } catch (error) { next(error); }
}

export async function getEducationArticle(req: Request, res: Response, next: NextFunction) {
  try {
    const article = getHealthArticle(String(req.params.slug ?? ''));
    if (!article) throw createError(404, 'ARTICLE_NOT_FOUND', 'Education article not found');
    successResponse(res, { ...article, notice: 'General health education only — not medical advice for your individual situation.' });
  } catch (error) { next(error); }
}

export async function getBenefits(req: Request, res: Response, next: NextFunction) {
  try {
    const country = typeof req.query.country === 'string' ? req.query.country.toUpperCase() : undefined;
    successResponse(res, benefitsOverview(country && /^[A-Z]{2}$/.test(country) ? country : undefined));
  } catch (error) { next(error); }
}

export async function checkBenefits(req: Request, res: Response, next: NextFunction) {
  try {
    userId(req);
    const input = z.object({
      insurer: z.string().max(120).optional(),
      country: z.string().length(2).optional(),
      serviceCategory: z.string().max(60).optional(),
    }).parse(req.body);
    successResponse(res, checkBenefitsCover(input));
  } catch (error) { next(error); }
}

export async function listWellnessProgrammes(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      country: z.string().length(2),
      city: z.string().max(80).optional(),
      q: z.string().max(120).optional(),
      limit: z.coerce.number().int().min(1).max(60).optional(),
    }).parse(req.query);
    const result = await services.listPublicHealthcareServices({ ...query, serviceType: 'WELLNESS_PROGRAMME' });
    successResponse(res, result.items, 200, {
      unavailable: result.unavailable,
      reason: result.reason,
      code: result.code,
      country: result.country,
      notice: 'Wellness programmes are delivered by independently verified providers. Enrolment is a booking with that provider, not a WMPC-run medical programme.',
    });
  } catch (error) { next(error); }
}
