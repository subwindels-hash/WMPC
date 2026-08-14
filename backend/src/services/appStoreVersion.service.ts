import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 39 (2026-08-12) — App Store / Theme Studio read posture.
// Version list / by-id / by-key / latest are PUBLIC by-app lookups
// (app id + version are the credentials).
// ------------------------------------------------------------------
export function appStoreVersionPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'appStoreVersion.public',
    requestId: undefined,
  };
}

// ============================================================
// App Store Version Module
// ============================================================

/**
 * Create a new App Store Version
 */
export async function createAppStoreVersion(input: {
  appId: number;
  version: string;
  changelog?: string;
  fileUrl?: string;
  isActive?: boolean;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appStoreVersion.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.appStoreVersion.create({
    data: withTenantId({
      app_id: input.appId,
      version: input.version,
      changelog: input.changelog,
      file_url: input.fileUrl,
      is_active: input.isActive !== undefined ? input.isActive : true,
    }),
  });
  });}

/**
 * List all App Store Versions
 */
export async function listAppStoreVersions(appId?: number, isActive?: boolean) {
  // Module 39 — public version catalog (by app id).
  return withTenantContext(appStoreVersionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.appStoreVersion.findMany({
      where: {
        app_id: appId,
        is_active: isActive,
      },
      orderBy: [{ app_id: 'asc' }, { version: 'desc' }],
      take: 50,
    });
  });
}

/**
 * Get a specific App Store Version
 */
export async function getAppStoreVersion(id: number) {
  // Module 39 — by-id lookup (version id is the credential).
  return withTenantContext(appStoreVersionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.appStoreVersion.findUnique({
      where: { id },
    });
  });
}

/**
 * Get App Store Version by app_id and version
 */
export async function getAppStoreVersionByKey(appId: number, version: string) {
  // Module 39 — by-key lookup (app id + version are the credential).
  return withTenantContext(appStoreVersionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.appStoreVersion.findUnique({
      where: {
        app_id_version: {
          app_id: appId,
          version: version,
        },
      },
    });
  });
}

/**
 * Get latest version for an app
 */
export async function getLatestVersion(appId: number) {
  // Module 39 — latest version by app id (app id is the credential).
  return withTenantContext(appStoreVersionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.appStoreVersion.findFirst({
      where: { app_id: appId },
      orderBy: { version: 'desc' },
    });
  });
}

/**
 * Update an App Store Version
 */
export async function updateAppStoreVersion(
  id: number,
  input: {
    version?: string;
    changelog?: string;
    fileUrl?: string;
    isActive?: boolean;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appStoreVersion.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.version !== undefined) data.version = input.version;
  if (input.changelog !== undefined) data.changelog = input.changelog;
  if (input.fileUrl !== undefined) data.file_url = input.fileUrl;
  if (input.isActive !== undefined) data.is_active = input.isActive;

  return prisma.appStoreVersion.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an App Store Version
 */
export async function deleteAppStoreVersion(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appStoreVersion.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.appStoreVersion.delete({
    where: { id },
  });
  });}
