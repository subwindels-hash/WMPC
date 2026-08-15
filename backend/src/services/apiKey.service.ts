import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// API Key Module
// ============================================================

/**
 * Create a new API Key
 */
export async function createApiKey(input: {
  userId: number;
  name: string;
  keyHash: string;
  keyPrefix: string;
  scopes?: string[];
  isActive?: boolean;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiKey.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.apiKey.create({
    data: withTenantId({
      user_id: input.userId,
      name: input.name,
      key_hash: input.keyHash,
      key_prefix: input.keyPrefix,
      scopes: input.scopes || [],
      is_active: input.isActive !== undefined ? input.isActive : true,
    }),
  });
  });}

/**
 * List all API Keys
 */
export async function listApiKeys(userId?: number, isActive?: boolean) {
  return withTenantContext(apiKeyPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.apiKey.findMany({
    where: {
      user_id: userId,
      is_active: isActive,
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });

  });
}

/**
 * Get a specific API Key
 */
export async function getApiKey(id: number) {
  return withTenantContext(apiKeyPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.apiKey.findUnique({
    where: { id },
  });

  });
}

/**
 * Get API Key by key prefix
 */
export async function getApiKeyByPrefix(keyPrefix: string) {
  // key_prefix is non-unique (first 8 chars only) — first match wins
  return withTenantContext(apiKeyPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.apiKey.findFirst({
    where: { key_prefix: keyPrefix },
  });

  });
}

/**
 * Update an API Key
 */
export async function updateApiKey(
  id: number,
  input: {
    name?: string;
    scopes?: string[];
    isActive?: boolean;
    lastUsedAt?: Date;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiKey.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.scopes !== undefined) data.scopes = input.scopes;
  if (input.isActive !== undefined) data.is_active = input.isActive;
  if (input.lastUsedAt !== undefined) data.last_used_at = input.lastUsedAt;

  return prisma.apiKey.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an API Key
 */
export async function deleteApiKey(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiKey.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.apiKey.delete({
    where: { id },
  });
  });}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function apiKeyPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'apiKey.public',
    requestId: undefined,
  };
}
