import { PrismaClient } from '@prisma/client';
import { scheduleWebsiteContentSync } from './websiteContentIndex.service.js';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { authIdentityContext } from './auth.service.js';
import { appendRealtimeEvent } from './realtimeEvent.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 54 (2026-08-12) — User profile read posture.
// getUserProfile is the USER's OWN header-less profile
// (GET /users/profile). listUsers / getUserById are ADMIN
// consoles (span tenants). Constructed directly (ambient ALS
// always wins inside getServiceContext).
// ------------------------------------------------------------------
export function userAdminPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'user.admin',
    requestId: undefined,
  };
}

export function userProfileUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'user.profile',
    requestId: undefined,
  };
}

export async function resolveUserProfileUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ---- Get User Profile ----

export async function getUserProfile(userId: number) {
  // Module 54 — the user's OWN profile under the user's OWN tenant.
  return withTenantContext(userProfileUserContext(await resolveUserProfileUserTenant(userId)), async (dbtx) => {
  const prisma = dbtx;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      role: { select: { name: true } },
      vendor_profile: true,
    },
  });

  if (!user) {
    throw createError(404, 'USER_NOT_FOUND', 'User not found');
  }

  return {
    id: user.id,
    email: user.email,
    firstName: user.first_name,
    lastName: user.last_name,
    phone: user.phone,
    countryCode: user.country_code,
    avatarUrl: user.avatar_url,
    roleName: user.role.name,
    accountStatus: user.account_status,
    emailVerified: user.email_verified,
    twoFactorEnabled: user.two_factor_enabled,
    lastLoginAt: user.last_login_at,
    createdAt: user.created_at,
    vendorProfile: user.vendor_profile
      ? {
          id: user.vendor_profile.id,
          vendorType: user.vendor_profile.vendor_type,
          businessName: user.vendor_profile.business_name,
          whatAreYouSelling: user.vendor_profile.what_are_you_selling,
          isVerified: user.vendor_profile.is_verified,
          logoUrl: user.vendor_profile.logo_url,
          coverImageUrl: user.vendor_profile.cover_image_url,
        }
      : null,
  };
  });
}

// ---- Update User Profile ----

interface UpdateProfileInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
  countryCode?: string;
  /** Normalised image references (utils/imageReference); null removes the image. */
  avatarUrl?: string | null;
  coverImageUrl?: string | null;
  logoUrl?: string | null;
}

export async function updateUserProfile(userId: number, input: UpdateProfileInput) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  // The user's OWN row under the user's OWN tenant (same rule as getUserProfile).
  return withTenantContext(userProfileUserContext(await resolveUserProfileUserTenant(userId)), async (dbtx) => {
  const prisma = dbtx;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw createError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.firstName !== undefined && { first_name: input.firstName }),
      ...(input.lastName !== undefined && { last_name: input.lastName }),
      ...(input.phone !== undefined && { phone: input.phone }),
      ...(input.countryCode !== undefined && { country_code: input.countryCode.toUpperCase() }),
      ...(input.avatarUrl !== undefined && { avatar_url: input.avatarUrl }),
    },
    include: {
      role: { select: { name: true } },
    },
  });

  // Update vendor profile image fields when the user is a vendor
  if (updated.role.name === 'VENDOR' && (input.coverImageUrl !== undefined || input.logoUrl !== undefined)) {
    const vendorProfile = await prisma.vendorProfile.update({
      where: { user_id: userId },
      data: {
        ...(input.coverImageUrl !== undefined && { cover_image_url: input.coverImageUrl }),
        ...(input.logoUrl !== undefined && { logo_url: input.logoUrl }),
      },
      select: { id: true, tenant_id: true },
    });
    // The storefront record carries the logo, so the AI's store knowledge would
    // otherwise stay stale until the 6-hour reconciliation.
    scheduleWebsiteContentSync({
      entityType: 'VENDOR_STORE',
      entityId: vendorProfile.id,
      action: 'UPSERT',
      tenantId: vendorProfile.tenant_id ?? null,
    });
  }

  await appendRealtimeEvent(prisma, {
    eventType: updated.role.name === 'VENDOR' ? 'vendor.profile_updated' : 'user.profile_updated',
    entityType: updated.role.name === 'VENDOR' ? 'vendor' : 'user', entityId: updated.id,
    userIds: [updated.id], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
    payload: { version: updated.updated_at.toISOString() },
  });

  return {
    id: updated.id,
    email: updated.email,
    firstName: updated.first_name,
    lastName: updated.last_name,
    phone: updated.phone,
    countryCode: updated.country_code,
    avatarUrl: updated.avatar_url,
    roleName: updated.role.name,
    accountStatus: updated.account_status,
  };
  });}

