import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { authIdentityContext } from './authContext.js';
import { generateSecret as otpGenerateSecret, generateURI, verifySync } from 'otplib';
import crypto from 'crypto';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';

// ---- Step 24 — Two-Factor Authentication (TOTP, Google Authenticator) ----
// Setup: generate secret + otpauth:// URL → user scans → verify one code to
// activate. Login: password first (2FA challenge flag), then a TOTP code.

const ISSUER = 'WMPC';
const WINDOW = 2; // allow ±2 x 30s drift

export function generateSecret(email: string): { secret: string; otpauthUrl: string } {
  const secret = otpGenerateSecret();
  const otpauthUrl = generateURI({ issuer: ISSUER, label: email, secret, period: 30 });
  return { secret, otpauthUrl };
}

export function verifyTotp(secret: string, token: string): boolean {
  if (!/^\d{6}$/.test(token)) return false;
  try {
    const result = verifySync({ token, secret, epochTolerance: WINDOW * 30 });
    return result.valid === true;
  } catch {
    return false;
  }
}

// ---- Setup flow ----

export async function startTwoFactorSetup(userId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('twoFactor.service'), async (dbtx) => {
  const prisma = dbtx;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw createError(404, 'USER_NOT_FOUND', 'User not found');
  if (user.two_factor_enabled) {
    throw createError(409, 'ALREADY_ENABLED', 'Two-factor authentication is already enabled');
  }

  const { secret, otpauthUrl } = generateSecret(user.email);
  await prisma.user.update({
    where: { id: userId },
    data: { two_factor_secret: secret },
  });

  return { otpauthUrl, secret };
  });}

export async function confirmTwoFactorSetup(userId: number, token: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('twoFactor.service'), async (dbtx) => {
  const prisma = dbtx;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw createError(404, 'USER_NOT_FOUND', 'User not found');
  if (!user.two_factor_secret) {
    throw createError(400, 'SETUP_NOT_STARTED', 'Start the 2FA setup first');
  }
  if (!verifyTotp(user.two_factor_secret, token)) {
    throw createError(400, 'INVALID_CODE', 'Invalid authentication code');
  }

  await prisma.user.update({
    where: { id: userId },
    data: { two_factor_enabled: true },
  });
  await prisma.auditLog.create({
    data: withTenantId({
      user_id: userId,
      action_type: 'two_factor_enabled',
      entity_type: 'user',
      entity_id: userId,
    }),
  });
  return { enabled: true };
  });}

export async function disableTwoFactor(userId: number, passwordVerified = false) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('twoFactor.service'), async (dbtx) => {
  const prisma = dbtx;

  // passwordVerified is set by the controller after re-auth check
  if (!passwordVerified) throw createError(403, 'REAUTH_REQUIRED', 'Confirm your password to disable 2FA');
  await prisma.user.update({
    where: { id: userId },
    data: { two_factor_enabled: false, two_factor_secret: null },
  });
  await prisma.auditLog.create({
    data: withTenantId({
      user_id: userId,
      action_type: 'two_factor_disabled',
      entity_type: 'user',
      entity_id: userId,
    }),
  });
  return { enabled: false };
  });}

// ---- Login challenge ----

export async function checkTwoFactorChallenge(userId: number, token: string) {
  const user = await withTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: userId },
      select: { id: true, two_factor_enabled: true, two_factor_secret: true },
    }),
  );
  if (!user) throw createError(404, 'USER_NOT_FOUND', 'User not found');
  if (!user.two_factor_enabled || !user.two_factor_secret) {
    throw createError(400, 'TWO_FACTOR_NOT_ENABLED', 'Two-factor authentication is not enabled');
  }
  return verifyTotp(user.two_factor_secret, token);
}

// ---- Recovery codes (10 one-time codes) ----

export function generateRecoveryCodes(): string[] {
  const codes: string[] = [];
  for (let i = 0; i < 10; i++) {
    codes.push(crypto.randomBytes(5).toString('hex').toUpperCase().match(/.{1,5}/g)!.join('-'));
  }
  return codes;
}
