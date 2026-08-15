import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 275 — Multi-Tenant Enterprise Commerce (Part XXI)
// Extends WMPC to support enterprise organizations with branches,
// departments, teams, permissions, separate catalogs/pricing/payment settings.
// Strict tenant isolation enforced via RLS policies.
// ============================================================

export function multiTenantPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'multiTenant.service',
    requestId: undefined,
  };
}

// ---- Organization Management ----

export async function createOrganization(input: { name: string; ownerId: number; country?: string; orgType?: string }) {
  return withTenantContext(getServiceContext('multiTenant.service'), async (dbtx) => {
    const existing = await dbtx.organization.findFirst({ where: { name: input.name } });
    if (existing) throw createError(409, 'ALREADY_EXISTS', 'Organization with this name already exists');

    return dbtx.organization.create({
      data: withTenantId({
        name: input.name,
        org_type: input.orgType ?? 'COMPANY',
        country: input.country,
        owner_id: input.ownerId, // Assigning owner directly for now, RBAC will handle permissions
      }),
    });
  });
}

export async function listOrganizations(query: { page?: number; limit?: number; status?: string }) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  return withTenantContext(multiTenantPlatformContext(), async (dbtx) => {
    const where: any = {};
    if (query.status) where.status = query.status;

    const [items, total] = await Promise.all([
      dbtx.organization.findMany({
        where,
        include: {
          _count: { select: { members: true, units: true } },
          owner: { select: { id: true, email: true, first_name: true, last_name: true } },
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      dbtx.organization.count({ where }),
    ]);

    return { items, total, page, limit };
  });
}

export async function getOrganization(orgId: number) {
  return withTenantContext(multiTenantPlatformContext(), async (dbtx) => {
    const org = await dbtx.organization.findUnique({
      where: { id: orgId },
      include: {
        owner: { select: { id: true, email: true, first_name: true, last_name: true } },
        units: { include: { _count: { select: { children: true } } } },
        members: { include: { user: { select: { id: true, email: true, first_name: true, last_name: true } } } },
      },
    });
    if (!org) throw createError(404, 'NOT_FOUND', 'Organization not found');
    return org;
  });
}

export async function updateOrganization(orgId: number, input: { name?: string; country?: string; status?: string; isMultiBrand?: boolean }) {
  return withTenantContext(getServiceContext('multiTenant.service'), async (dbtx) => {
    const data: any = {};
    if (input.name) data.name = input.name;
    if (input.country) data.country = input.country;
    if (input.status) data.status = input.status;
    if (input.isMultiBrand !== undefined) data.is_multi_brand = input.isMultiBrand;

    return dbtx.organization.update({ where: { id: orgId }, data });
  });
}

// ---- Organization Unit Management (Branches, Departments, Teams) ----

export async function createUnit(orgId: number, input: { name: string; type: string; parentId?: number }) {
  return withTenantContext(getServiceContext('multiTenant.service'), async (dbtx) => {
    const org = await dbtx.organization.findUnique({ where: { id: orgId } });
    if (!org) throw createError(404, 'ORGANIZATION_NOT_FOUND', 'Organization not found');

    // Ensure parent unit exists if parentId is provided
    if (input.parentId) {
      const parent = await dbtx.organizationUnit.findFirst({ where: { id: input.parentId, org_id: orgId } });
      if (!parent) throw createError(400, 'INVALID_PARENT', 'Parent unit not found within this organization');
    }

    return dbtx.organizationUnit.create({
      data: {
        org_id: orgId,
        name: input.name,
        unit_type: input.type,
        parent_id: input.parentId,
      },
    });
  });
}

export async function listUnits(orgId: number, parentId?: number) {
  return withTenantContext(multiTenantPlatformContext(), async (dbtx) => {
    const where: any = { org_id: orgId };
    if (parentId !== undefined) where.parent_id = parentId;
    else where.parent_id = null; // Top-level units

    return dbtx.organizationUnit.findMany({
      where,
      orderBy: { name: 'asc' },
      include: { _count: { select: { children: true } } },
    });
  });
}

// ---- Organization Member Management ----

export async function addMember(orgId: number, userId: number, role: string) {
  return withTenantContext(getServiceContext('multiTenant.service'), async (dbtx) => {
    const org = await dbtx.organization.findUnique({ where: { id: orgId } });
    if (!org) throw createError(404, 'ORGANIZATION_NOT_FOUND', 'Organization not found');

    const user = await dbtx.user.findUnique({ where: { id: userId } });
    if (!user) throw createError(404, 'USER_NOT_FOUND', 'User not found');

    const existingMember = await dbtx.organizationMember.findFirst({ where: { org_id: orgId, user_id: userId } });
    if (existingMember) throw createError(409, 'ALREADY_MEMBER', 'User is already a member of this organization');

    return dbtx.organizationMember.create({
      data: { org_id: orgId, user_id: userId, role },
    });
  });
}

export async function removeMember(orgId: number, userId: number) {
  return withTenantContext(getServiceContext('multiTenant.service'), async (dbtx) => {
    await dbtx.organizationMember.deleteMany({ where: { org_id: orgId, user_id: userId } });
    return { success: true };
  });
}

export async function listMembers(orgId: number) {
  return withTenantContext(multiTenantPlatformContext(), async (dbtx) => {
    return dbtx.organizationMember.findMany({
      where: { org_id: orgId },
      include: { user: { select: { id: true, email: true, first_name: true, last_name: true, role: { select: { name: true } } } } },
      orderBy: { user: { last_name: 'asc' } },
    });
  });
}
