import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as userService from '../services/user.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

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

const updateProfileSchema = z.object({
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  phone: z.string().optional(),
  countryCode: z.string().regex(/^[A-Za-z]{2}$/, 'Choose a valid country').optional(),
  avatarUrl: z.string().url().optional(),
  coverImageUrl: z.string().url().optional(),
  logoUrl: z.string().url().optional(),
});

export async function updateProfile(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = updateProfileSchema.parse(req.body);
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
