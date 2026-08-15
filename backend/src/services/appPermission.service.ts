import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// App Permission Module
// ============================================================

/**
 * Create a new App Permission
 */
export async function createAppPermission(input: {
  appId: number;
  permission: string;
  description?: string;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appPermission.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.appPermission.create({
    data: withTenantId({
      app_id: input.appId,
      permission: input.permission,
      description: input.description,
    }),
  });
  });}

/**
 * List all App Permissions
 */
export async function listAppPermissions(appId?: number) {
  return withTenantContext(appPermissionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.appPermission.findMany({
    where: {
      app_id: appId,
    },
    orderBy: { permission: 'asc' },
    take: 50,
  });

  });
}

/**
 * Get a specific App Permission
 */
export async function getAppPermission(id: number) {
  return withTenantContext(appPermissionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.appPermission.findUnique({
    where: { id },
  });

  });
}

/**
 * Get App Permission by app_id and permission
 */
export async function getAppPermissionByKey(appId: number, permission: string) {
  return withTenantContext(appPermissionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.appPermission.findUnique({
    where: {
      app_id_permission: {
        app_id: appId,
        permission: permission,
      },
    },
  });

  });
}

/**
 * Update an App Permission
 */
export async function updateAppPermission(
  id: number,
  input: {
    permission?: string;
    description?: string;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appPermission.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.permission !== undefined) data.permission = input.permission;
  if (input.description !== undefined) data.description = input.description;

  return prisma.appPermission.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an App Permission
 */
export async function deleteAppPermission(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appPermission.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.appPermission.delete({
    where: { id },
  });
  });}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function appPermissionPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'appPermission.public',
    requestId: undefined,
  };
}
