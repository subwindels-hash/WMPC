import { PrismaClient, Prisma } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// App Store App Module
// ============================================================

/**
 * Create a new App Store App
 */
export async function createAppStoreApp(input: {
  name: string;
  slug: string;
  appType?: string;
  developer: string;
  version?: string;
  description?: string;
  config?: Record<string, unknown>;
  permissions?: string[];
  rating?: number;
  installCount?: number;
  isVerified?: boolean;
  isActive?: boolean;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appStoreApp.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.appStoreApp.create({
    data: withTenantId({
      name: input.name,
      slug: input.slug,
      app_type: input.appType || 'marketplace',
      developer: input.developer,
      version: input.version || '1.0.0',
      description: input.description,
      config: input.config as Prisma.InputJsonValue,
      permissions: input.permissions || [],
      rating: input.rating,
      install_count: input.installCount || 0,
      is_verified: input.isVerified || false,
      is_active: input.isActive !== undefined ? input.isActive : true,
    }),
  });
  });}

/**
 * List all App Store Apps
 */
export async function listAppStoreApps(
  appType?: string,
  developer?: string,
  isActive?: boolean,
  isVerified?: boolean
) {
  return prisma.appStoreApp.findMany({
    where: {
      app_type: appType,
      developer: developer,
      is_active: isActive,
      is_verified: isVerified,
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific App Store App
 */
export async function getAppStoreApp(id: number) {
  return prisma.appStoreApp.findUnique({
    where: { id },
  });
}

/**
 * Get App Store App by slug
 */
export async function getAppStoreAppBySlug(slug: string) {
  return prisma.appStoreApp.findUnique({
    where: { slug },
  });
}

/**
 * Update an App Store App
 */
export async function updateAppStoreApp(
  id: number,
  input: {
    name?: string;
    slug?: string;
    appType?: string;
    developer?: string;
    version?: string;
    description?: string;
    config?: Record<string, unknown>;
    permissions?: string[];
    rating?: number;
    installCount?: number;
    isVerified?: boolean;
    isActive?: boolean;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appStoreApp.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.slug !== undefined) data.slug = input.slug;
  if (input.appType !== undefined) data.app_type = input.appType;
  if (input.developer !== undefined) data.developer = input.developer;
  if (input.version !== undefined) data.version = input.version;
  if (input.description !== undefined) data.description = input.description;
  if (input.config !== undefined) data.config = input.config;
  if (input.permissions !== undefined) data.permissions = input.permissions;
  if (input.rating !== undefined) data.rating = input.rating;
  if (input.installCount !== undefined) data.install_count = input.installCount;
  if (input.isVerified !== undefined) data.is_verified = input.isVerified;
  if (input.isActive !== undefined) data.is_active = input.isActive;

  return prisma.appStoreApp.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an App Store App
 */
export async function deleteAppStoreApp(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appStoreApp.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.appStoreApp.delete({
    where: { id },
  });
  });}

/**
 * Increment install count
 */
export async function incrementInstallCount(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appStoreApp.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.appStoreApp.update({
    where: { id },
    data: {
      install_count: { increment: 1 },
    },
  });
  });}
