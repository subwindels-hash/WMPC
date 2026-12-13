// ============================================================
// Session 40 — Step-up re-authentication.
//
// A PIN is an ADDITIONAL factor: it never authenticates a session on its own
// and never authorises a high-risk action by itself. High-risk actions (view
// the PIN, change a payout destination, decide a security hold, release a
// withdrawal) require a short-lived step-up token that can only be minted by
// proving the account password (plus a TOTP code when 2FA is enabled).
//
// The token is a JWT with an explicit `purpose` claim, so a token minted to
// view a PIN can never be replayed to move money.
// ============================================================

import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { env } from '../../config/env.js';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext } from '../../config/database.js';
import { authIdentityContext } from '../authContext.js';
import { verifyPassword } from '../../utils/hash.js';
import { verifyTotp } from '../twoFactor.service.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordSecurityAudit } from './securityAudit.service.js';

const prisma = new PrismaClient(prismaClientOptions());

const STEP_UP_ALGORITHM = 'HS256' as const;
const STEP_UP_TTL_SECONDS = 10 * 60;

export const STEP_UP_PURPOSES = [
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
] as const;

export type StepUpPurpose = (typeof STEP_UP_PURPOSES)[number];

export interface StepUpClaims {
  licenseId?: string;
  userId: number;
  purpose: StepUpPurpose;
  reauthenticatedAt: string;
}

function stepUpSecret(): string {
  // Domain-separated from access/refresh tokens so a leaked access secret can
  // never mint a step-up token (and vice versa).
  return `${env.JWT_ACCESS_SECRET}::step-up-v1`;
}

const lifetime = (purpose: StepUpPurpose) => ['ROTATE_LICENSE_KEY','LICENSE_SUCCESSION','LICENSE_TRANSFER','LICENSE_SUPPORT_MANDATE'].includes(purpose) ? 300 : STEP_UP_TTL_SECONDS;

export function signStepUpToken(claims: StepUpClaims): string {
  return jwt.sign({ ...claims, typ: 'step-up' }, stepUpSecret(), {
    algorithm: STEP_UP_ALGORITHM,
    expiresIn: lifetime(claims.purpose),
    issuer: 'wmpc',
    audience: 'wmpc-step-up',
  });
}

export function verifyStepUpToken(token: string, purpose?: StepUpPurpose): StepUpClaims {
  let decoded: (StepUpClaims & { typ?: string }) | null = null;
  try {
    decoded = jwt.verify(token, stepUpSecret(), {
      algorithms: [STEP_UP_ALGORITHM],
      issuer: 'wmpc',
      audience: 'wmpc-step-up',
    }) as StepUpClaims & { typ?: string };
  } catch {
    throw createError(401, 'STEP_UP_REQUIRED', 'Re-authentication is required for this action');
  }
  if (!decoded || decoded.typ !== 'step-up' || !STEP_UP_PURPOSES.includes(decoded.purpose)) {
    throw createError(401, 'STEP_UP_REQUIRED', 'Re-authentication is required for this action');
  }
  if (purpose && decoded.purpose !== purpose) {
    throw createError(401, 'STEP_UP_PURPOSE_MISMATCH', 'This re-authentication was granted for a different action');
  }
  return {
    userId: decoded.userId, purpose: decoded.purpose, reauthenticatedAt: decoded.reauthenticatedAt,
    ...(decoded.licenseId ? { licenseId: decoded.licenseId } : {}),
  };
}

export interface StepUpGrant {
  token: string;
  expiresIn: number;
  purpose: StepUpPurpose;
  reauthenticatedAt: string;
  twoFactorVerified: boolean;
}

/**
 * Prove identity with the account password (and TOTP when enabled) and mint a
 * purpose-bound step-up token. Failures are audited but never reveal whether
 * the account exists.
 */
export async function issueStepUpToken(input: {
  userId: number;
  password: string;
  licenseId?: string;
  totpCode?: string;
  purpose: StepUpPurpose;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<StepUpGrant> {
  const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({
      where: { id: input.userId },
      select: {
        id: true,
        tenant_id: true,
        customer_id: true,
        username: true,
        password_hash: true,
        two_factor_enabled: true,
        two_factor_secret: true,
        account_status: true,
      },
    }),
  );
  const auditBase = {
    actorType: 'USER' as const,
    actorId: input.userId,
    actorRole: 'ACCOUNT_OWNER',
    targetType: 'user',
    targetId: input.userId,
    targetCustomerId: user?.customer_id?.trim() ?? null,
    targetUsername: user?.username ?? null,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    tenantId: user?.tenant_id ?? null,
  };

  const passwordOk = user ? await verifyPassword(input.password, user.password_hash) : false;
  if (!user || !passwordOk) {
    await recordSecurityAudit({ ...auditBase, action: 'STEP_UP_FAILED', outcome: 'FAILED', reason: `password rejected for purpose ${input.purpose}` });
    throw createError(401, 'REAUTHENTICATION_FAILED', 'Re-authentication failed');
  }
  if (user.two_factor_enabled) {
    const code = (input.totpCode ?? '').trim();
    if (!code || !user.two_factor_secret || !verifyTotp(user.two_factor_secret, code)) {
      await recordSecurityAudit({ ...auditBase, action: 'STEP_UP_FAILED', outcome: 'FAILED', reason: `two-factor rejected for purpose ${input.purpose}` });
      throw createError(401, 'REAUTHENTICATION_FAILED', 'Re-authentication failed');
    }
  }

  const reauthenticatedAt = new Date().toISOString();
  const token = signStepUpToken({
    userId: user.id, purpose: input.purpose, reauthenticatedAt,
    ...(['ROTATE_LICENSE_KEY','LICENSE_SUCCESSION','LICENSE_TRANSFER','LICENSE_SUPPORT_MANDATE'].includes(input.purpose) ? { licenseId: input.licenseId } : {}),
  });
  await recordSecurityAudit({
    ...auditBase,
    action: 'STEP_UP_GRANTED',
    outcome: 'ALLOWED',
    reason: `re-authenticated for ${input.purpose}`,
    metadata: { purpose: input.purpose, twoFactor: user.two_factor_enabled },
  });
  return {
    token,
    expiresIn: lifetime(input.purpose),
    purpose: input.purpose,
    reauthenticatedAt,
    twoFactorVerified: user.two_factor_enabled,
  };
}

/** True when the presented token is valid for this user AND this purpose. */
export function assertStepUp(
  token: string | null | undefined,
  userId: number,
  purpose: StepUpPurpose,
): StepUpClaims {
  if (!token) {
    throw createError(401, 'STEP_UP_REQUIRED', 'Re-authentication is required for this action');
  }
  const claims = verifyStepUpToken(token, purpose);
  if (claims.userId !== userId) {
    throw createError(401, 'STEP_UP_REQUIRED', 'Re-authentication is required for this action');
  }
  return claims;
}
