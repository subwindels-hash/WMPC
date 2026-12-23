import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, getTenantContext, type RequestContext } from '../config/database.js';
import { authIdentityContext } from './authContext.js';
import { hashPassword } from '../utils/hash.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export function adminPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'admin.platform',
    requestId: undefined,
  };
}

export function resolveAdminReadContext(): RequestContext {
  const reqCtx = getTenantContext();
  return reqCtx && reqCtx.tenantId != null ? reqCtx : adminPlatformContext();
}

export async function resolveUserReadContext(userId: number): Promise<RequestContext> {
  const reqCtx = getTenantContext();
  if (reqCtx && reqCtx.tenantId != null) return reqCtx;
  const u = await withTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  const tenantId = u?.tenant_id ?? null;
  return {
    tenantId,
    userId,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'user.read',
    requestId: reqCtx?.requestId,
  };
}

// ---- Create Admin Account ----

interface CreateAdminInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  // CONTROL_ADMIN was introduced by migration
  // `20260816150000_add_control_admin_role` and is already accepted by
  // `createAdminSchema` and `rbac.middleware`'s RoleName union; this type was
  // the last place still on the two-role list, which broke `npm run typecheck`.
  roleName: 'ADMIN' | 'SUPER_ADMIN' | 'CONTROL_ADMIN' | 'LOGISTICS_COUNTRY_ADMIN';
}

export async function createAdminAccount(creatorId: number, input: CreateAdminInput) {
  if (!process.env.EMAIL_FROM || !process.env.SMTP_HOST) throw createError(503, 'EMAIL_VERIFICATION_UNAVAILABLE', 'Administrator provisioning requires configured verification email delivery');
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  const result = await withTenantContext(getServiceContext('admin.service'), async (dbtx) => {
  const prisma = dbtx;

  // Provisioning is deliberately blocked until the legacy authorization audit
  // and release gates have been completed and approved. No environment bypass.
  if (input.roleName === 'LOGISTICS_COUNTRY_ADMIN') {
    throw createError(503, 'COUNTRY_ADMIN_PROVISIONING_DISABLED', 'Country administrator provisioning is disabled pending security review');
  }

  // Check if email exists
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw createError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  const role = await prisma.role.findUnique({ where: { name: input.roleName } });
  if (!role) {
    throw createError(400, 'INVALID_ROLE', `Role ${input.roleName} does not exist`);
  }

  const passwordHash = await hashPassword(input.password);

  const user = await prisma.user.create({
    data: withTenantId({
      email: input.email,
      password_hash: passwordHash,
      first_name: input.firstName,
      last_name: input.lastName,
      role_id: role.id,
      account_status: 'ACTIVE',
      email_verified: false,
    }),
    include: { role: true },
  });
  await prisma.$executeRaw`UPDATE users SET account_deletion_scheduled_at=${new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)} WHERE id=${user.id}`;

  // Audit log
  await prisma.auditLog.create({
    data: withTenantId({
      user_id: creatorId,
      action_type: 'create_admin',
      entity_type: 'user',
      entity_id: user.id,
      metadata: { roleName: input.roleName, email: input.email },
    }),
  });
  return {
    id: user.id,
    email: user.email,
    firstName: user.first_name,
    lastName: user.last_name,
    roleName: user.role.name,
    accountStatus: user.account_status,
  };
  });
  await (await import('./auth.service.js')).issueEmailVerification(result.id);
  return result;
}

// ---- Bootstrap First Super Admin (One-Time Initial Setup) ----