// ---- Change Password ----

export async function changePassword(
  userId: number,
  currentPassword: string,
  newPassword: string
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('user.service'), async (dbtx) => {
  const prisma = dbtx;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw createError(404, 'USER_NOT_FOUND', 'User not found');
  }

  // Verify current password
  const bcrypt = await import('bcryptjs');
  const valid = await bcrypt.compare(currentPassword, user.password_hash);
  if (!valid) {
    throw createError(400, 'INVALID_PASSWORD', 'Current password is incorrect');
  }

  // Hash and update
  const { hashPassword } = await import('../utils/hash.js');
  const newHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: userId },
    data: { password_hash: newHash, auth_token_version: { increment: 1 } },
  });

  // Revoke all refresh tokens (force re-login)
  await prisma.refreshToken.updateMany({
    where: { user_id: userId },
    data: { is_revoked: true },
  });
  });}

// ---- List Users (Admin) ----

interface ListUsersInput {
  page?: number;
  limit?: number;
  search?: string;
  roleName?: string;
  accountStatus?: string;
}

export async function listUsers(input: ListUsersInput) {
  const page = input.page || 1;
  const limit = Math.min(input.limit || 20, 100);
  const skip = (page - 1) * limit;

  const where: any = {};

  if (input.search) {
    where.OR = [
      { email: { contains: input.search, mode: 'insensitive' } },
      { first_name: { contains: input.search, mode: 'insensitive' } },
      { last_name: { contains: input.search, mode: 'insensitive' } },
    ];
  }

  if (input.roleName) {
    where.role = { name: input.roleName };
  }

  if (input.accountStatus) {
    where.account_status = input.accountStatus;
  }

  // Module 54 — ADMIN user console (spans tenants).
  return withTenantContext(userAdminPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy: { created_at: 'desc' },
      include: {
        role: { select: { name: true } },
      },
    }),
    prisma.user.count({ where }),
  ]);

  return {
    users: users.map((u: any) => ({
      id: u.id,
      email: u.email,
      firstName: u.first_name,
      lastName: u.last_name,
      phone: u.phone,
      roleName: u.role.name,
      accountStatus: u.account_status,
      emailVerified: u.email_verified,
      lastLoginAt: u.last_login_at,
      createdAt: u.created_at,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
  });
}

// ---- Get User By ID (Admin) ----

export async function getUserById(userId: number) {
  // Module 54 — ADMIN by-id (includes vendor_profile + login_activities).
  return withTenantContext(userAdminPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      role: { select: { name: true } },
      vendor_profile: true,
      login_activities: {
        take: 10,
        orderBy: { created_at: 'desc' },
      },
    },
  });

  if (!user) {
    throw createError(404, 'USER_NOT_FOUND', 'User not found');
  }

  return user;
  });
}

// ---- Update User Status (Admin) ----

