import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Asset Depreciation Module
// ============================================================

/**
 * Create a new Asset Depreciation record
 */
export async function createAssetDepreciation(input: {
  assetId: number;
  method?: string;
  period: string;
  valueBefore: number;
  valueAfter: number;
  accumulated?: number;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetDepreciation.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetDepreciation.create({
    data: withTenantId({
      asset_id: input.assetId,
      method: input.method || 'STRAIGHT_LINE',
      period: input.period,
      value_before: input.valueBefore,
      value_after: input.valueAfter,
      accumulated: input.accumulated || 0,
    }),
  });
  });}

/**
 * List all Asset Depreciation records
 */
export async function listAssetDepreciations(
  assetId?: number,
  method?: string,
  period?: string
) {
  return withTenantContext(assetDepreciationPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assetDepreciation.findMany({
    where: {
      asset_id: assetId,
      method: method,
      period: period,
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });

  });
}

/**
 * Get a specific Asset Depreciation record
 */
export async function getAssetDepreciation(id: number) {
  return withTenantContext(assetDepreciationPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assetDepreciation.findUnique({
    where: { id },
  });

  });
}

/**
 * Get Asset Depreciation by asset_id and period
 */
export async function getAssetDepreciationByPeriod(assetId: number, period: string) {
  // no unique constraint on (asset_id, period) in the schema — findFirst
  return withTenantContext(assetDepreciationPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assetDepreciation.findFirst({
    where: {
      asset_id: assetId,
      period: period,
    },
  });

  });
}

/**
 * Update an Asset Depreciation record
 */
export async function updateAssetDepreciation(
  id: number,
  input: {
    assetId?: number;
    method?: string;
    period?: string;
    valueBefore?: number;
    valueAfter?: number;
    accumulated?: number;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetDepreciation.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.assetId !== undefined) data.asset_id = input.assetId;
  if (input.method !== undefined) data.method = input.method;
  if (input.period !== undefined) data.period = input.period;
  if (input.valueBefore !== undefined) data.value_before = input.valueBefore;
  if (input.valueAfter !== undefined) data.value_after = input.valueAfter;
  if (input.accumulated !== undefined) data.accumulated = input.accumulated;

  return prisma.assetDepreciation.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an Asset Depreciation record
 */
export async function deleteAssetDepreciation(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetDepreciation.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetDepreciation.delete({
    where: { id },
  });
  });}

/**
 * Get total accumulated depreciation for an asset
 */
export async function getTotalAccumulatedDepreciation(assetId: number) {return withTenantContext(assetDepreciationPlatformContext(), async (dbtx) => {
    const prisma = dbtx;

  const result = await prisma.assetDepreciation.aggregate({
    where: { asset_id: assetId },
    _sum: { accumulated: true },
  });
  return result._sum.accumulated || 0;

  });
}

/**
 * Get depreciation history for an asset
 */
export async function getDepreciationHistory(assetId: number) {
  // Period-ascending is the deterministic financial-history order; rows created
  // in the same millisecond have identical created_at values, so period is the
  // primary key of the ordering with created_at as tiebreaker.
  return withTenantContext(assetDepreciationPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assetDepreciation.findMany({
    where: { asset_id: assetId },
    orderBy: [{ period: 'asc' }, { created_at: 'asc' }],
  });

  });
}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function assetDepreciationPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'assetDepreciation.public',
    requestId: undefined,
  };
}
