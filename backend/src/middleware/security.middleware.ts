// ============================================================
// Session 40 — Server-side security enforcement middleware.
//
// Hiding a button is not access control. Every restricted capability is
// checked here, against the role read from the DATABASE (not the JWT claim),
// and every denial is recorded in the immutable audit trail.
//
// Role model (assignable only by a SUPER_ADMIN):
//   SUPER_ADMIN   — every security capability, including staff role assignment
//   ADMIN         — review/approve destinations, holds and support sessions
//   CONTROL_ADMIN — oversight: can read the review center and the audit trail,
//                   but cannot approve money movement or change destinations
//                   (segregation of duties)
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext } from '../config/database.js';
import { authIdentityContext } from '../services/authContext.js';
import { createError } from './errorHandler.js';
import { recordSecurityAudit } from '../services/identitySecurity/securityAudit.service.js';
import { verifyStepUpToken, type StepUpPurpose } from '../services/identitySecurity/stepUp.service.js';
import {
  authenticateSupportSession,
  assertSupportSessionAllows,
  type AuthenticatedSupportSession,
  type SupportBlockedAction,
} from '../services/identitySecurity/supportAccess.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export type StaffCapability =
  | 'security.review.view'
  | 'security.audit.view'
  | 'security.audit.verify'
  | 'security.destination.decide'
  | 'security.hold.decide'
  | 'security.support.verify'
  | 'security.support.session.start'
  | 'security.support.session.approve'
  | 'security.support.session.revoke'
  | 'security.role.manage'
  | 'security.withdrawal.review'
  | 'security.pin.verify'
  | 'security.pin.challenge';

const ALL_CAPABILITIES: StaffCapability[] = [
  'security.review.view',
  'security.audit.view',
  'security.audit.verify',
  'security.destination.decide',
  'security.hold.decide',
  'security.support.verify',
  'security.support.session.start',
  'security.support.session.approve',
  'security.support.session.revoke',
  'security.role.manage',
  'security.withdrawal.review',
  'security.pin.verify',
  'security.pin.challenge',
];

export const ROLE_CAPABILITIES: Record<string, StaffCapability[]> = {
  SUPER_ADMIN: [...ALL_CAPABILITIES],
  ADMIN: [
    'security.review.view',
    'security.audit.view',
    'security.audit.verify',
    'security.destination.decide',
    'security.hold.decide',
    'security.support.verify',
    'security.support.session.start',
    'security.support.session.approve',
    'security.support.session.revoke',
    'security.withdrawal.review',
    'security.pin.verify',
    'security.pin.challenge',
  ],
  // Oversight: can review everything and use the privacy-preserving
  // verification paths (verify without reveal + one-time challenges).
  // Direct PIN retrieval is never allowed for any role.
  CONTROL_ADMIN: [
    'security.review.view',
    'security.audit.view',
    'security.audit.verify',
    'security.pin.verify',
    'security.pin.challenge',
  ],
};

export function roleHasCapability(role: string | null | undefined, capability: StaffCapability): boolean {
  if (!role) return false;
  return (ROLE_CAPABILITIES[role] ?? []).includes(capability);
}

async function resolveActor(req: Request): Promise<{ userId: number; role: string; tenantId: number | null }> {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  const user = await withTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: req.user!.userId },
      select: { id: true, tenant_id: true, account_status: true, role: { select: { name: true } } },
    }),
  );
  if (!user) throw createError(401, 'UNAUTHORIZED', 'User not found');
  if (user.account_status !== 'ACTIVE') {
    throw createError(403, 'ACCOUNT_INACTIVE', 'This account is not active');
  }
  return { userId: user.id, role: user.role.name, tenantId: user.tenant_id };
}

/** Capability gate. Re-reads the role from the DB on every request. */
export function requireCapability(capability: StaffCapability) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const actor = await resolveActor(req);
      if (!roleHasCapability(actor.role, capability)) {
        await recordSecurityAudit({
          actorType: 'STAFF',
          actorId: actor.userId,
          actorRole: actor.role,
          targetType: 'capability',
          action: 'CAPABILITY_DENIED',
          outcome: 'BLOCKED',
          reason: `role ${actor.role} lacks ${capability}`,
          metadata: { capability, path: req.originalUrl, method: req.method },
          ipAddress: req.ip ?? null,
          userAgent: req.header('user-agent') ?? null,
          tenantId: actor.tenantId,
        });
        throw createError(403, 'CAPABILITY_REQUIRED', 'Your role is not permitted to perform this action', { capability });
      }
      (req as Request & { staffActor?: { userId: number; role: string; tenantId: number | null } }).staffActor = actor;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** A purpose-bound step-up token is required for this handler. */
export function requireStepUp(purpose: StepUpPurpose) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const token =
        (req.header('x-step-up-token') as string | undefined) ??
        (typeof req.body?.stepUpToken === 'string' ? (req.body.stepUpToken as string) : undefined);
      if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
      if (!token) {
        throw createError(401, 'STEP_UP_REQUIRED', 'Re-authentication is required for this action');
      }
      const claims = verifyStepUpToken(token, purpose);
      if (claims.userId !== req.user.userId) {
        throw createError(401, 'STEP_UP_REQUIRED', 'Re-authentication is required for this action');
      }
      (req as Request & { stepUp?: typeof claims }).stepUp = claims;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * If the administrator is acting inside an administrative support session, the
 * session must be valid and the action must not be one of the actions that are
 * never permitted during assistance.
 */
export function guardSupportSession(blockedAction?: SupportBlockedAction) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token =
        (req.header('x-support-session-token') as string | undefined) ??
        (typeof req.body?.supportSessionToken === 'string' ? (req.body.supportSessionToken as string) : undefined);
      if (!token) {
        next();
        return;
      }
      const session = await authenticateSupportSession(token);
      if (req.user && session.adminId !== req.user.userId) {
        throw createError(403, 'SUPPORT_SESSION_MISMATCH', 'This support session belongs to a different administrator');
      }
      if (blockedAction) assertSupportSessionAllows(blockedAction);
      (req as Request & { supportSession?: AuthenticatedSupportSession }).supportSession = session;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** Absolute block on an action for any request that carries a support session. */
export function forbidDuringSupportSession(action: SupportBlockedAction) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const session = (req as Request & { supportSession?: AuthenticatedSupportSession }).supportSession;
    if (!session) {
      next();
      return;
    }
    try {
      assertSupportSessionAllows(action);
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** Roles that may be assigned through the staff-role endpoint. */
export const ASSIGNABLE_STAFF_ROLES = ['ADMIN', 'CONTROL_ADMIN'] as const;
