import { withTenantId, withTenantContext, getServiceContext, getTenantContext } from '../config/database.js';
import { PrismaClient, ProductStatus } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { catalogPlatformContext } from './storefront.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 14 Step 129 — Approval Workflow
// Draft → Pending Review → Approved → Published → Featured → Archived / Rejected
// Also supports ACTIVE (legacy) and INACTIVE. Pure state machine.
// ============================================================

export const APPROVAL_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['PENDING_REVIEW', 'ARCHIVED', 'SCHEDULED', 'ACTIVE'],
  PENDING_REVIEW: ['APPROVED', 'REJECTED', 'DRAFT'],
  APPROVED: ['PUBLISHED', 'REJECTED', 'ARCHIVED', 'SCHEDULED', 'ACTIVE'],
  PUBLISHED: ['FEATURED', 'ARCHIVED', 'ACTIVE', 'INACTIVE', 'DRAFT', 'SUSPENDED'],
  ACTIVE: ['PUBLISHED', 'FEATURED', 'ARCHIVED', 'INACTIVE', 'SUSPENDED'],
  FEATURED: ['PUBLISHED', 'ACTIVE', 'ARCHIVED', 'SUSPENDED'],
  REJECTED: ['DRAFT', 'PENDING_REVIEW'],
  INACTIVE: ['DRAFT', 'PENDING_REVIEW', 'ACTIVE', 'PUBLISHED'],
  OUT_OF_STOCK: ['ACTIVE', 'INACTIVE', 'ARCHIVED', 'SUSPENDED'],
  ARCHIVED: ['DRAFT'],
  // Product Management Engine: scheduled publication + admin suspension.
  SCHEDULED: ['ACTIVE', 'PUBLISHED', 'DRAFT', 'ARCHIVED'],
  SUSPENDED: ['DRAFT', 'ACTIVE', 'PUBLISHED', 'ARCHIVED'],
};

export function canTransitionStatus(from: string, to: string): boolean {
  if (from === to) return true;
  const allowed = APPROVAL_TRANSITIONS[from];
  if (!allowed) return false;
  return allowed.includes(to);
}

export async function transitionProductStatus(vendorId: number, productId: number, toStatus: string, actorId?: number, note?: string) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productApproval.service'), async (dbtx) => {
  const prisma = dbtx;

  const to = toStatus.toUpperCase();
  if (!Object.values(ProductStatus).includes(to as ProductStatus)) throw createError(400, 'INVALID_STATUS', `Invalid status ${to}`);
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  const from = product.status;
  const { needsReview } = await import('./mobility.service.js');
  if (await needsReview(prisma, productId, from, to)) throw createError(409, 'REVIEW_REQUIRED', 'This listing must be approved by the marketplace first');
  if (!canTransitionStatus(from, to)) throw createError(400, 'INVALID_TRANSITION', `Cannot transition ${from} → ${to}`);
  const [updated, _history] = await Promise.all([
    prisma.product.update({ where: { id: productId }, data: { status: to as ProductStatus } }),
    prisma.productStatusHistory.create({
      data: withTenantId({ product_id: productId, from_status: from, to_status: to as ProductStatus, changed_by: actorId, note }),
    }),
  ]);
  return updated;
  });}

export async function adminApprove(productId: number, adminId: number, approve: boolean, note?: string) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productApproval.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
  const from = product.status;
  const to = approve ? 'APPROVED' : 'REJECTED';
  if (!canTransitionStatus(from, to)) throw createError(400, 'INVALID_TRANSITION', `Cannot transition ${from} → ${to}`);
  const [updated, _history] = await Promise.all([
    prisma.product.update({ where: { id: productId }, data: { status: to as ProductStatus } }),
    prisma.productStatusHistory.create({ data: withTenantId({ product_id: productId, from_status: from, to_status: to as ProductStatus, changed_by: adminId, note }) }),
  ]);
  return updated;
  });}

export async function statusHistory(productId: number) {
  return withTenantContext(catalogPlatformContext(), (tx) =>
    tx.productStatusHistory.findMany({ where: { product_id: productId }, orderBy: { created_at: 'desc' } }),
  );
}

export async function pendingReviewList() {
  const reqCtx = getTenantContext();
  const ctx = reqCtx && reqCtx.tenantId != null ? reqCtx : catalogPlatformContext();
  return withTenantContext(ctx, (tx) =>
    tx.product.findMany({
      where: { status: 'PENDING_REVIEW' },
      orderBy: { updated_at: 'asc' },
      take: 100,
      include: { vendor: { select: { id: true, first_name: true, last_name: true } } },
    }),
  );
}
