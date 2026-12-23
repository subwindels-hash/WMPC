import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as authService from '../services/auth.service.js';
import * as adminService from '../services/admin.service.js';
import { successResponse, errorResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ---- Validation Schemas ----
// Exported for the Session-1 foundation test suite (role-guard is a
// security-critical contract — self-registration must never mint staff).

export const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  firstName: z.string().min(1, 'First name is required').max(100),
  lastName: z.string().min(1, 'Last name is required').max(100),
  phone: z.string().optional(),
  countryCode: z.string().regex(/^[A-Za-z]{2}$/, 'Choose a valid country').optional(),
  roleName: z.enum(['CUSTOMER', 'VENDOR', 'DELIVERY']).default('CUSTOMER'),
  vendorType: z.enum(['GENERAL', 'FOOD', 'DIGITAL', 'SERVICE']).optional(),
  businessName: z.string().optional(),
  whatAreYouSelling: z.string().optional(),
  // Session 40 — optional at registration; the server assigns a unique
  // username when the customer does not choose one.
  username: z.string().trim().min(3).max(20).regex(/^[a-zA-Z][a-zA-Z0-9._]*$/, 'Usernames start with a letter and may contain letters, digits, dots or underscores').optional(),
}).refine(
  (data) => {
    // If vendor, require business fields
    if (data.roleName === 'VENDOR') {
      return !!data.whatAreYouSelling?.trim() && !!data.businessName?.trim();
    }
    return true;
  },
  { message: 'Vendor accounts require businessName and whatAreYouSelling', path: ['roleName'] }
);

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  // Which distinct login portal the credentials were submitted through.
  // Validated against the DATABASE role server-side (never trusted as a
  // role claim); absent for shared/API sign-in.
  portal: z.enum(['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'LOGISTICS_COUNTRY_ADMIN', 'DELIVERY']).optional(),
});

const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
});

export const requestResetSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8, 'Password must be at least 8 characters'),
});

export const bootstrapSuperAdminSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  firstName: z.string().min(1, 'First name is required').max(100),
  lastName: z.string().min(1, 'Last name is required').max(100),
  phone: z.string().optional(),
  bootstrapFirstSuperAdmin: z.literal(true),
});

// ---- Controllers ----

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    if (req.body?.bootstrapFirstSuperAdmin === true) {
      const data = bootstrapSuperAdminSchema.parse(req.body);
      const result = await adminService.bootstrapFirstSuperAdmin({
        email: data.email,
        password: data.password,
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone,
      });
      successResponse(res, result, 201);
      return;
    }

    const data = registerSchema.parse(req.body);
    const result = await authService.register({
      email: data.email,
      password: data.password,
      firstName: data.firstName,
      lastName: data.lastName,
      phone: data.phone,
      countryCode: data.countryCode?.toUpperCase(),
      roleName: data.roleName,
      vendorType: data.vendorType,
      businessName: data.businessName,
      whatAreYouSelling: data.whatAreYouSelling,
      username: data.username,
    });
    successResponse(res, result, 201);
  } catch (error) {
    next(error);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const data = loginSchema.parse(req.body);
    const result = await authService.login({
      email: data.email,
      password: data.password,
      deviceInfo: req.headers['user-agent'],
      ipAddress: req.ip,
      // Set only when the configured challenge provider is broken (see
      // requireBotProtection): after a correct password, non-staff accounts are
      // refused instead of being signed in without verification.
      staffOnly: Boolean((req as Request & { botProtectionMisconfigured?: boolean }).botProtectionMisconfigured),
      portal: data.portal,
    });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    }
    const { refreshToken } = req.body;
    await authService.logout(req.user.userId, refreshToken);
    successResponse(res, { message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
}

export async function refreshToken(req: Request, res: Response, next: NextFunction) {
  try {
    const data = refreshTokenSchema.parse(req.body);
    const result = await authService.refreshTokens(data.refreshToken);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function requestPasswordReset(req: Request, res: Response, next: NextFunction) {
  try {
    const data = requestResetSchema.parse(req.body);
    const message = await authService.requestPasswordReset(data.email);
    successResponse(res, { message });
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const data = resetPasswordSchema.parse(req.body);
    await authService.resetPassword(data.token, data.newPassword);
    successResponse(res, { message: 'Password reset successfully' });
  } catch (error) {
    next(error);
  }
}

// ---- Step 24 — Complete login with 2FA code ----

export async function loginWithTwoFactor(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({
      userId: z.number().int(),
      token: z.string().min(6).max(8),
      portal: z.enum(['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'LOGISTICS_COUNTRY_ADMIN', 'DELIVERY']).optional(),
    }).parse(req.body);
    const result = await authService.loginWithTwoFactor({
      userId: data.userId,
      token: data.token,
      deviceInfo: req.headers['user-agent'],
      ipAddress: req.ip,
      portal: data.portal,
    });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ---- Email verification (2026-12-11) ----
//
// The token half lives in auth.service (issueEmailVerification/verifyEmail).
// `verifyEmail` is anonymous — the link is the credential — so it carries the
// same rate limiter as the other two unauthenticated token flows.

export const verifyEmailSchema = z.object({
  token: z.string().min(32, 'Verification token is malformed').max(256),
});

export async function verifyEmail(req: Request, res: Response, next: NextFunction) {
  try {
    const data = verifyEmailSchema.parse(req.body);
    const result = await authService.verifyEmail(data.token);
    // Deliberately narrow: echo the confirmed address so the page can show it
    // and the user can spot an account they did not create.
    successResponse(res, { email: result.email, verified: true, roleName: result.roleName });
  } catch (error) {
    next(error);
  }
}

/** Re-send the confirmation link to the signed-in user's own address. */
export const changeVerificationEmailSchema = z.object({
  email: z.string().trim().email().max(254),
  currentPassword: z.string().min(1).max(200),
});

export async function changeVerificationEmail(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.userId;
    if (!userId) throw createError(401, 'UNAUTHORIZED', 'Sign in to change your email address');
    const data = changeVerificationEmailSchema.parse(req.body);
    await authService.changeVerificationEmail(userId, data.email, data.currentPassword);
    successResponse(res, { sent: true, message: "If the address can be used, a verification link has been sent. If you don't see it in your inbox, please check your Spam, Junk, or Promotions folder." });
  } catch (error) {
    if ((error as { code?: string }).code === 'EMAIL_EXISTS') {
      successResponse(res, { sent: true, message: "If the address can be used, a verification link has been sent. If you don't see it in your inbox, please check your Spam, Junk, or Promotions folder." });
      return;
    }
    next(error);
  }
}

export async function resendVerification(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.userId;
    if (!userId) throw createError(401, 'UNAUTHORIZED', 'Sign in to request a new confirmation link');
    const issued = await authService.issueEmailVerification(userId);
    // Same response either way: "already verified" must not disclose anything
    // the caller does not already know about their own account.
    successResponse(res, {
      sent: issued,
      message: issued
        ? "A new verification link has been sent to your email address. If you don't see it in your inbox, please check your Spam, Junk, or Promotions folder."
        : "If the account is unverified and delivery is available, a verification email will be sent shortly. If you don't see it in your inbox, please check your Spam, Junk, or Promotions folder.",
    });
  } catch (error) {
    next(error);
  }
}
