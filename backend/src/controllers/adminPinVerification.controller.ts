// ============================================================
// Administrator Security PIN Verification endpoints.
// Privacy guarantee: NO endpoint returns the actual PIN.
// The verification path checks a candidate PIN via HMAC only; the
// audit trail, logs and payloads never contain the candidate value.
// ============================================================

import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import * as adminPin from '../services/identitySecurity/adminPinVerification.service.js';
import * as support from '../services/identitySecurity/supportAccess.service.js';
import { stripSecrets } from '../services/identitySecurity/crypto.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

function actor(req: Request): { userId: number; role: string } {
  const staff = (req as Request & { staffActor?: { userId: number; role: string } }).staffActor;
  if (staff) return { userId: staff.userId, role: staff.role };
  if (!req.user?.userId) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return { userId: req.user.userId, role: req.user.roleName ?? 'UNKNOWN' };
}

function stepUpToken(req: Request): string | null {
  return (
    (req.header('x-step-up-token') as string | undefined) ??
    (typeof req.body?.stepUpToken === 'string' ? (req.body.stepUpToken as string) : null)
  );
}

// ---- PIN status (no secret) --------------------------------------------

export async function getPinStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        customerId: z.string().trim().max(10).optional(),
        username: z.string().trim().max(20).optional(),
        targetUserId: z.number().int().positive().optional(),
        reason: z.string().trim().min(10).max(500),
        caseRef: z.string().trim().min(4).max(60),
      })
      .strict()
      .parse(req.body);
    const staff = actor(req);
    const result = await adminPin.getPinStatusForAdmin({
      adminId: staff.userId,
      adminRole: staff.role,
      targetUserId: body.targetUserId,
      customerId: body.customerId,
      username: body.username,
      reason: body.reason,
      caseRef: body.caseRef,
      stepUpToken: stepUpToken(req),
      ipAddress: req.ip ?? null,
    });
    successResponse(res, stripSecrets(result));
  } catch (error) {
    next(error);
  }
}

// ---- Verify candidate PIN without revealing (only allowed path) --------

export async function verifyPin(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        customerId: z.string().trim().max(10).optional(),
        username: z.string().trim().max(20).optional(),
        targetUserId: z.number().int().positive().optional(),
        candidatePin: z.string().trim().regex(/^\d{4}$/),
        reason: z.string().trim().min(10).max(500),
        caseRef: z.string().trim().min(4).max(60),
        approvedBy: z.number().int().positive().optional(),
      })
      .strict()
      .parse(req.body);
    if (!body.customerId && !body.username && !body.targetUserId) {
      throw createError(400, 'IDENTIFIER_REQUIRED', 'Provide a Customer ID, username or targetUserId');
    }
    const staff = actor(req);
    const result = await adminPin.verifyPinCandidateForAdmin({
      adminId: staff.userId,
      adminRole: staff.role,
      targetUserId: body.targetUserId,
      customerId: body.customerId,
      username: body.username,
      candidatePin: body.candidatePin,
      reason: body.reason,
      caseRef: body.caseRef,
      approvedBy: body.approvedBy ?? null,
      stepUpToken: stepUpToken(req),
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    });
    // Never echo the candidate PIN — only the boolean result and case context.
    successResponse(
      res,
      stripSecrets({
        verified: result.verified,
        display: result.verified ? 'Identity Verification Successful' : 'Verification Failed',
        status: result.status,
        target: result.target,
        caseRef: result.caseRef,
      }),
    );
  } catch (error) {
    next(error);
  }
}

// ---- One-time verification challenge (alternative, never reveals PIN) ---

export async function createPinChallenge(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        customerId: z.string().trim().max(10).optional(),
        username: z.string().trim().max(20).optional(),
        caseRef: z.string().trim().min(4).max(60),
        channel: z.enum(['EMAIL', 'SMS']).optional(),
        purpose: z.string().trim().max(60).optional(),
      })
      .strict()
      .parse(req.body);
    if (!body.customerId && !body.username) {
      throw createError(400, 'IDENTIFIER_REQUIRED', 'Provide a Customer ID or username');
    }
    const staff = actor(req);
    const challenge = await support.createVerificationChallenge({
      staffId: staff.userId,
      staffRole: staff.role,
      customerId: body.customerId,
      username: body.username,
      caseRef: body.caseRef,
      channel: body.channel,
      purpose: body.purpose ?? 'PIN_ALTERNATIVE_VERIFICATION',
      ipAddress: req.ip ?? null,
    });
    successResponse(res, stripSecrets(challenge), 201);
  } catch (error) {
    next(error);
  }
}

export async function verifyPinChallenge(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ code: z.string().trim().min(4).max(12) }).strict().parse(req.body);
    const staff = actor(req);
    const result = await support.verifyChallenge({
      staffId: staff.userId,
      staffRole: staff.role,
      challengeUid: String(req.params.challengeUid),
      code: body.code,
      ipAddress: req.ip ?? null,
    });
    successResponse(res, stripSecrets(result));
  } catch (error) {
    next(error);
  }
}
