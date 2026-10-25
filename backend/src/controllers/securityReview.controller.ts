// ============================================================
// Session 40 — Security & Payout Review Center (ADMIN / SUPER_ADMIN /
// CONTROL_ADMIN), support verification and administrative account sessions.
//
// Every handler sits behind `requireCapability(...)`, which re-reads the
// caller's role from the database and records a denial in the immutable audit
// trail. Hiding a menu item is never the control.
// ============================================================

import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import * as reviewCenter from '../services/identitySecurity/securityReviewCenter.service.js';
import * as audit from '../services/identitySecurity/securityAudit.service.js';
import * as destinations from '../services/identitySecurity/payoutProtection.service.js';
import * as support from '../services/identitySecurity/supportAccess.service.js';
import * as identity from '../services/identitySecurity/customerIdentity.service.js';
import { stripSecrets } from '../services/identitySecurity/crypto.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { withFreshTenantContext } from '../config/database.js';
import { authIdentityContext } from '../services/authContext.js';
import { ASSIGNABLE_STAFF_ROLES } from '../middleware/security.middleware.js';
import { notify } from '../services/notification.service.js';

function actor(req: Request): { userId: number; role: string } {
  const staff = (req as Request & { staffActor?: { userId: number; role: string } }).staffActor;
  if (staff) return { userId: staff.userId, role: staff.role };
  if (!req.user?.userId) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return { userId: req.user.userId, role: req.user.roleName ?? 'UNKNOWN' };
}

function isoOrUndefined(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw createError(400, 'INVALID_DATE', 'Dates must be ISO-8601 timestamps');
  return date;
}

// ---- Review center ---------------------------------------------------

export async function getReviewCenter(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      from: z.string().optional(),
      to: z.string().optional(),
      accountType: z.enum(['CUSTOMER', 'VENDOR']).optional(),
      customerId: z.string().trim().min(4).max(10).optional(),
      username: z.string().trim().min(3).max(20).optional(),
      riskLevel: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
      payoutStatus: z.string().trim().max(40).optional(),
      caseStatus: z.string().trim().max(40).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    }).parse(req.query ?? {});
    const data = await reviewCenter.getSecurityReviewCenter({
      from: isoOrUndefined(query.from),
      to: isoOrUndefined(query.to),
      accountType: query.accountType,
      customerId: query.customerId,
      username: query.username,
      riskLevel: query.riskLevel,
      payoutStatus: query.payoutStatus,
      caseStatus: query.caseStatus,
      limit: query.limit,
    });
    successResponse(res, stripSecrets(data));
  } catch (error) { next(error); }
}

export async function listAuditTrail(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      from: z.string().optional(),
      to: z.string().optional(),
      actorId: z.coerce.number().int().positive().optional(),
      targetType: z.string().trim().max(60).optional(),
      targetId: z.coerce.number().int().positive().optional(),
      caseRef: z.string().trim().max(60).optional(),
      action: z.string().trim().max(80).optional(),
      limit: z.coerce.number().int().min(1).max(200).optional(),
    }).parse(req.query ?? {});
    const entries = await audit.listSecurityAudit({
      from: isoOrUndefined(query.from),
      to: isoOrUndefined(query.to),
      actorId: query.actorId,
      targetType: query.targetType,
      targetId: query.targetId,
      caseRef: query.caseRef,
      action: query.action,
      limit: query.limit,
    });
    successResponse(res, stripSecrets(entries));
  } catch (error) { next(error); }
}

export async function verifyAuditTrail(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await audit.verifySecurityAuditChain());
  } catch (error) { next(error); }
}

// ---- Destination changes and holds -----------------------------------

export async function decideDestination(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      decision: z.enum(['APPROVE', 'REJECT', 'ESCALATE']),
      reason: z.string().trim().min(10).max(500),
      secondApproverId: z.number().int().positive().optional(),
    }).strict().parse(req.body);
    const staff = actor(req);
    successResponse(res, stripSecrets(await destinations.decideDestinationChange({
      changeUid: String(req.params.changeUid),
      actorId: staff.userId,
      actorRole: staff.role,
      decision: body.decision,
      reason: body.reason,
      secondApproverId: body.secondApproverId ?? null,
      ipAddress: req.ip ?? null,
    })));
  } catch (error) { next(error); }
}

