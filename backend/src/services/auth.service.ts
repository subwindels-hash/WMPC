import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  AccessTokenPayload,
} from '../utils/token.js';
import { hashPassword, verifyPassword } from '../utils/hash.js';
import { createError } from '../middleware/errorHandler.js';
import { sendEmail } from '../utils/email.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { renderNamedTemplate } from './emailTemplate.service.js';
import { env } from '../config/env.js';

const prisma = new PrismaClient();

// ---- Registration ----

interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  roleName: 'CUSTOMER' | 'VENDOR' | 'DELIVERY';
  // Vendor-specific (required if roleName = VENDOR)
  vendorType?: 'GENERAL' | 'FOOD' | 'DIGITAL' | 'SERVICE';
  businessName?: string;
  whatAreYouSelling?: string;
}

export async function register(input: RegisterInput) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('auth.service'), async (dbtx) => {
  const prisma = dbtx;

  const { email, password, firstName, lastName, phone, roleName } = input;

  // Check email uniqueness
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw createError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  // Get role
  const role = await prisma.role.findUnique({ where: { name: roleName } });
  if (!role) {
    throw createError(400, 'INVALID_ROLE', `Role ${roleName} does not exist`);
  }

  // Hash password
  const passwordHash = await hashPassword(password);

  // Create user + vendor profile in a transaction
  const user = await prisma.user.create({
    data: withTenantId({
      email,
      password_hash: passwordHash,
      first_name: firstName,
      last_name: lastName,
      phone: phone || null,
      role_id: role.id,
      account_status: 'PENDING_VERIFICATION',
      vendor_profile: roleName === 'VENDOR'
        ? {
            create: withTenantId({
              vendor_type: input.vendorType || 'GENERAL',
              business_name: input.businessName || `${firstName}'s Store`,
              what_are_you_selling: input.whatAreYouSelling || '',
            }),
          }
        : undefined,
    }),
    include: {
      role: true,
      vendor_profile: true,
    },
  });

  // For now, auto-verify email (proper email flow in Session 3)
  await prisma.user.update({
    where: { id: user.id },
    data: {
      account_status: 'ACTIVE',
      email_verified: true,
    },
  });

  return { userId: user.id, email: user.email, roleName: role.name };
  });}

// ---- Login ----

interface LoginInput {
  email: string;
  password: string;
  deviceInfo?: string;
  ipAddress?: string;
}

interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: {
    id: number;
    email: string;
    firstName: string;
    lastName: string;
    roleName: string;
    avatarUrl: string | null;
    accountStatus: string;
  };
}

export async function login(input: LoginInput): Promise<LoginResult> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('auth.service'), async (dbtx) => {
  const prisma = dbtx;

  const { email, password, deviceInfo, ipAddress } = input;

  // Find user with role
  const user = await prisma.user.findUnique({
    where: { email },
    include: { role: true },
  });

  if (!user) {
    // Log failed attempt (without revealing user doesn't exist)
    await logLoginActivity(null, 'failed_login', ipAddress, deviceInfo, false);
    throw createError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  // Verify password
  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    await logLoginActivity(user.id, 'failed_login', ipAddress, deviceInfo, false);
    throw createError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  // Check account status
  if (user.account_status !== 'ACTIVE') {
    throw createError(403, 'ACCOUNT_INACTIVE', `Account is ${user.account_status.toLowerCase()}`);
  }

  // Step 24 — 2FA challenge: password is verified, but a TOTP code is
  // required before tokens are issued. The client then calls
  // POST /auth/2fa/verify with the code.
  if (user.two_factor_enabled) {
    await logLoginActivity(user.id, 'two_factor_challenge', ipAddress, deviceInfo, true);
    return {
      twoFactorRequired: true,
      twoFactorUserId: user.id,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        roleName: user.role.name,
        avatarUrl: user.avatar_url,
        accountStatus: user.account_status,
      },
    } as unknown as LoginResult;
  }

  // Generate tokens
  const tokenPayload: AccessTokenPayload = {
    userId: user.id,
    email: user.email,
    roleId: user.role_id,
    roleName: user.role.name,
  };

  const accessToken = signAccessToken(tokenPayload);
  const tokenId = crypto.randomUUID();
  const refreshToken = signRefreshToken({ userId: user.id, tokenId });

  // Hash and store refresh token
  const refreshTokenHash = await bcrypt.hash(refreshToken, 10);
  const refreshExpiry = new Date();
  refreshExpiry.setDate(refreshExpiry.getDate() + 7); // 7 days

  await prisma.refreshToken.create({
    data: {
      user_id: user.id,
      token_hash: refreshTokenHash,
      expires_at: refreshExpiry,
      device_info: deviceInfo,
      ip_address: ipAddress,
    },
  });

  // Update last login
  await prisma.user.update({
    where: { id: user.id },
    data: { last_login_at: new Date() },
  });

  // Log successful login
  await logLoginActivity(user.id, 'login', ipAddress, deviceInfo, true);

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
      roleName: user.role.name,
      avatarUrl: user.avatar_url,
      accountStatus: user.account_status,
    },
  };
  });}

