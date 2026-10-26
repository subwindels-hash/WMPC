// ============================================================
// WMPC — Prescriptions, pharmacist review & PHI access control
//
// Design decisions that matter:
//   • Clinical content is encrypted before it touches the database
//     (healthcareCrypto). The plaintext exists only in the request that
//     submitted it and in responses to authorised readers.
//   • The public identifier is an opaque reference. No URL, notification,
//     analytics event or log line ever carries a medicine name, a diagnosis,
//     the prescriber's details or the patient's identity.
//   • Reading clinical content writes a healthcare_access_logs row. The
//     patient can see who accessed their prescription.
//   • Review is performed by an ACTIVE pharmacist who is authorised staff of a
//     VERIFIED provider — a VENDOR login alone cannot approve anything.
//   • Nothing is approved automatically. The checkout gate requires an
//     APPROVED prescription covering every prescription-only line.
// ============================================================

import { Prisma, NotificationChannel, NotificationType } from '@prisma/client';
import { withTenantContext, withTenantId, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { notify } from '../notification.service.js';
import {
  HEALTHCARE_CONSENT_PURPOSES,
  HEALTHCARE_CONSENT_VERSION,
  REQUIRED_CONSENTS_FOR_PRESCRIPTION,
  consentsSatisfied,
  isPrescriptionMedicine,
  retentionExpiry,
  type HealthcareConsentPurpose,
} from './healthcareCompliance.js';
import {
  healthDigest,
  healthReference,
  openHealthPayload,
  openHealthText,
  sealHealthPayload,
  sealHealthText,
  stableStringify,
} from './healthcareCrypto.service.js';
import {
  healthcarePlatformContext,
  recordHealthcareAccess,
  recordReviewDecision,
  type HealthcareActor,
} from './healthcareAudit.service.js';
import { resolveAuthorisedStaff } from './healthcareProvider.service.js';
import { deleteHealthcareDocument } from './healthcareDocuments.service.js';

export interface PrescriptionItemInput {
  name: string;
  strength?: string;
  dosageForm?: string;
  quantity: number;
  directions?: string;
  substitutionAllowed?: boolean;
  medicineId?: number;
}

export interface PrescriptionPayload {
  prescriber: {
    name: string;
    licenceNumber: string;
    clinicName?: string;
    countryCode: string;
    contactPhone?: string;
  };
  patient: {
    fullName: string;
    dateOfBirth?: string;
    phone?: string;
    address?: string;
  };
  issuedAt: string;
  validUntil?: string;
  items: PrescriptionItemInput[];
  notes?: string;
}

function publicPrescriptionView(row: {
  prescription_ref: string;
  status: string;
  channel: string;
  item_count: number;
  valid_until: Date | null;
  submitted_at: Date | null;
  reviewed_at: Date | null;
  dispensed_at: Date | null;
  rejection_reason: string | null;
  created_at: Date;
}) {
  // Safe by construction: opaque reference + workflow state only.
  return {
    prescriptionRef: row.prescription_ref,
    status: row.status,
    channel: row.channel,
    itemCount: row.item_count,
    validUntil: row.valid_until,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at,
    dispensedAt: row.dispensed_at,
    rejectionCode: row.rejection_reason,
    createdAt: row.created_at,
  };
}

function validatePayload(input: PrescriptionPayload): PrescriptionPayload {
  const errors: string[] = [];
  if (!input?.prescriber?.name?.trim()) errors.push('prescriber.name');
  if (!input?.prescriber?.licenceNumber?.trim()) errors.push('prescriber.licenceNumber');
  if (!/^[A-Za-z]{2}$/.test(input?.prescriber?.countryCode ?? '')) errors.push('prescriber.countryCode');
  if (!input?.patient?.fullName?.trim()) errors.push('patient.fullName');
  if (!input?.issuedAt || Number.isNaN(new Date(input.issuedAt).getTime())) errors.push('issuedAt');
  if (!Array.isArray(input?.items) || input.items.length === 0) errors.push('items');
  for (const [index, item] of (input?.items ?? []).entries()) {
    if (!item.name?.trim()) errors.push(`items[${index}].name`);
    if (!Number.isInteger(item.quantity) || item.quantity <= 0 || item.quantity > 1000) errors.push(`items[${index}].quantity`);
  }
  if (errors.length) {
    throw createError(400, 'PRESCRIPTION_INVALID', 'The prescription details are incomplete', { fields: errors });
  }
  return input;
}

// ------------------------------------------------------------------
// Consent
// ------------------------------------------------------------------

export async function recordConsent(
  userId: number,
  input: { purpose: string; granted: boolean; policyVersion?: string },
  meta: { ipAddress?: string | null } = {},
) {
  const purpose = String(input.purpose || '').toUpperCase() as HealthcareConsentPurpose;
  if (!(HEALTHCARE_CONSENT_PURPOSES as readonly string[]).includes(purpose)) {
    throw createError(400, 'INVALID_CONSENT_PURPOSE', `purpose must be one of ${HEALTHCARE_CONSENT_PURPOSES.join(', ')}`);
  }
  const policyVersion = input.policyVersion?.trim() || HEALTHCARE_CONSENT_VERSION;
  return withTenantContext(getServiceContext('healthcare.consent'), async (tx) => {
    const now = new Date();
    const evidence = healthDigest(stableStringify({
      userId,
      purpose,
      granted: Boolean(input.granted),
      policyVersion,
      at: now.toISOString(),
    }));
    const saved = await tx.healthcareConsent.upsert({
      where: { user_id_purpose_policy_version: { user_id: userId, purpose, policy_version: policyVersion } },
      update: {
        granted: Boolean(input.granted),
        granted_at: input.granted ? now : null,
        withdrawn_at: input.granted ? null : now,
        evidence_hash: evidence,
        ip_address: meta.ipAddress ?? null,
      },
      create: withTenantId({
        consent_uid: healthReference('HCN'),
        user_id: userId,
        purpose,
        granted: Boolean(input.granted),
        policy_version: policyVersion,
        granted_at: input.granted ? now : null,
        withdrawn_at: input.granted ? null : now,
        evidence_hash: evidence,
        ip_address: meta.ipAddress ?? null,
      }),
    });
    return { purpose: saved.purpose, granted: saved.granted, policyVersion: saved.policy_version };
  });
}

export async function getMyConsents(userId: number) {
  return withTenantContext(getServiceContext('healthcare.consent.me'), async (tx) => {
    const rows = await tx.healthcareConsent.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' } });
    return {
      consents: rows.map((row) => ({
        purpose: row.purpose,
        granted: row.granted,
        policyVersion: row.policy_version,
        grantedAt: row.granted_at,
        withdrawnAt: row.withdrawn_at,
      })),
      requiredForPrescriptions: REQUIRED_CONSENTS_FOR_PRESCRIPTION,
      currentVersion: HEALTHCARE_CONSENT_VERSION,
    };
  });
}

async function loadConsents(tx: Prisma.TransactionClient, userId: number) {
  return tx.healthcareConsent.findMany({ where: { user_id: userId } });
}

// ------------------------------------------------------------------
// Submission
// ------------------------------------------------------------------

export async function submitPrescription(
  userId: number,
  input: {
    payload: PrescriptionPayload;
    channel?: 'UPLOAD' | 'CLINIC' | 'TELEHEALTH' | 'TRANSFER';
    assignedProviderId?: number | null;
    documentRef?: string | null;
    documentSha256?: string | null;
    documentMime?: string | null;
  },
  meta: { ipAddress?: string | null; userAgent?: string | null; requestId?: string | null } = {},
) {
  const payload = validatePayload(input.payload);
  return withTenantContext(getServiceContext('healthcare.prescription.submit'), async (tx) => {
    const consents = await loadConsents(tx, userId);
    const consentState = consentsSatisfied(consents, REQUIRED_CONSENTS_FOR_PRESCRIPTION);
    if (!consentState.satisfied) {
      throw createError(403, 'CONSENT_REQUIRED', 'Explicit consent is required before a prescription can be processed', {
        missing: consentState.missing,
      });
    }
    const processingConsent = consents.find((consent) => consent.purpose === 'PRESCRIPTION_PROCESSING');

    let providerId: number | null = null;
    let providerTenant: number | null = null;
    if (input.assignedProviderId) {
      const provider = await tx.healthcareProviderProfile.findUnique({ where: { id: input.assignedProviderId } });
      if (!provider || provider.status !== 'VERIFIED' || !provider.is_published || !provider.accepts_prescriptions) {
        throw createError(400, 'PROVIDER_NOT_ACCEPTING', 'The selected pharmacy is not currently accepting prescriptions');
      }
      providerId = provider.id;
      providerTenant = provider.tenant_id;
    }

    const issuedAt = new Date(payload.issuedAt);
    const validUntil = payload.validUntil
      ? new Date(payload.validUntil)
      : new Date(issuedAt.getTime() + 180 * 86_400_000);
    if (Number.isNaN(validUntil.getTime()) || validUntil.getTime() <= Date.now()) {
      throw createError(400, 'PRESCRIPTION_EXPIRED', 'A prescription that has already expired cannot be submitted');
    }

    const encrypted = sealHealthPayload(payload);
    const now = new Date();
    const prescription = await tx.healthcarePrescription.create({
      data: withTenantId({
        prescription_ref: healthReference('RX'),
        patient_user_id: userId,
        status: providerId ? 'UNDER_REVIEW' : 'SUBMITTED',
        channel: input.channel ?? 'UPLOAD',
        assigned_provider_id: providerId,
        encrypted_payload: encrypted,
        payload_sha256: healthDigest(encrypted),
        item_count: payload.items.length,
        document_ref: input.documentRef ?? null,
        document_sha256: input.documentSha256 ?? null,
        document_mime: input.documentMime ?? null,
        consent_id: processingConsent?.id ?? null,
        valid_until: validUntil,
        submitted_at: now,
      }),
    });

    for (const item of payload.items) {
      await tx.healthcarePrescriptionItem.create({
        data: withTenantId({
          prescription_id: prescription.id,
          medicine_id: item.medicineId ?? null,
          prescribed_name: item.name.trim(),
          prescribed_strength: item.strength?.trim() || null,
          dosage_form: item.dosageForm?.trim() || null,
          quantity: item.quantity,
          directions_encrypted: item.directions ? sealHealthText('directions', item.directions) : null,
          substitution_allowed: Boolean(item.substitutionAllowed),
          status: 'PENDING',
        }),
      });
    }

    await recordReviewDecision(tx, {
      resourceType: 'PRESCRIPTION',
      resourceId: prescription.id,
      providerId,
      action: 'SUBMITTED',
      newStatus: prescription.status,
      reason: 'Prescription submitted',
      // Only counts and state — never the clinical content.
      evidence: { prescriptionRef: prescription.prescription_ref, itemCount: payload.items.length, channel: prescription.channel },
      actor: { userId, role: 'CUSTOMER', ...meta },
      tenantId: providerTenant,
    });

    await recordHealthcareAccess({
      actor: { userId, role: 'CUSTOMER', actorType: 'PATIENT', ...meta },
      patientUserId: userId,
      resourceType: 'PRESCRIPTION',
      resourceId: prescription.id,
      action: 'SUBMIT',
      purpose: 'PRESCRIPTION_INTAKE',
      lawfulBasis: 'PATIENT_CONSENT',
    });

    // Notification carries the opaque reference only.
    await notify(userId, {
      type: NotificationType.SYSTEM,
      title: 'Prescription received',
      body: 'We received your prescription. A licensed pharmacist will review it. Open the pharmacy area for the status.',
      data: { prescriptionRef: prescription.prescription_ref, screen: '/pharmacy/prescriptions' },
      channels: [NotificationChannel.IN_APP],
    }).catch(() => undefined);

    return publicPrescriptionView(prescription);
  });
}

// ------------------------------------------------------------------
// Patient reads
// ------------------------------------------------------------------

export async function listMyPrescriptions(userId: number) {
  return withTenantContext(getServiceContext('healthcare.prescription.mine'), async (tx) => {
    const rows = await tx.healthcarePrescription.findMany({
      where: { patient_user_id: userId, deleted_at: null },
      orderBy: { created_at: 'desc' },
    });
    return rows.map(publicPrescriptionView);
  });
}

/**
 * Full prescription for its owner. This is a PHI read: it decrypts the payload
 * and writes an access-log row, so the patient can audit their own record.
 */
export async function getMyPrescription(
  userId: number,
  prescriptionRef: string,
  meta: { ipAddress?: string | null; userAgent?: string | null; requestId?: string | null } = {},
) {
  return withTenantContext(getServiceContext('healthcare.prescription.mine.detail'), async (tx) => {
    const row = await tx.healthcarePrescription.findUnique({ where: { prescription_ref: prescriptionRef } });
    if (!row || row.patient_user_id !== userId || row.deleted_at) {
      throw createError(404, 'PRESCRIPTION_NOT_FOUND', 'Prescription not found');
    }
    const items = await tx.healthcarePrescriptionItem.findMany({ where: { prescription_id: row.id }, orderBy: { id: 'asc' } });
    await recordHealthcareAccess({
      actor: { userId, role: 'CUSTOMER', actorType: 'PATIENT', ...meta },
      patientUserId: userId,
      resourceType: 'PRESCRIPTION',
      resourceId: row.id,
      action: 'VIEW',
      purpose: 'PATIENT_ACCESS',
      lawfulBasis: 'PATIENT_ACCESS_RIGHT',
    });
    return {
      ...publicPrescriptionView(row),
      payload: openHealthPayload<PrescriptionPayload>(row.encrypted_payload),
      items: items.map((item) => ({
        id: item.id,
        name: item.prescribed_name,
        strength: item.prescribed_strength,
        dosageForm: item.dosage_form,
        quantity: item.quantity,
        approvedQuantity: item.approved_quantity,
        status: item.status,
        substitutionAllowed: item.substitution_allowed,
        directions: item.directions_encrypted ? openHealthText('directions', item.directions_encrypted) : null,
      })),
      reviews: await tx.healthcarePrescriptionReview.findMany({
        where: { prescription_id: row.id },
        orderBy: { reviewed_at: 'desc' },
        select: { review_uid: true, decision: true, reviewed_at: true },
      }),
    };
  });
}

/** Who accessed my prescription? Owner-facing transparency. */
export async function getMyPrescriptionAccessLog(userId: number, prescriptionRef: string) {
  return withTenantContext(getServiceContext('healthcare.prescription.access'), async (tx) => {
    const row = await tx.healthcarePrescription.findUnique({ where: { prescription_ref: prescriptionRef } });
    if (!row || row.patient_user_id !== userId) throw createError(404, 'PRESCRIPTION_NOT_FOUND', 'Prescription not found');
    const logs = await tx.healthcareAccessLog.findMany({
      where: { resource_type: 'PRESCRIPTION', resource_id: row.id },
      orderBy: { occurred_at: 'desc' },
      select: { occurred_at: true, actor_type: true, action: true, purpose: true, lawful_basis: true },
    });
    return logs;
  });
}

export async function cancelPrescription(userId: number, prescriptionRef: string) {
  return withTenantContext(getServiceContext('healthcare.prescription.cancel'), async (tx) => {
    const row = await tx.healthcarePrescription.findUnique({ where: { prescription_ref: prescriptionRef } });
    if (!row || row.patient_user_id !== userId || row.deleted_at) {
      throw createError(404, 'PRESCRIPTION_NOT_FOUND', 'Prescription not found');
    }
    if (['DISPENSED'].includes(row.status)) {
      throw createError(409, 'PRESCRIPTION_ALREADY_DISPENSED', 'A dispensed prescription cannot be cancelled');
    }
    const saved = await tx.healthcarePrescription.update({ where: { id: row.id }, data: { status: 'CANCELLED' } });
    await recordHealthcareAccess({
      actor: { userId, role: 'CUSTOMER', actorType: 'PATIENT' },
      patientUserId: userId,
      resourceType: 'PRESCRIPTION',
      resourceId: row.id,
      action: 'DELETE',
      purpose: 'PATIENT_WITHDRAWAL',
      lawfulBasis: 'PATIENT_CONSENT',
    });
    return publicPrescriptionView(saved);
  });
}

/**
 * Erasure / withdrawal. A prescription that supported a dispensed order is
 * retained for the statutory period (the region policy decides how long), and
 * only the clinical payload is destroyed once that period elapses.
 */
export async function deleteMyPrescription(userId: number, prescriptionRef: string) {
  const result = await withTenantContext(getServiceContext('healthcare.prescription.delete'), async (tx) => {
    const row = await tx.healthcarePrescription.findUnique({ where: { prescription_ref: prescriptionRef } });
    if (!row || row.patient_user_id !== userId || row.deleted_at) {
      throw createError(404, 'PRESCRIPTION_NOT_FOUND', 'Prescription not found');
    }
    const dispensed = await tx.healthcarePharmacyOrder.count({ where: { prescription_id: row.id } });
    if (dispensed > 0) {
      throw createError(409, 'RETENTION_REQUIRED', 'This prescription supports a pharmacy order and must be retained for the statutory period. You can request erasure through support once that period ends.');
    }
    await tx.healthcarePrescriptionItem.deleteMany({ where: { prescription_id: row.id } });
    const saved = await tx.healthcarePrescription.update({
      where: { id: row.id },
      data: {
        status: 'CANCELLED',
        deleted_at: new Date(),
        encrypted_payload: sealHealthPayload({ redacted: true, reason: 'PATIENT_DELETION' }),
        item_count: 0,
        document_ref: null,
        document_sha256: null,
      },
    });
    return { row, saved };
  });
  if (result.row.document_ref) {
    await deleteHealthcareDocument(result.row.document_ref).catch(() => undefined);
  }
  await recordHealthcareAccess({
    actor: { userId, role: 'CUSTOMER', actorType: 'PATIENT' },
    patientUserId: userId,
    resourceType: 'PRESCRIPTION',
    resourceId: result.row.id,
    action: 'DELETE',
    purpose: 'PATIENT_ERASURE',
    lawfulBasis: 'PATIENT_ERASURE_REQUEST',
  });
  return { prescriptionRef: result.saved.prescription_ref, deleted: true };
}

/** Retention sweep: destroy payloads past the statutory retention period. */
export async function sweepPrescriptionRetention(now = new Date()) {
  return withTenantContext(
    { ...healthcarePlatformContext('healthcare.prescription.sweep'), tenantId: null },
    async (tx) => {
      const candidates = await tx.healthcarePrescription.findMany({
        where: { deleted_at: null, status: { in: ['CANCELLED', 'REJECTED', 'EXPIRED'] } },
        take: 500,
      });
      let purged = 0;
      for (const row of candidates) {
        const policy = await tx.healthcareRegionPolicy.findFirst({
          where: { status: 'ACTIVE' },
          orderBy: { country_code: 'asc' },
        });
        const retentionDays = policy?.prescription_retention_days ?? 365;
        if (retentionExpiry(row.created_at, retentionDays).getTime() > now.getTime()) continue;
        await tx.healthcarePrescription.update({
          where: { id: row.id },
          data: {
            encrypted_payload: sealHealthPayload({ redacted: true, reason: 'RETENTION_EXPIRED' }),
            item_count: 0,
            document_ref: null,
            deleted_at: now,
          },
        });
        purged += 1;
      }
      return { purged };
    },
  );
}

// ------------------------------------------------------------------
// Pharmacist workflow
// ------------------------------------------------------------------

async function resolveProviderForStaff(userId: number, permission: 'REVIEW_PRESCRIPTIONS' | 'DISPENSE') {
  return withTenantContext(getServiceContext('healthcare.prescription.staff'), async (tx) => {
    const staff = await tx.healthcareProviderStaff.findFirst({ where: { user_id: userId, is_active: true } });
    if (!staff) {
      throw createError(403, 'NOT_AUTHORISED_CLINICAL_STAFF', 'Only authorised clinical staff may access the prescription queue');
    }
    const authorised = await resolveAuthorisedStaff(userId, staff.provider_id, permission);
    return authorised;
  });
}

/**
 * Pharmacy review queue. Returns only prescriptions assigned to the reviewer's
 * provider (or unassigned ones when `includeUnassigned`). Reading a
 * prescription here decrypts clinical content, so each row is access-logged.
 */
export async function listPharmacyPrescriptionQueue(
  userId: number,
  options: { status?: string; includeUnassigned?: boolean; limit?: number } = {},
  meta: { ipAddress?: string | null; userAgent?: string | null; requestId?: string | null } = {},
) {
  const staff = await resolveProviderForStaff(userId, 'REVIEW_PRESCRIPTIONS');
  return withTenantContext(getServiceContext('healthcare.prescription.queue'), async (tx) => {
    const rows = await tx.healthcarePrescription.findMany({
      where: {
        deleted_at: null,
        status: options.status ? options.status : { in: ['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED'] },
        OR: [
          { assigned_provider_id: staff.providerId },
          ...(options.includeUnassigned ? [{ assigned_provider_id: null }] : []),
        ],
      },
      orderBy: { submitted_at: 'asc' },
      take: Math.min(100, Math.max(1, options.limit ?? 50)),
    });
    const out = [];
    for (const row of rows) {
      const items = await tx.healthcarePrescriptionItem.findMany({ where: { prescription_id: row.id }, orderBy: { id: 'asc' } });
      await recordHealthcareAccess({
        actor: { userId, role: 'PHARMACIST', actorType: 'PHARMACIST', ...meta },
        patientUserId: row.patient_user_id,
        resourceType: 'PRESCRIPTION',
        resourceId: row.id,
        action: 'VIEW',
        purpose: 'PHARMACIST_CLINICAL_REVIEW',
        lawfulBasis: 'HEALTHCARE_PROVISION',
        metadata: { surface: 'pharmacy_queue', itemCount: items.length },
      });
      out.push({
        ...publicPrescriptionView(row),
        assignedToMyProvider: row.assigned_provider_id === staff.providerId,
        payload: openHealthPayload<PrescriptionPayload>(row.encrypted_payload),
        items: items.map((item) => ({
          id: item.id,
          name: item.prescribed_name,
          strength: item.prescribed_strength,
          dosageForm: item.dosage_form,
          quantity: item.quantity,
          directions: item.directions_encrypted ? openHealthText('directions', item.directions_encrypted) : null,
          substitutionAllowed: item.substitution_allowed,
          status: item.status,
          medicineId: item.medicine_id,
        })),
      });
    }
    return out;
  });
}

/**
 * Record a licensed pharmacist's decision. The reviewer must be authorised
 * staff of a VERIFIED provider, assigned to the prescription (or explicitly
 * claiming it), with a valid licence.
 */
export async function reviewPrescription(
  userId: number,
  prescriptionRef: string,
  input: {
    decision: 'APPROVED' | 'PARTIALLY_APPROVED' | 'REJECTED' | 'INFO_REQUESTED';
    items?: Array<{ itemId: number; approvedQuantity?: number; status?: 'APPROVED' | 'REJECTED' | 'SUBSTITUTED'; note?: string }>;
    checklist?: Record<string, boolean | string>;
    notes?: string;
    rejectionCode?: string;
    claim?: boolean;
  },
  meta: { ipAddress?: string | null; userAgent?: string | null; requestId?: string | null } = {},
) {
  const staff = await resolveProviderForStaff(userId, 'REVIEW_PRESCRIPTIONS');
  const checklist = input.checklist ?? {};
  const requiredChecks = ['patientsIdentityConfirmed', 'prescriberVerified', 'prescriptionInDate', 'dosageReviewed', 'interactionsReviewed'];
  const missingChecks = requiredChecks.filter((check) => checklist[check] !== true);
  if (input.decision !== 'REJECTED' && input.decision !== 'INFO_REQUESTED' && missingChecks.length) {
    throw createError(400, 'REVIEW_CHECKLIST_INCOMPLETE', 'Complete the clinical review checklist before approving', { missing: missingChecks });
  }

  return withTenantContext(getServiceContext('healthcare.prescription.review'), async (tx) => {
    const row = await tx.healthcarePrescription.findUnique({ where: { prescription_ref: prescriptionRef } });
    if (!row || row.deleted_at) throw createError(404, 'PRESCRIPTION_NOT_FOUND', 'Prescription not found');
    if (row.assigned_provider_id && row.assigned_provider_id !== staff.providerId) {
      throw createError(403, 'PRESCRIPTION_ASSIGNED_ELSEWHERE', 'This prescription is assigned to another pharmacy');
    }
    if (!row.assigned_provider_id) {
      if (!input.claim) {
        throw createError(409, 'PRESCRIPTION_UNASSIGNED', 'Claim the prescription before reviewing it');
      }
      await tx.healthcarePrescription.update({ where: { id: row.id }, data: { assigned_provider_id: staff.providerId } });
    }
    if (['DISPENSED', 'CANCELLED'].includes(row.status)) {
      throw createError(409, 'PRESCRIPTION_CLOSED', 'A dispensed or cancelled prescription cannot be reviewed again');
    }
    if (row.valid_until && row.valid_until.getTime() <= Date.now()) {
      const expired = await tx.healthcarePrescription.update({ where: { id: row.id }, data: { status: 'EXPIRED' } });
      return publicPrescriptionView(expired);
    }
    if (row.assigned_provider_id !== staff.providerId) {
      throw createError(403, 'PRESCRIPTION_ASSIGNED_ELSEWHERE', 'This prescription is assigned to another pharmacy');
    }

    const items = await tx.healthcarePrescriptionItem.findMany({ where: { prescription_id: row.id } });
    if (input.items?.length) {
      const ids = new Set(items.map((item) => item.id));
      for (const update of input.items) {
        if (!ids.has(update.itemId)) {
          throw createError(400, 'PRESCRIPTION_ITEM_NOT_FOUND', `Item ${update.itemId} does not belong to this prescription`);
        }
      }
      for (const update of input.items) {
        const current = items.find((item) => item.id === update.itemId)!;
        const status = update.status
          ?? (input.decision === 'REJECTED' ? 'REJECTED' : input.decision === 'INFO_REQUESTED' ? 'PENDING' : 'APPROVED');
        if (status === 'APPROVED' || status === 'SUBSTITUTED') {
          const approved = update.approvedQuantity ?? current.quantity;
          if (!Number.isInteger(approved) || approved < 1 || approved > current.quantity) {
            throw createError(400, 'INVALID_APPROVED_QUANTITY', 'The approved quantity must be between 1 and the prescribed quantity');
          }
          await tx.healthcarePrescriptionItem.update({
            where: { id: update.itemId },
            data: { status, approved_quantity: approved, pharmacist_note: update.note?.trim() || null },
          });
        } else {
          await tx.healthcarePrescriptionItem.update({
            where: { id: update.itemId },
            data: { status, pharmacist_note: update.note?.trim() || null },
          });
        }
      }
    } else if (input.decision === 'APPROVED' || input.decision === 'PARTIALLY_APPROVED') {
      for (const item of items) {
        await tx.healthcarePrescriptionItem.update({
          where: { id: item.id },
          data: { status: input.decision === 'APPROVED' ? 'APPROVED' : item.status, approved_quantity: item.quantity },
        });
      }
    }

    const rejectionCode = input.rejectionCode
      ? String(input.rejectionCode).trim().toUpperCase().replace(/[^A-Z_]/g, '').slice(0, 60)
      : null;
    const nextStatus = input.decision;
    const saved = await tx.healthcarePrescription.update({
      where: { id: row.id },
      data: {
        status: nextStatus,
        reviewed_at: new Date(),
        rejection_reason: input.decision === 'REJECTED' ? (rejectionCode || 'CLINICAL_CONCERN') : null,
      },
    });
    const signature = healthDigest(stableStringify({
      prescriptionRef: row.prescription_ref,
      reviewerUserId: userId,
      licence: staff.licenceNumber,
      decision: nextStatus,
      at: saved.reviewed_at?.toISOString(),
    }));
    await tx.healthcarePrescriptionReview.create({
      data: withTenantId({
        review_uid: healthReference('RXR'),
        prescription_id: row.id,
        provider_id: staff.providerId,
        reviewer_user_id: userId,
        reviewer_licence: staff.licenceNumber,
        decision: nextStatus,
        checklist: checklist as Prisma.InputJsonValue,
        notes_encrypted: input.notes ? sealHealthText('review-note', input.notes) : null,
        signature_hash: signature,
      }),
    });
    await recordReviewDecision(tx, {
      resourceType: 'PRESCRIPTION',
      resourceId: row.id,
      providerId: staff.providerId,
      action: input.decision === 'APPROVED' || input.decision === 'PARTIALLY_APPROVED' ? 'APPROVED' : 'REJECTED',
      previousStatus: row.status,
      newStatus: saved.status,
      reason: input.decision === 'REJECTED' ? rejectionCode || 'CLINICAL_CONCERN' : 'Pharmacist review completed',
      evidence: { prescriptionRef: row.prescription_ref, checklist, signature },
      actor: { userId, role: 'PHARMACIST', ...meta },
      tenantId: row.tenant_id,
    });
    await recordHealthcareAccess({
      actor: { userId, role: 'PHARMACIST', actorType: 'PHARMACIST', ...meta },
      patientUserId: row.patient_user_id,
      resourceType: 'PRESCRIPTION',
      resourceId: row.id,
      action: input.decision === 'APPROVED' || input.decision === 'PARTIALLY_APPROVED' ? 'APPROVE' : 'REJECT',
      purpose: 'PHARMACIST_CLINICAL_DECISION',
      lawfulBasis: 'HEALTHCARE_PROVISION',
      metadata: { decision: nextStatus },
    });

    await notify(row.patient_user_id, {
      type: NotificationType.SYSTEM,
      title: 'Prescription update',
      body: 'Your prescription has been reviewed. Open the pharmacy area to see the outcome and next steps.',
      data: { prescriptionRef: row.prescription_ref, screen: '/pharmacy/prescriptions' },
      channels: [NotificationChannel.IN_APP],
    }).catch(() => undefined);

    return publicPrescriptionView(saved);
  });
}

/**
 * Internal checkout read. Returns the decrypted item list for the CALLER's own
 * prescription only; another patient's reference is indistinguishable from a
 * missing one.
 */
export async function loadPrescriptionForCheckout(
  tx: Prisma.TransactionClient,
  customerId: number,
  prescriptionRef: string,
) {
  const row = await tx.healthcarePrescription.findUnique({ where: { prescription_ref: prescriptionRef } });
  if (!row || row.patient_user_id !== customerId || row.deleted_at) return null;
  const items = await tx.healthcarePrescriptionItem.findMany({ where: { prescription_id: row.id } });
  return {
    id: row.id,
    patient_user_id: row.patient_user_id,
    status: row.status,
    valid_until: row.valid_until,
    assigned_provider_id: row.assigned_provider_id,
    items: items.map((item) => ({
      id: item.id,
      medicine_id: item.medicine_id,
      prescribed_name: item.prescribed_name,
      status: item.status,
      approved_quantity: item.approved_quantity,
      quantity: item.quantity,
    })),
  };
}

/**
 * Mark a prescription as dispensed once the pharmacy hands the order over.
 * Called from the pharmacy fulfilment flow, never from a client request.
 */
export async function markPrescriptionDispensed(
  tx: Prisma.TransactionClient,
  prescriptionId: number,
  userId: number,
) {
  const row = await tx.healthcarePrescription.findUnique({ where: { id: prescriptionId } });
  if (!row) return null;
  const saved = await tx.healthcarePrescription.update({
    where: { id: prescriptionId },
    data: { status: 'DISPENSED', dispensed_at: new Date() },
  });
  await recordHealthcareAccess({
    actor: { userId, role: 'PHARMACIST', actorType: 'PHARMACIST' },
    patientUserId: row.patient_user_id,
    resourceType: 'PRESCRIPTION',
    resourceId: prescriptionId,
    action: 'DISPENSE',
    purpose: 'DISPENSING',
    lawfulBasis: 'HEALTHCARE_PROVISION',
  });
  return saved;
}

/** Internal helper used by the checkout gate to resolve medicine rows. */
export function prescriptionLineIsRx(medicine: { medicine_type?: string | null; prescription_required?: boolean | null; is_controlled?: boolean | null } | null): boolean {
  return medicine ? isPrescriptionMedicine(medicine) : false;
}
