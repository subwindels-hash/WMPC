// ============================================================
// Session 40 — Customer-facing identity, Security PIN and payout-destination
// security endpoints.
//
// Everything here is scoped to the authenticated owner. No endpoint accepts a
// target user id: the server always answers for `req.user.userId`. High-risk
// reads and writes demand a purpose-bound step-up token (re-authentication),
// and every response is passed through `stripSecrets` so a PIN, password or
// full bank account number can never leak into a payload, log or client cache.
// ============================================================

import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import * as identity from '../services/identitySecurity/customerIdentity.service.js';
import * as pins from '../services/identitySecurity/securityPin.service.js';
import * as stepUp from '../services/identitySecurity/stepUp.service.js';
import * as destinations from '../services/identitySecurity/payoutProtection.service.js';
import * as previousAccount from '../services/identitySecurity/payoutAccountChange.service.js';
import { stripSecrets } from '../services/identitySecurity/crypto.js';
import * as withdrawals from '../services/giftCardTrading/withdrawal.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantContext } from '../config/database.js';
import { authIdentityContext } from '../services/authContext.js';

function userId(req: Request): number {
  if (!req.user?.userId) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.user.userId;
}

const stepUpPurpose = z.enum([
  'VIEW_SECURITY_PIN',
  'VIEW_SECURITY_PIN_RECOVERY',
  'PAYOUT_DESTINATION_CHANGE',
  'SUPPORT_SESSION_START',
  'SECURITY_HOLD_DECISION',
  'WITHDRAWAL_APPROVAL',
  'ADMIN_PIN_VERIFY',
  'REVEAL_LICENSE_KEY',
  'ROTATE_LICENSE_KEY',
  'LICENSE_SUCCESSION',
  'LICENSE_TRANSFER',
  'LICENSE_SUPPORT_MANDATE',
]);

function stepUpToken(req: Request): string | null {
  return (
    (req.header('x-step-up-token') as string | undefined) ??
    (typeof req.body?.stepUpToken === 'string' ? (req.body.stepUpToken as string) : null)
  );
}

// ---- Identity --------------------------------------------------------

export async function myIdentity(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, stripSecrets(await identity.getMyIdentity(userId(req))));
  } catch (error) { next(error); }
}

export async function changeMyUsername(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ username: z.string().trim().min(3).max(20) }).strict().parse(req.body);
    successResponse(res, stripSecrets(await identity.changeMyUsername({
      userId: userId(req),
      username: body.username,
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    })));
  } catch (error) { next(error); }
}

// ---- Re-authentication (step-up) ------------------------------------

export async function issueStepUp(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      password: z.string().min(1).max(256),
      totpCode: z.string().trim().min(6).max(10).optional(),
      purpose: stepUpPurpose,
      licenseId: z.string().uuid().toLowerCase().optional(),
    }).strict().refine(v => (['ROTATE_LICENSE_KEY','LICENSE_SUCCESSION','LICENSE_TRANSFER','LICENSE_SUPPORT_MANDATE'].includes(v.purpose)) === !!v.licenseId,
      'Provide a license ID only for key rotation, transfer, support auto-renewal or operator handover').parse(req.body);
    const grant = await stepUp.issueStepUpToken({
      userId: userId(req),
      password: body.password,
      totpCode: body.totpCode,
      purpose: body.purpose,
      licenseId: body.licenseId,
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    });
    successResponse(res, grant);
  } catch (error) { next(error); }
}

// ---- Security PIN ----------------------------------------------------

export async function myPinStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const status = await pins.rotatePinIfDue(userId(req));
    successResponse(res, stripSecrets(status.rotated ? status.status : status.status));
  } catch (error) { next(error); }
}

/**
 * Temporarily reveal the CURRENT PIN. Requires a `VIEW_SECURITY_PIN` step-up
 * token, is rate limited (10/hour), and is recorded in the immutable audit
 * trail. Staff have no equivalent endpoint.
 */
export async function revealMyPin(req: Request, res: Response, next: NextFunction) {
  try {
    const revealed = await pins.viewMySecurityPin({
      userId: userId(req),
      stepUpToken: stepUpToken(req),
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    });
    successResponse(res, revealed);
  } catch (error) { next(error); }
}

/** Verify the PIN — an additional factor only; it never replaces the session. */
export async function verifyMyPin(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      pin: z.string().regex(/^\d{4}$/),
      purpose: z.string().trim().max(60).optional(),
    }).strict().parse(req.body);
    successResponse(res, await pins.verifySecurityPin({
      userId: userId(req),
      pin: body.pin,
      purpose: body.purpose,
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    }));
  } catch (error) { next(error); }
}

// ---- Combined security status (web + mobile share this payload) ------