// ---- Step 24 — Complete login with 2FA code ----

export async function loginWithTwoFactor(input: {
  userId: number;
  token: string;
  deviceInfo?: string;
  ipAddress?: string;
}): Promise<LoginResult> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('auth.service'), async (dbtx) => {
  const prisma = dbtx;

  const { userId, token, deviceInfo, ipAddress } = input;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { role: true },
  });
  if (!user) throw createError(404, 'USER_NOT_FOUND', 'User not found');
  if (user.account_status !== 'ACTIVE') {
    throw createError(403, 'ACCOUNT_INACTIVE', `Account is ${user.account_status.toLowerCase()}`);
  }
  if (!user.two_factor_enabled || !user.two_factor_secret) {
    throw createError(400, 'TWO_FACTOR_NOT_ENABLED', 'Two-factor authentication is not enabled');
  }

  // TOTP verify with ±2 step window
  const { verifyTotp } = await import('./twoFactor.service.js');
  if (!verifyTotp(user.two_factor_secret, token)) {
    await logLoginActivity(user.id, 'failed_two_factor', ipAddress, deviceInfo, false);
    throw createError(401, 'INVALID_2FA_CODE', 'Invalid or expired authentication code');
  }

  // Generate tokens
  const tokenPayload: AccessTokenPayload = {
    userId: user.id,
    email: user.email,
    roleId: user.role_id,
    roleName: user.role.name,
  };

  const accessToken = signAccessToken(tokenPayload);
  const tokenId = crypto.randomUUID();
  const refreshToken = signRefreshToken({ userId: user.id, tokenId });

  const refreshTokenHash = await bcrypt.hash(refreshToken, 10);
  const refreshExpiry = new Date();
  refreshExpiry.setDate(refreshExpiry.getDate() + 7);

  await prisma.refreshToken.create({
    data: {
      user_id: user.id,
      token_hash: refreshTokenHash,
      expires_at: refreshExpiry,
      device_info: deviceInfo,
      ip_address: ipAddress,
    },
  });

  await prisma.user.update({
    where: { id: user.id },
    data: { last_login_at: new Date() },
  });

  await logLoginActivity(user.id, 'login', ipAddress, deviceInfo, true);

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
      roleName: user.role.name,
      avatarUrl: user.avatar_url,
      accountStatus: user.account_status,
    },
  };
  });}

// ---- Logout ----

export async function logout(userId: number, refreshToken?: string): Promise<void> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('auth.service'), async (dbtx) => {
  const prisma = dbtx;

  if (refreshToken) {
    // Revoke the specific refresh token
    const tokens = await prisma.refreshToken.findMany({
      where: { user_id: userId, is_revoked: false },
    });

    for (const token of tokens) {
      const match = await bcrypt.compare(refreshToken, token.token_hash);
      if (match) {
        await prisma.refreshToken.update({
          where: { id: token.id },
          data: { is_revoked: true },
        });
        break;
      }
    }
  } else {
    // Revoke all refresh tokens for this user (full logout)
    await prisma.refreshToken.updateMany({
      where: { user_id: userId },
      data: { is_revoked: true },
    });
  }
  });}

// ---- Refresh Token Rotation ----

