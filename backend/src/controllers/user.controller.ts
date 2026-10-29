import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as userService from '../services/user.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { optionalImageReferenceSchema } from '../utils/imageReference.js';

// ---- Get Own Profile ----

export async function getProfile(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const profile = await userService.getUserProfile(req.user.userId);
    successResponse(res, profile);
  } catch (error) {
    next(error);
  }
}

// ---- Update Own Profile ----

// This declaration is also the published request contract for PUT
// /users/profile (scripts/api-reference-contracts.mjs evaluates it with only
// `z` in scope), so it stays self-contained. Profile images accept the
// platform's own `/uploads/...` paths as well as absolute http(s) URLs; the
// shared image-reference rules below normalise them and reject anything unsafe.
// `z.string().url()` used to reject uploads, which left vendors only
// third-party hotlinks for their storefront and live-vendor imagery.
const updateProfileSchema = z.object({
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  phone: z.string().optional(),
  countryCode: z.string().regex(/^[A-Za-z]{2}$/, 'Choose a valid country').optional(),
  avatarUrl: z.string().max(2048).nullable().optional().describe('Uploaded image path (/uploads/…), platform image (/images/…) or absolute http(s) image URL. null or an empty string removes the image.'),
  coverImageUrl: z.string().max(2048).nullable().optional().describe('Vendor storefront cover. Uploaded image path (/uploads/…), platform image (/images/…) or absolute http(s) image URL. null or an empty string removes the image.'),
  logoUrl: z.string().max(2048).nullable().optional().describe('Vendor logo. Uploaded image path (/uploads/…), platform image (/images/…) or absolute http(s) image URL. null or an empty string removes the image.'),
});

/** Shared image-reference rules (normalise; null/"" clears; unsafe → 400). */
const profileImageReferencesSchema = z.object({
  avatarUrl: optionalImageReferenceSchema,
  coverImageUrl: optionalImageReferenceSchema,
  logoUrl: optionalImageReferenceSchema,
});

function withNormalizedProfileImages<T extends { avatarUrl?: string | null; coverImageUrl?: string | null; logoUrl?: string | null }>(data: T) {
  const images = profileImageReferencesSchema.parse({ avatarUrl: data.avatarUrl, coverImageUrl: data.coverImageUrl, logoUrl: data.logoUrl });
  const result: Omit<T, 'avatarUrl' | 'coverImageUrl' | 'logoUrl'> & { avatarUrl?: string | null; coverImageUrl?: string | null; logoUrl?: string | null } = { ...data };
  // Omitted fields stay omitted (untouched); provided ones are replaced by their normalised value.
  for (const key of ['avatarUrl', 'coverImageUrl', 'logoUrl'] as const) {
    if (data[key] === undefined) delete result[key];
    else result[key] = images[key] ?? null;
  }
  return result;
}

export async function updateProfile(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = withNormalizedProfileImages(updateProfileSchema.parse(req.body));
    const profile = await userService.updateUserProfile(req.user.userId, data);
    successResponse(res, profile);
  } catch (error) {
    next(error);
  }
}

// ---- Change Password ----

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

export async function changePassword(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = changePasswordSchema.parse(req.body);
    await userService.changePassword(req.user.userId, data.currentPassword, data.newPassword);
    successResponse(res, { message: 'Password changed successfully' });
  } catch (error) {
    next(error);
  }
}

// ---- Admin: List Users ----

const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().optional(),
  roleName: z.string().optional(),
  accountStatus: z.string().optional(),
});

export async function listUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listUsersQuerySchema.parse(req.query);
    const result = await userService.listUsers(query);
    successResponse(res, result.users, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

// ---- Admin: Get User By ID ----

export async function getUserById(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = parseInt(req.params.id);
    if (isNaN(userId)) throw createError(400, 'INVALID_INPUT', 'Invalid user ID');
    const user = await userService.getUserById(userId);
    successResponse(res, user);
  } catch (error) {
    next(error);
  }
}

// ---- Admin: Update User Status ----

const updateStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']),
  reason: z.string().optional(),
});

export async function updateUserStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const userId = parseInt(req.params.id);
    if (isNaN(userId)) throw createError(400, 'INVALID_INPUT', 'Invalid user ID');
    const data = updateStatusSchema.parse(req.body);
    await userService.updateUserStatus(req.user.userId, userId, data.status, data.reason);
    successResponse(res, { message: 'User status updated successfully' });
  } catch (error) {
    next(error);
  }
}

// ---- Admin: Update User Role ----

const updateRoleSchema = z.object({
  roleName: z.enum(['SUPER_ADMIN', 'ADMIN', 'VENDOR', 'CUSTOMER', 'DELIVERY']),
});

export async function updateUserRole(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const userId = parseInt(req.params.id);
    if (isNaN(userId)) throw createError(400, 'INVALID_INPUT', 'Invalid user ID');
    const data = updateRoleSchema.parse(req.body);
    await userService.updateUserRole(req.user.userId, userId, data.roleName);
    successResponse(res, { message: 'User role updated successfully' });
  } catch (error) {
    next(error);
  }
}
