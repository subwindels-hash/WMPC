import { PrismaClient } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Asset Assignment Module
// ============================================================

/**
 * Create a new Asset Assignment
 */
export async function createAssetAssignment(input: {
  assetId: number;
  assigneeId: number;
  assignedBy?: number;
  assignedAt?: Date;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetAssignment.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetAssignment.create({
    data: withTenantId({
      asset_id: input.assetId,
      assignee_id: input.assigneeId,
      assigned_by: input.assignedBy,
      assigned_at: input.assignedAt || new Date(),
    }),
  });
  });}

/**
 * List all Asset Assignments
 */
export async function listAssetAssignments(
  assetId?: number,
  assigneeId?: number,
  returned?: boolean
) {
  return prisma.assetAssignment.findMany({
    where: {
      asset_id: assetId,
      assignee_id: assigneeId,
      returned_at: returned === true ? { not: null } : returned === false ? null : undefined,
    },
    orderBy: { assigned_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific Asset Assignment
 */
export async function getAssetAssignment(id: number) {
  return prisma.assetAssignment.findUnique({
    where: { id },
  });
}

/**
 * Get current Asset Assignment for an asset
 */
export async function getCurrentAssignment(assetId: number) {
  return prisma.assetAssignment.findFirst({
    where: {
      asset_id: assetId,
      returned_at: null,
    },
    orderBy: { assigned_at: 'desc' },
  });
}

/**
 * Update an Asset Assignment
 */
export async function updateAssetAssignment(
  id: number,
  input: {
    assetId?: number;
    assigneeId?: number;
    assignedBy?: number;
    assignedAt?: Date;
    returnedAt?: Date;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetAssignment.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.assetId !== undefined) data.asset_id = input.assetId;
  if (input.assigneeId !== undefined) data.assignee_id = input.assigneeId;
  if (input.assignedBy !== undefined) data.assigned_by = input.assignedBy;
  if (input.assignedAt !== undefined) data.assigned_at = input.assignedAt;
  if (input.returnedAt !== undefined) data.returned_at = input.returnedAt;

  return prisma.assetAssignment.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an Asset Assignment
 */
export async function deleteAssetAssignment(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetAssignment.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetAssignment.delete({
    where: { id },
  });
  });}

/**
 * Mark an Asset Assignment as returned
 */
export async function returnAssetAssignment(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetAssignment.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetAssignment.update({
    where: { id },
    data: {
      returned_at: new Date(),
    },
  });
  });}