/**
 * One payload that both clients render with the same vocabulary
 * (`SecurityStatusKey` in `services/identitySecurity/securityReviewCenter.ts`,
 * mirrored by `frontend/src/lib/securityStatus.ts` and
 * `mobile/src/lib/securityStatus.ts`).
 */
export async function mySecurityStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const uid = userId(req);
    const [me, pin, accounts, changes] = await Promise.all([
      identity.getMyIdentity(uid),
      pins.getMyPinStatus(uid),
      withdrawals.listMyBankAccounts(uid),
      destinations.listMyDestinationChanges(uid),
    ]);
    const activeHold = await withTenantContext(authIdentityContext(), (tx) =>
      tx.paymentHold.findFirst({
        where: { user_id: uid, status: 'PENDING_SECURITY_REVIEW' },
        orderBy: { id: 'desc' },
        select: { hold_uid: true, reason_code: true, created_at: true },
      }),
    );
    successResponse(res, stripSecrets({
      identity: me,
      securityPin: {
        status: pin.status,
        expiresAt: pin.expiresAt,
        nextRotationAt: pin.expiresAt,
        canRevealNow: pin.status === 'ACTIVE' && !pin.lockedUntil,
      },
      payouts: {
        destinations: accounts,
        openDestinationChanges: changes.filter((c) =>
          ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'].includes(c.status)),
        securityHold: activeHold
          ? { holdUid: activeHold.hold_uid, reason: activeHold.reason_code, since: activeHold.created_at }
          : null,
      },
    }));
  } catch (error) { next(error); }
}

// ---- Payout destination changes -------------------------------------

function accountTypeFromRequest(value: unknown): 'CUSTOMER' | 'VENDOR' {
  if (value === undefined || value === null || value === '') return 'CUSTOMER';
  if (value === 'CUSTOMER' || value === 'VENDOR') return value;
  throw createError(400, 'INVALID_ACCOUNT_TYPE', 'Account type must be CUSTOMER or VENDOR');
}

export async function myPreviousPayoutAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const accountType = accountTypeFromRequest(req.query.accountType);
    successResponse(res, stripSecrets(await previousAccount.getPreviousAccountChangeContext(userId(req), accountType)));
  } catch (error) { next(error); }
}

export async function verifyMyPreviousPayoutAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      accountType: z.enum(['CUSTOMER', 'VENDOR']).optional(),
      previousAccountNumber: z.string().min(1).max(128),
      stepUpToken: z.string().min(1).max(2048).optional().nullable(),
    }).strict().parse(req.body ?? {});
    const result = await previousAccount.verifyPreviousPayoutAccount({
      userId: userId(req),
      accountType: accountTypeFromRequest(body.accountType),
      previousAccountNumber: body.previousAccountNumber,
      stepUpToken: body.stepUpToken ?? stepUpToken(req),
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    });
    const safe = stripSecrets({
      verificationId: result.verificationId,
      expiresAt: result.expiresAt,
      previousAccount: result.previousAccount,
    });
    // This is the one intentional token-return boundary. stripSecrets redacts
    // token-like keys generally, but the owner needs this single-use grant to
    // submit the subsequent destination change. It is stored only as a hash.
    successResponse(res, { ...safe, verificationToken: result.token });
  } catch (error) { next(error); }
}

export async function myDestinationChanges(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, stripSecrets(await destinations.listMyDestinationChanges(userId(req))));
  } catch (error) { next(error); }
}

export async function myDestinationChange(req: Request, res: Response, next: NextFunction) {
  try {
    const change = await destinations.getDestinationChange(String(req.params.changeUid), userId(req));
    successResponse(res, stripSecrets(change));
  } catch (error) { next(error); }
}

export async function verifyDestinationIdentity(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, stripSecrets(await destinations.verifyChangeIdentity({
      userId: userId(req),
      changeUid: String(req.params.changeUid),
      stepUpToken: stepUpToken(req),
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    })));
  } catch (error) { next(error); }
}

export async function verifyDestinationOwnership(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      method: z.enum(['PROVIDER_ACCOUNT_RESOLUTION', 'BANK_STATEMENT', 'CALLBACK_VERIFICATION', 'MANUAL_EVIDENCE']),
      reference: z.string().trim().max(120).optional(),
      notes: z.string().trim().max(500).optional(),
    }).strict().parse(req.body ?? {});
    successResponse(res, stripSecrets(await destinations.verifyChangeOwnership({
      changeUid: String(req.params.changeUid),
      actorId: userId(req),
      actorRole: 'ACCOUNT_OWNER',
      method: body.method,
      reference: body.reference ?? null,
      notes: body.notes ?? null,
    })));
  } catch (error) { next(error); }
}
