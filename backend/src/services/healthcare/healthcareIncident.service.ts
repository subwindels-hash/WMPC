// ============================================================
// WMPC — Healthcare incidents (counterfeit, unsafe product, adverse event)
//
// A customer, provider or administrator can report a suspected counterfeit, an
// unsafe product, an adverse event or a licence concern. Reports are triaged in
// the same admin console that reviews providers and listings.
//
// Clinical detail is encrypted; the queue shows a non-clinical summary plus the
// incident type and severity. A confirmed counterfeit/unsafe report can recall
// the listing and suspend the provider through the existing services.
// ============================================================

import { withTenantContext, withTenantId, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { notify } from '../notification.service.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { sealHealthText, openHealthText, healthReference } from './healthcareCrypto.service.js';
import {
  healthcarePlatformContext,
  recordReviewDecision,
  type HealthcareActor,
} from './healthcareAudit.service.js';
import { reviewMedicineListing } from './healthcareCatalogue.service.js';
import { reviewProviderApplication } from './healthcareProvider.service.js';

export const INCIDENT_TYPES = [
  'COUNTERFEIT_SUSPECTED',
  'UNSAFE_PRODUCT',
  'ADVERSE_EVENT',
  'LICENCE_CONCERN',
  'PRESCRIPTION_MISUSE',
  'DELIVERY_INTEGRITY',
  'OTHER',
] as const;

export const INCIDENT_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;

const SEVERITY_FOR_TYPE: Record<string, string> = {
  COUNTERFEIT_SUSPECTED: 'HIGH',
  UNSAFE_PRODUCT: 'HIGH',
  ADVERSE_EVENT: 'CRITICAL',
  LICENCE_CONCERN: 'MEDIUM',
  PRESCRIPTION_MISUSE: 'HIGH',
  DELIVERY_INTEGRITY: 'MEDIUM',
  OTHER: 'LOW',
};

export async function reportHealthcareIncident(
  userId: number | null,
  input: {
    type: string;
    description: string;
    severity?: string;
    providerId?: number;
    productId?: number;
    orderId?: number;
    prescriptionId?: number;
  },
  meta: { ipAddress?: string | null; userAgent?: string | null; requestId?: string | null } = {},
) {
  const type = String(input.type || '').toUpperCase();
  if (!(INCIDENT_TYPES as readonly string[]).includes(type)) {
    throw createError(400, 'INVALID_INCIDENT_TYPE', `type must be one of ${INCIDENT_TYPES.join(', ')}`);
  }
  if (!input.description?.trim() || input.description.trim().length < 10) {
    throw createError(400, 'DESCRIPTION_REQUIRED', 'Describe what happened (at least 10 characters)');
  }
  const severity = (input.severity ?? SEVERITY_FOR_TYPE[type] ?? 'MEDIUM').toUpperCase();
  if (!(INCIDENT_SEVERITIES as readonly string[]).includes(severity)) {
    throw createError(400, 'INVALID_SEVERITY', `severity must be one of ${INCIDENT_SEVERITIES.join(', ')}`);
  }
  return withTenantContext(getServiceContext('healthcare.incident.report'), async (tx) => {
    // The queue summary is deliberately non-clinical: type + references only.
    const summary = `${type.replace(/_/g, ' ').toLowerCase()} reported${input.orderId ? ` against order ${input.orderId}` : ''}`;
    const incident = await tx.healthcareIncident.create({
      data: withTenantId({
        incident_uid: healthReference('HIN'),
        reporter_user_id: userId,
        reporter_role: userId ? 'CUSTOMER' : 'ANONYMOUS',
        provider_id: input.providerId ?? null,
        product_id: input.productId ?? null,
        order_id: input.orderId ?? null,
        prescription_id: input.prescriptionId ?? null,
        type,
        severity,
        summary,
        description_encrypted: sealHealthText('incident', input.description.trim()),
        status: 'OPEN',
      }),
    });
    await recordReviewDecision(tx, {
      resourceType: 'INCIDENT',
      resourceId: incident.id,
      providerId: input.providerId ?? null,
      action: 'SUBMITTED',
      newStatus: incident.status,
      reason: `Incident reported: ${type}`,
      evidence: { type, severity },
      actor: { userId, role: userId ? 'CUSTOMER' : 'ANONYMOUS', ...meta },
      tenantId: incident.tenant_id,
    });
    return {
      incidentRef: incident.incident_uid,
      status: incident.status,
      severity: incident.severity,
      message: 'Thank you. A WMPC healthcare reviewer will triage this report. Do not include more personal or clinical detail than necessary.',
    };
  });
}

export async function listMyHealthcareIncidents(userId: number) {
  return withTenantContext(getServiceContext('healthcare.incident.mine'), async (tx) =>
    tx.healthcareIncident.findMany({
      where: { reporter_user_id: userId },
      select: {
        incident_uid: true, type: true, severity: true, status: true, summary: true,
        created_at: true, updated_at: true, resolved_at: true, action_taken: true,
      },
      orderBy: { created_at: 'desc' },
    }),
  );
}

export async function listHealthcareIncidentsForAdmin(filter: {
  status?: string;
  severity?: string;
  limit?: number;
}) {
  return withTenantContext(healthcarePlatformContext('healthcare.incident.admin'), async (tx) =>
    tx.healthcareIncident.findMany({
      where: {
        ...(filter.status ? { status: filter.status } : {}),
        ...(filter.severity ? { severity: filter.severity } : {}),
      },
      orderBy: [{ severity: 'desc' }, { created_at: 'asc' }],
      take: Math.min(200, Math.max(1, filter.limit ?? 100)),
    }),
  );
}

export async function openHealthcareIncident(actor: HealthcareActor, incidentRef: string) {
  return withTenantContext(getServiceContext('healthcare.incident.admin.detail'), async (tx) => {
    const incident = await tx.healthcareIncident.findUnique({ where: { incident_uid: incidentRef } });
    if (!incident) throw createError(404, 'INCIDENT_NOT_FOUND', 'Incident not found');
    return {
      ...incident,
      description: incident.description_encrypted ? openHealthText('incident', incident.description_encrypted) : null,
    };
  });
}

export async function triageHealthcareIncident(
  actor: HealthcareActor,
  incidentRef: string,
  input: {
    action: 'TRIAGE' | 'INVESTIGATE' | 'RESOLVE' | 'DISMISS' | 'RECALL_LISTING' | 'SUSPEND_PROVIDER';
    actionTaken?: string;
    reason?: string;
  },
) {
  return withTenantContext(getServiceContext('healthcare.incident.admin.action'), async (tx) => {
    const incident = await tx.healthcareIncident.findUnique({ where: { incident_uid: incidentRef } });
    if (!incident) throw createError(404, 'INCIDENT_NOT_FOUND', 'Incident not found');
    if (input.action === 'RECALL_LISTING') {
      if (!incident.product_id) throw createError(409, 'NO_PRODUCT_LINKED', 'This incident has no linked product');
      const medicine = await tx.healthcareMedicine.findUnique({ where: { product_id: incident.product_id } });
      if (!medicine) throw createError(409, 'NO_MEDICINE_LINKED', 'This product is not a healthcare medicine listing');
      await reviewMedicineListing(actor, medicine.id, {
        decision: 'RECALL',
        reason: input.reason ?? `Recalled following incident ${incident.incident_uid}`,
      });
    }
    if (input.action === 'SUSPEND_PROVIDER') {
      if (!incident.provider_id) throw createError(409, 'NO_PROVIDER_LINKED', 'This incident has no linked provider');
      await reviewProviderApplication(actor, incident.provider_id, {
        action: 'SUSPEND',
        reason: input.reason ?? `Suspended following incident ${incident.incident_uid}`,
      });
    }
    const map: Record<string, string> = {
      TRIAGE: 'TRIAGE',
      INVESTIGATE: 'INVESTIGATING',
      RESOLVE: 'RESOLVED',
      DISMISS: 'DISMISSED',
      RECALL_LISTING: 'ACTION_TAKEN',
      SUSPEND_PROVIDER: 'ACTION_TAKEN',
    };
    const nextStatus = map[input.action]!;
    const saved = await tx.healthcareIncident.update({
      where: { id: incident.id },
      data: {
        status: nextStatus,
        assigned_to: incident.assigned_to ?? actor.userId,
        action_taken: input.actionTaken?.trim() || incident.action_taken,
        ...(nextStatus === 'RESOLVED' || nextStatus === 'DISMISSED'
          ? { resolved_by: actor.userId, resolved_at: new Date() }
          : {}),
        ...(nextStatus === 'TRIAGE' ? { severity: incident.severity } : {}),
      },
    });
    await recordReviewDecision(tx, {
      resourceType: 'INCIDENT',
      resourceId: incident.id,
      providerId: incident.provider_id,
      action: input.action === 'DISMISS' ? 'REJECTED' : input.action === 'RESOLVE' ? 'APPROVED' : 'REVIEWED',
      previousStatus: incident.status,
      newStatus: saved.status,
      reason: input.reason ?? input.actionTaken ?? input.action,
      actor,
      tenantId: incident.tenant_id,
    });
    await recordAdminAudit(actor.userId, `healthcare.incident.${input.action.toLowerCase()}`, 'healthcare_incident', incident.id, {
      nextStatus,
    });
    if (incident.reporter_user_id) {
      await notify(incident.reporter_user_id, {
        type: 'SYSTEM' as never,
        title: 'Healthcare report update',
        body: `Your report ${incident.incident_uid} is now ${nextStatus.replace(/_/g, ' ').toLowerCase()}.`,
        data: { incidentRef: incident.incident_uid, screen: '/pharmacy/support' },
        channels: ['IN_APP' as never],
      }).catch(() => undefined);
    }
    return saved;
  });
}

export async function healthcareIncidentStats() {
  return withTenantContext(healthcarePlatformContext('healthcare.incident.stats'), async (tx) => {
    const [open, byType, bySeverity] = await Promise.all([
      tx.healthcareIncident.count({ where: { status: { in: ['OPEN', 'TRIAGE', 'INVESTIGATING'] } } }),
      tx.healthcareIncident.groupBy({ by: ['type'], _count: { _all: true } }),
      tx.healthcareIncident.groupBy({ by: ['severity'], _count: { _all: true } }),
    ]);
    return {
      open,
      byType: byType.map((row) => ({ type: row.type, count: row._count._all })),
      bySeverity: bySeverity.map((row) => ({ severity: row.severity, count: row._count._all })),
    };
  });
}