export async function bootstrapFirstSuperAdmin(input: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
}) {
  if (!process.env.EMAIL_FROM || !process.env.SMTP_HOST) throw createError(503, 'EMAIL_VERIFICATION_UNAVAILABLE', 'Administrator provisioning requires configured verification email delivery');
  const bootstrapCtx = {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'admin.bootstrap',
    requestId: undefined,
  };

  const result = await withTenantContext(bootstrapCtx, async (dbtx) => {
    const superAdminCount = await dbtx.user.count({
      where: { role: { name: 'SUPER_ADMIN' } },
    });

    if (superAdminCount > 0) {
      throw createError(
        403,
        'SUPER_ADMIN_ALREADY_EXISTS',
        'The first Super Admin has already been registered. All subsequent Admin, Control Admin, and Super Admin accounts must be created manually by a Super Admin.',
      );
    }

    const existing = await dbtx.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw createError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    let role = await dbtx.role.findUnique({ where: { name: 'SUPER_ADMIN' } });
    if (!role) {
      role = await dbtx.role.create({
        data: { name: 'SUPER_ADMIN', description: 'Platform governance and full administrative control' },
      });
    }

    const passwordHash = await hashPassword(input.password);

    const user = await dbtx.user.create({
      data: withTenantId({
        email: input.email,
        password_hash: passwordHash,
        first_name: input.firstName,
        last_name: input.lastName,
        phone: input.phone || null,
        role_id: role.id,
        account_status: 'ACTIVE',
        email_verified: false,
      }),
      include: { role: true },
    });
    await dbtx.$executeRaw`UPDATE users SET account_deletion_scheduled_at=${new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)} WHERE id=${user.id}`;

    await dbtx.auditLog.create({
      data: withTenantId({
        user_id: user.id,
        action_type: 'bootstrap_first_super_admin',
        entity_type: 'user',
        entity_id: user.id,
        metadata: { roleName: 'SUPER_ADMIN', email: input.email },
      }),
    });
    return {
      id: user.id,
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
      roleName: user.role.name,
      accountStatus: user.account_status,
    };
  });
  await (await import('./auth.service.js')).issueEmailVerification(result.id);
  return result;
}

// ---- List Admin Accounts ----

export async function listAdminAccounts(page = 1, limit = 20) {
  const skip = (page - 1) * limit;

  const [admins, total] = await withTenantContext(resolveAdminReadContext(), (tx) =>
    Promise.all([
      tx.user.findMany({
        where: {
          role: { name: { in: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'] } },
        },
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        include: {
          role: { select: { name: true } },
        },
      }),
      tx.user.count({
        where: {
          role: { name: { in: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'] } },
        },
      }),
    ]),
  );

  return {
    admins: admins.map((a: any) => ({
      id: a.id,
      email: a.email,
      firstName: a.first_name,
      lastName: a.last_name,
      roleName: a.role.name,
      accountStatus: a.account_status,
      lastLoginAt: a.last_login_at,
      createdAt: a.created_at,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// ---- Platform Stats (for dashboards) ----

export async function getPlatformStats() {
  const [
    totalUsers,
    totalCustomers,
    totalVendors,
    totalAdmins,
    activeUsers,
    suspendedUsers,
  ] = await withTenantContext(resolveAdminReadContext(), (tx) =>
    Promise.all([
      tx.user.count(),
      tx.user.count({ where: { role: { name: 'CUSTOMER' } } }),
      tx.user.count({ where: { role: { name: 'VENDOR' } } }),
      tx.user.count({ where: { role: { name: { in: ['ADMIN', 'SUPER_ADMIN'] } } } }),
      tx.user.count({ where: { account_status: 'ACTIVE' } }),
      tx.user.count({ where: { account_status: 'SUSPENDED' } }),
    ]),
  );

  return {
    totalUsers,
    totalCustomers,
    totalVendors,
    totalAdmins,
    activeUsers,
    suspendedUsers,
  };
}

// ============================================================
// Session 7 follow-up — Granular permissions viewer (Step 71)
// Returns each role with its (resource, action) permissions. SUPER_ADMIN is
// reported as a wildcard (middleware bypasses all checks for it).
// ============================================================

export async function getPermissionMatrix() {
  const roles = await prisma.role.findMany({
    orderBy: { name: 'asc' },
    include: { permissions: { orderBy: [{ resource: 'asc' }, { action: 'asc' }] } },
  });
  return roles.map((r) => ({
    role: r.name,
    description: r.description,
    isSuperAdmin: r.name === 'SUPER_ADMIN',
    permissions: r.name === 'SUPER_ADMIN'
      ? [{ resource: '*', action: 'manage', note: 'super admin bypasses all checks' }]
      : r.permissions.map((p) => ({ resource: p.resource, action: p.action })),
  }));
}