export async function refreshTokens(oldRefreshToken: string): Promise<{
  accessToken: string;
  refreshToken: string;
}> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('auth.service'), async (dbtx) => {
  const prisma = dbtx;

  // Verify the JWT itself
  const payload = verifyRefreshToken(oldRefreshToken);

  // Find matching token in DB
  const storedTokens = await prisma.refreshToken.findMany({
    where: { user_id: payload.userId, is_revoked: false },
  });

  let matchedTokenId: number | null = null;
  for (const stored of storedTokens) {
    const match = await bcrypt.compare(oldRefreshToken, stored.token_hash);
    if (match) {
      matchedTokenId = stored.id;
      break;
    }
  }

  if (!matchedTokenId) {
    throw createError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or already used');
  }

  // Revoke old token (rotation)
  await prisma.refreshToken.update({
    where: { id: matchedTokenId },
    data: { is_revoked: true },
  });

  // Fetch user
  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    include: { role: true },
  });

  if (!user || user.account_status !== 'ACTIVE') {
    throw createError(401, 'ACCOUNT_INACTIVE', 'Account is not active');
  }

  // Issue new tokens
  const newAccessPayload: AccessTokenPayload = {
    userId: user.id,
    email: user.email,
    roleId: user.role_id,
    roleName: user.role.name,
  };

  const accessToken = signAccessToken(newAccessPayload);
  const newTokenId = crypto.randomUUID();
  const newRefreshToken = signRefreshToken({ userId: user.id, tokenId: newTokenId });

  // Store new refresh token
  const newHash = await bcrypt.hash(newRefreshToken, 10);
  const expiry = new Date();
  expiry.setDate(expiry.getDate() + 7);

  await prisma.refreshToken.create({
    data: {
      user_id: user.id,
      token_hash: newHash,
      expires_at: expiry,
    },
  });

  return { accessToken, refreshToken: newRefreshToken };
  });}

// ---- Password Reset ----

export async function requestPasswordReset(email: string): Promise<string> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('auth.service'), async (dbtx) => {
  const prisma = dbtx;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    // Don't reveal whether user exists — return success either way
    return 'If an account with that email exists, a reset link has been sent';
  }

  // Generate token
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = await bcrypt.hash(rawToken, 10);
  const expiry = new Date();
  expiry.setHours(expiry.getHours() + 1); // 1 hour

  await prisma.passwordResetToken.create({
    data: {
      user_id: user.id,
      token_hash: tokenHash,
      expires_at: expiry,
    },
  });

  // Session 1 Deep Batch 2 — only one live reset token per account:
  // requesting a new link revokes all previously-issued unused tokens.
  await prisma.passwordResetToken.updateMany({
    where: { user_id: user.id, is_used: false, token_hash: { not: tokenHash } },
    data: { is_used: true },
  });

  // Session 1 Deep Batch 2 — complete Step 1.4's "emailed token" half using
  // the existing Session 3/6 email capability (sendEmail + seeded
  // password_reset template). Email failure never breaks the flow: the token
  // stays valid and falls back to the dev console.
  const resetLink = `${env.FRONTEND_URL}/reset-password?token=${rawToken}`;
  try {
    const rendered = await renderNamedTemplate('password_reset', {
      first_name: user.first_name,
      reset_link: resetLink,
    });
    await sendEmail({
      to: user.email,
      subject: rendered.subject,
      text: rendered.body,
    });
    console.log(`📧 Password reset email sent to ${user.email}`);
  } catch (err) {
    console.warn(`📧 Password reset email failed for ${user.email} (${err instanceof Error ? err.message : err}) — token remains valid`, process.env.NODE_ENV === 'development' ? `link: ${resetLink}` : '');
  }

  return 'If an account with that email exists, a reset link has been sent';
  });}

export async function resetPassword(
  token: string,
  newPassword: string
): Promise<void> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('auth.service'), async (dbtx) => {
  const prisma = dbtx;

  // Find unused, non-expired tokens
  const tokens = await prisma.passwordResetToken.findMany({
    where: {
      is_used: false,
      expires_at: { gt: new Date() },
    },
    orderBy: { created_at: 'desc' },
  });

  let matchedToken: { id: number; user_id: number } | null = null;
  for (const t of tokens) {
    const match = await bcrypt.compare(token, t.token_hash);
    if (match) {
      matchedToken = t;
      break;
    }
  }

  if (!matchedToken) {
    throw createError(400, 'INVALID_RESET_TOKEN', 'Reset token is invalid or expired');
  }

  // Mark token as used
  await prisma.passwordResetToken.update({
    where: { id: matchedToken.id },
    data: { is_used: true },
  });

  // Update password
  const newHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: matchedToken.user_id },
    data: { password_hash: newHash },
  });

  // Revoke all refresh tokens (force re-login)
  await prisma.refreshToken.updateMany({
    where: { user_id: matchedToken.user_id },
    data: { is_revoked: true },
  });
  });}

// ---- Helpers ----

async function logLoginActivity(
  userId: number | null,
  action: string,
  ipAddress?: string,
  deviceInfo?: string,
  success = true
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('auth.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!userId) return;
  await prisma.loginActivity.create({
    data: {
      user_id: userId,
      action,
      ip_address: ipAddress,
      device_info: deviceInfo,
      success,
    },
  });
  });}