export async function listPaymentHolds(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      status: z.string().trim().max(40).optional(),
      customerId: z.string().trim().max(10).optional(),
      username: z.string().trim().max(20).optional(),
      limit: z.coerce.number().int().min(1).max(200).optional(),
    }).parse(req.query ?? {});
    let userId: number | undefined;
    if (query.customerId || query.username) {
      const located = await identity.locateAccountByIdentifiers({
        customerId: query.customerId,
        username: query.username,
      });
      if (!located) {
        successResponse(res, { holds: [], total: 0 });
        return;
      }
      userId = located.userId;
    }
    successResponse(res, stripSecrets(await destinations.listHolds({ status: query.status, userId, limit: query.limit })));
  } catch (error) { next(error); }
}

export async function decideHold(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      decision: z.enum(['APPROVED', 'REJECTED', 'ESCALATED']),
      reason: z.string().trim().min(10).max(500),
      secondApproverId: z.number().int().positive().optional(),
    }).strict().parse(req.body);
    const staff = actor(req);
    successResponse(res, stripSecrets(await destinations.markHoldDecided({
      holdUid: String(req.params.holdUid),
      actorId: staff.userId,
      actorRole: staff.role,
      decision: body.decision,
      reason: body.reason,
      secondApproverId: body.secondApproverId ?? null,
    })));
  } catch (error) { next(error); }
}

/** Open a security hold from a suspicious-activity / fraud signal. */
export async function triggerProtection(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      customerId: z.string().trim().max(10).optional(),
      username: z.string().trim().max(20).optional(),
      reasonCode: z.enum([
        'DESTINATION_CHANGE',
        'SUSPICIOUS_LOGIN',
        'IDENTITY_FAILURE',
        'FRAUD_ALERT',
        'COMPLIANCE',
        'DISPUTE',
        'UNUSUAL_ACTIVITY',
      ]),
      riskLevel: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
      description: z.string().trim().min(20).max(500),
      caseRef: z.string().trim().min(4).max(60).optional(),
    }).strict().parse(req.body);
    const target = await identity.locateAccountByIdentifiers({ customerId: body.customerId, username: body.username });
    if (!target) throw createError(404, 'ACCOUNT_NOT_FOUND', 'No account matches those identifiers');
    const staff = actor(req);
    const result = await destinations.triggerSecurityProtection({
      userId: target.userId,
      tenantId: null,
      reasonCode: body.reasonCode,
      riskLevel: body.riskLevel,
      description: body.description,
      actorId: staff.userId,
      actorRole: staff.role,
      ipAddress: req.ip ?? null,
    });
    successResponse(res, stripSecrets(result), 201);
  } catch (error) { next(error); }
}

// ---- Support verification and administrative sessions ---------------

export async function locateForSupport(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      customerId: z.string().trim().max(10).optional(),
      username: z.string().trim().max(20).optional(),
    }).strict().parse(req.body ?? {});
    if (!body.customerId && !body.username) {
      throw createError(400, 'IDENTIFIERS_REQUIRED', 'Provide a Customer ID and/or a username');
    }
    // Masked hints only: locating an account is not access to it.
    const located = await identity.locateAccountByIdentifiers(body);
    successResponse(res, located ?? { found: false });
  } catch (error) { next(error); }
}

export async function createChallenge(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      customerId: z.string().trim().max(10).optional(),
      username: z.string().trim().max(20).optional(),
      caseRef: z.string().trim().min(4).max(60),
      channel: z.enum(['EMAIL', 'SMS']).optional(),
      purpose: z.string().trim().max(60).optional(),
    }).strict().parse(req.body);
    const staff = actor(req);
    successResponse(res, stripSecrets(await support.createVerificationChallenge({
      staffId: staff.userId,
      staffRole: staff.role,
      customerId: body.customerId,
      username: body.username,
      caseRef: body.caseRef,
      channel: body.channel,
      purpose: body.purpose,
      ipAddress: req.ip ?? null,
    })), 201);
  } catch (error) { next(error); }
}

export async function submitChallenge(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ code: z.string().trim().min(4).max(12) }).strict().parse(req.body);
    const staff = actor(req);
    successResponse(res, stripSecrets(await support.verifyChallenge({
      staffId: staff.userId,
      staffRole: staff.role,
      challengeUid: String(req.params.challengeUid),
      code: body.code,
      ipAddress: req.ip ?? null,
    })));
  } catch (error) { next(error); }
}

export async function startSession(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      customerId: z.string().trim().max(10).optional(),
      username: z.string().trim().max(20).optional(),
      caseRef: z.string().trim().min(4).max(60),
      reason: z.string().trim().min(20).max(500),
      scope: z.array(z.string().trim().max(30)).max(10).optional(),
      durationMinutes: z.number().int().min(5).max(30).optional(),
      approvedBy: z.number().int().positive().optional(),
    }).strict().parse(req.body);
    const staff = actor(req);
    const target = await identity.locateAccountByIdentifiers({ customerId: body.customerId, username: body.username });
    if (!target) throw createError(404, 'ACCOUNT_NOT_FOUND', 'No account matches those identifiers');
    successResponse(res, stripSecrets(await support.startSupportSession({
      adminId: staff.userId,
      adminRole: staff.role,
      targetUserId: target.userId,
      caseRef: body.caseRef,
      reason: body.reason,
      scope: body.scope,
      durationMinutes: body.durationMinutes,
      approvedBy: body.approvedBy ?? null,
      ipAddress: req.ip ?? null,
    })), 201);
  } catch (error) { next(error); }
}

