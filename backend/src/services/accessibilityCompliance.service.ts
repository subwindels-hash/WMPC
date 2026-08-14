import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 52 (2026-08-12) — Legal / Compliance pages read posture.
// listAccessibilityCompliance / getAccessibilityCompliance are
// PUBLIC read-only routes (GET /accessibility-compliance).
// Constructed directly (ambient ALS always wins inside
// getServiceContext).
// ------------------------------------------------------------------
export function accessibilityCompliancePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'accessibilityCompliance.public',
    requestId: undefined,
  };
}

// ============================================================
// Accessibility Compliance Module
// ============================================================

/**
 * Create an accessibility compliance record
 */
export async function createAccessibilityCompliance(input: {
  entityType: string;
  entityId: number;
  wcagVersion?: string;
  level?: string;
  status?: string;
  issues?: Array<Record<string, unknown>>;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('accessibilityCompliance.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.accessibilityCompliance.create({
    data: withTenantId({
      entity_type: input.entityType,
      entity_id: input.entityId,
      wcag_version: input.wcagVersion ?? '2.2',
      level: input.level ?? 'AA',
      status: input.status ?? 'FAIL',
      issues: input.issues as Prisma.InputJsonValue,
    }),
  });
  });}

/**
 * List accessibility compliance records
 */
export async function listAccessibilityCompliance(entityType?: string, entityId?: number) {
  // Module 52 — public accessibility-compliance catalog (spans tenants).
  return withTenantContext(accessibilityCompliancePlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.accessibilityCompliance.findMany({
    where: {
      ...(entityType ? { entity_type: entityType } : {}),
      ...(entityId ? { entity_id: entityId } : {}),
    },
    orderBy: { checked_at: 'desc' },
    take: 50,
  });
  });
}

/**
 * Get a specific accessibility compliance record
 */
export async function getAccessibilityCompliance(id: number) {
  // Module 52 — public by-id accessibility-compliance detail (id is the credential).
  return withTenantContext(accessibilityCompliancePlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.accessibilityCompliance.findUnique({
    where: { id },
  });
  });
}

/**
 * Update an accessibility compliance record
 */
export async function updateAccessibilityCompliance(
  id: number,
  input: {
    entityType?: string;
    entityId?: number;
    wcagVersion?: string;
    level?: string;
    status?: string;
    issues?: Array<Record<string, unknown>>;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('accessibilityCompliance.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.entityType !== undefined) data.entity_type = input.entityType;
  if (input.entityId !== undefined) data.entity_id = input.entityId;
  if (input.wcagVersion !== undefined) data.wcag_version = input.wcagVersion;
  if (input.level !== undefined) data.level = input.level;
  if (input.status !== undefined) data.status = input.status;
  if (input.issues !== undefined) data.issues = input.issues;

  return prisma.accessibilityCompliance.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an accessibility compliance record
 */
export async function deleteAccessibilityCompliance(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('accessibilityCompliance.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.accessibilityCompliance.delete({
    where: { id },
  });
  });}
