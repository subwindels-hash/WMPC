// ============================================================
// WMPC — Healthcare access control (2026-10-25)
//
// Hiding a menu item is not access control. Healthcare capabilities are gated
// here, against the role read from the DATABASE (never the JWT claim), and
// every denial is recorded in the administrative audit trail.
//
// Deliberate separation of duties:
//   SUPER_ADMIN   — every healthcare capability, including country activation
//                   (the decision that makes pharmacy lawful in a jurisdiction)
//                   and provider reinstatement.
//   ADMIN         — day-to-day regulatory operations: review licences,
//                   approve/reject/suspend providers and listings, incidents,
//                   audit trail. Cannot activate a country.
//   CONTROL_ADMIN — oversight only: may read the review centre, licences and
//                   audit trail. Cannot approve, reject, suspend or activate.
//
// Patient clinical data is NOT reachable through any of these capabilities:
// prescriptions are readable only by the patient and by authorised clinical
// staff of the fulfilling provider (see prescription.service).
// ============================================================

import { Request, Response, NextFunction } from 'express';
import {
  withTenantContext,
  getServiceContext,
} from '../config/database.js';
import { authIdentityContext } from '../services/authContext.js';
import { createError } from './errorHandler.js';
import { recordAdminAudit } from '../services/adminAudit.service.js';

export type HealthcareCapability =
  | 'healthcare.provider.view'
  | 'healthcare.provider.decide'
  | 'healthcare.credential.decide'
  | 'healthcare.listing.decide'
  | 'healthcare.service.decide'
  | 'healthcare.region.manage'
  | 'healthcare.incident.manage'
  | 'healthcare.audit.view'
  | 'healthcare.sweep.run';

const ALL: HealthcareCapability[] = [
  'healthcare.provider.view',
  'healthcare.provider.decide',
  'healthcare.credential.decide',
  'healthcare.listing.decide',
  'healthcare.service.decide',
  'healthcare.region.manage',
  'healthcare.incident.manage',
  'healthcare.audit.view',
  'healthcare.sweep.run',
];

export const HEALTHCARE_ROLE_CAPABILITIES: Record<string, HealthcareCapability[]> = {
  SUPER_ADMIN: [...ALL],
  ADMIN: [
    'healthcare.provider.view',
    'healthcare.provider.decide',
    'healthcare.credential.decide',
    'healthcare.listing.decide',
    'healthcare.service.decide',
    'healthcare.incident.manage',
    'healthcare.audit.view',
    'healthcare.sweep.run',
  ],
  CONTROL_ADMIN: [
    'healthcare.provider.view',
    'healthcare.audit.view',
  ],
};

export function healthcareRoleHasCapability(role: string | null | undefined, capability: HealthcareCapability): boolean {
  if (!role) return false;
  return (HEALTHCARE_ROLE_CAPABILITIES[role] ?? []).includes(capability);
}

interface HealthcareActorRecord {
  userId: number;
  role: string;
  tenantId: number | null;
}

async function resolveActor(req: Request): Promise<HealthcareActorRecord> {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  const user = await withTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: req.user!.userId },
      select: { id: true, tenant_id: true, account_status: true, role: { select: { name: true } } },
    }),
  );
  if (!user) throw createError(401, 'UNAUTHORIZED', 'User not found');
  if (user.account_status !== 'ACTIVE') throw createError(403, 'ACCOUNT_INACTIVE', 'This account is not active');
  return { userId: user.id, role: user.role.name, tenantId: user.tenant_id };
}

/** Capability gate. Role is re-read from the database on every request. */
export function requireHealthcareCapability(capability: HealthcareCapability) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const actor = await resolveActor(req);
      if (!healthcareRoleHasCapability(actor.role, capability)) {
        // Best-effort audit; never mask the 403 with an audit failure.
        await recordAdminAudit(actor.userId, 'healthcare.capability.denied', 'healthcare_capability', null, {
          capability,
          role: actor.role,
          path: req.originalUrl,
          method: req.method,
        });
        throw createError(403, 'HEALTHCARE_CAPABILITY_REQUIRED', 'Your role is not permitted to perform this healthcare action', {
          capability,
        });
      }
      (req as Request & { healthcareActor?: HealthcareActorRecord }).healthcareActor = actor;
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Actor shape consumed by the healthcare services. Falls back to the request
 * user + DB role so a controller never has to guess.
 */
export async function healthcareActorFromRequest(req: Request) {
  const existing = (req as Request & { healthcareActor?: HealthcareActorRecord }).healthcareActor;
  const actor = existing ?? await resolveActor(req);
  return {
    userId: actor.userId,
    role: actor.role,
    ipAddress: req.ip ?? null,
    userAgent: req.header('user-agent') ?? null,
    requestId: (req as Request & { requestId?: string }).requestId ?? null,
    tenantId: actor.tenantId,
  };
}

/** Provider/vendor actor (no admin capability required). */
export async function healthcareVendorActor(req: Request) {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return {
    userId: req.user.userId,
    role: req.user.roleName ?? null,
    ipAddress: req.ip ?? null,
    userAgent: req.header('user-agent') ?? null,
    requestId: (req as Request & { requestId?: string }).requestId ?? null,
  };
}

/** Explicitly block platform staff from patient clinical surfaces. */
export function blockAdminClinicalAccess(req: Request, _res: Response, next: NextFunction): void {
  const actor = (req as Request & { healthcareActor?: HealthcareActorRecord }).healthcareActor;
  if (actor && ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'].includes(actor.role)) {
    // Administrators may inspect the audit trail, never the clinical payload.
    // Clinical reads belong to the patient and the provider's pharmacists.
    next(createError(403, 'CLINICAL_ACCESS_NOT_PERMITTED', 'Administrators cannot open clinical prescription content; use the audit trail'));
    return;
  }
  next();
}

export function healthcareServiceContext(name: string) {
  return getServiceContext(name);
}

/**
 * Vertical feature gate. A disabled feature blocks new usage (423
 * FEATURE_DISABLED) without touching existing records. This is one of three
 * independent gates: the feature flag, the country policy and the per-item
 * compliance rules. Passing one never implies the others.
 */
export function requireHealthcareFeature(...keys: string[]) {
  return async (_req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const { assertFeatureEnabled } = await import('../services/platformFeatureControl.service.js');
      for (const key of keys) await assertFeatureEnabled(key);
      next();
    } catch (error) {
      next(error);
    }
  };
}