export async function endSession(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      reason: z.string().trim().max(500).optional(),
      revoked: z.boolean().optional(),
    }).strict().parse(req.body ?? {});
    const staff = actor(req);
    successResponse(res, stripSecrets(await support.endSupportSession({
      sessionUid: String(req.params.sessionUid),
      actorId: staff.userId,
      actorRole: staff.role,
      reason: body.reason,
      revoked: body.revoked,
    })));
  } catch (error) { next(error); }
}

export async function listSessions(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      status: z.string().trim().max(30).optional(),
      adminId: z.coerce.number().int().positive().optional(),
      limit: z.coerce.number().int().min(1).max(200).optional(),
    }).parse(req.query ?? {});
    await support.expireStaleSupportSessions();
    successResponse(res, stripSecrets(await support.listSupportSessions(query)));
  } catch (error) { next(error); }
}

/**
 * Read a target account INSIDE an approved, time-limited support session.
 * The session token travels in `x-support-session-token`; the middleware
 * attaches `req.supportSession` and enforces the blocked-action list.
 */
export async function readSupportAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const session = (req as Request & { supportSession?: support.AuthenticatedSupportSession }).supportSession;
    if (!session) throw createError(401, 'SUPPORT_SESSION_REQUIRED', 'An approved support session is required');
    const area = z.string().trim().min(2).max(30).parse(String(req.params.area));
    const data = await support.readAccountAsSupport({ session, area: area.toUpperCase() });
    await support.recordSupportSessionAccess(session, area.toUpperCase());
    successResponse(res, stripSecrets(data));
  } catch (error) { next(error); }
}

// ---- Staff role assignment (SUPER_ADMIN only) -------------------------

export async function assignStaffRole(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      userId: z.number().int().positive(),
      roleName: z.enum(ASSIGNABLE_STAFF_ROLES),
      reason: z.string().trim().min(10).max(300),
    }).strict().parse(req.body);
    const staff = actor(req);
    if (staff.role !== 'SUPER_ADMIN') {
      throw createError(403, 'CAPABILITY_REQUIRED', 'Only a Super Admin can assign administrative roles');
    }
    if (staff.userId === body.userId) {
      throw createError(403, 'SELF_ROLE_CHANGE_FORBIDDEN', 'You cannot change your own administrative role');
    }
    const role = await withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.role.findUnique({ where: { name: body.roleName }, select: { id: true, name: true } }),
    );
    if (!role) throw createError(404, 'ROLE_NOT_FOUND', 'That administrative role does not exist');
    const target = await withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.user.findUnique({
        where: { id: body.userId },
        select: { id: true, tenant_id: true, customer_id: true, username: true, role: { select: { name: true } } },
      }),
    );
    if (!target) throw createError(404, 'ACCOUNT_NOT_FOUND', 'Account not found');
    await withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.user.update({ where: { id: target.id }, data: { role_id: role.id } }),
    );
    const recorded = audit.assertAuditRecorded(await audit.recordSecurityAudit({
      actorType: 'STAFF',
      actorId: staff.userId,
      actorRole: staff.role,
      targetType: 'user',
      targetId: target.id,
      targetCustomerId: target.customer_id?.trim() ?? null,
      targetUsername: target.username,
      action: 'STAFF_ROLE_ASSIGNED',
      outcome: 'ALLOWED',
      reason: body.reason,
      metadata: { previousRole: target.role.name, newRole: role.name },
      ipAddress: req.ip ?? null,
      tenantId: target.tenant_id,
    }), 'STAFF_ROLE_ASSIGNED');
    await notify(target.id, {
      type: 'SECURITY',
      title: 'Your WMPC account permissions changed',
      body: `An administrator changed your account role from ${target.role.name} to ${role.name}. If this is unexpected, contact WMPC immediately.`,
      data: { kind: 'staff_role_assigned', newRole: role.name },
      channels: ['IN_APP', 'EMAIL'],
    });
    successResponse(res, {
      userId: target.id,
      previousRole: target.role.name,
      roleName: role.name,
      auditEvent: recorded.eventUid,
    });
  } catch (error) { next(error); }
}