export async function updateUserStatus(
  adminId: number,
  userId: number,
  status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED',
  reason?: string
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('user.service'), async (dbtx) => {
  const prisma = dbtx;

  const user = await prisma.user.findUnique({ where: { id: userId }, include: { role: true } });
  if (!user) {
    throw createError(404, 'USER_NOT_FOUND', 'User not found');
  }

  // The SUPER_ADMIN role id is deployment data, not a constant: the seed can
  // create the role rows in any order (CONTROL_ADMIN is id 1 on a fresh local
  // database). Comparing against role_id === 1 let an ADMIN suspend the Super
  // Admin account. Compare the role NAME instead.
  if (user.role.name === 'SUPER_ADMIN') {
    const admin = await prisma.user.findUnique({ where: { id: adminId }, include: { role: true } });
    if (admin?.role.name !== 'SUPER_ADMIN') {
      throw createError(403, 'FORBIDDEN', 'Cannot modify Super Admin accounts');
    }
  }
  if (userId === adminId && status !== 'ACTIVE') {
    throw createError(400, 'SELF_LOCKOUT', 'You cannot suspend or deactivate your own account');
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    // Bump token version on any status change: suspension already blocks
    // via account_status, but outstanding tokens must also die on
    // reactivation boundaries and for defense in depth (F-02).
    data: { account_status: status, auth_token_version: { increment: 1 } },
  });

  await appendRealtimeEvent(prisma, {
    eventType: 'user.account_status_changed', entityType: 'user', entityId: userId,
    userIds: [userId], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
    payload: { status, version: updated.updated_at.toISOString() },
  });

  // Audit log
  await prisma.auditLog.create({
    data: withTenantId({
      user_id: adminId,
      action_type: 'update_user_status',
      entity_type: 'user',
      entity_id: userId,
      metadata: { oldStatus: user.account_status, newStatus: status, reason },
    }),
  });

  return updated;
  });}

// ---- Update User Role (Admin) ----

export async function updateUserRole(
  adminId: number,
  userId: number,
  newRoleName: string
) {
  if (newRoleName === 'LOGISTICS_COUNTRY_ADMIN') {
    throw createError(503, 'COUNTRY_ADMIN_PROVISIONING_DISABLED', 'Country administrator provisioning is disabled pending security review');
  }
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('user.service'), async (dbtx) => {
  const prisma = dbtx;

  const role = await prisma.role.findUnique({ where: { name: newRoleName as any } });
  if (!role) {
    throw createError(400, 'INVALID_ROLE', `Role ${newRoleName} does not exist`);
  }

  const user = await prisma.user.findUnique({ where: { id: userId }, include: { role: true } });
  if (!user) {
    throw createError(404, 'USER_NOT_FOUND', 'User not found');
  }

  // Keep the platform recoverable: the last active Super Admin cannot be
  // demoted (previously the role could be changed with no guard at all).
  if (user.role.name === 'SUPER_ADMIN' && newRoleName !== 'SUPER_ADMIN') {
    const remaining = await prisma.user.count({
      where: { role: { name: 'SUPER_ADMIN' }, account_status: 'ACTIVE', id: { not: userId } },
    });
    if (remaining === 0) {
      throw createError(409, 'LAST_SUPER_ADMIN', 'At least one active Super Admin must remain');
    }
  }

  const oldRoleId = user.role_id;
  const updated = await prisma.user.update({
    where: { id: userId },
    // Role change invalidates outstanding access tokens immediately (F-02).
    data: { role_id: role.id, auth_token_version: { increment: 1 } },
  });
  await appendRealtimeEvent(prisma, {
    eventType: 'user.role_updated', entityType: 'user', entityId: userId,
    userIds: [userId], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
    payload: { roleName: newRoleName, version: updated.updated_at.toISOString() },
  });

  // Audit log
  await prisma.auditLog.create({
    data: withTenantId({
      user_id: adminId,
      action_type: 'update_user_role',
      entity_type: 'user',
      entity_id: userId,
      metadata: { oldRoleId, newRoleId: role.id, newRoleName },
    }),
  });
  });}
