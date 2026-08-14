import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 28 (2026-08-12) — App-store review/rating read posture.
// App reviews + average rating are PUBLIC product-facing data on
// the app store (cross-tenant mall). By-id and by-user lookups use
// the ids as credentials. All reads run under the explicit
// SUPER_ADMIN context (constructed directly — ambient ALS always
// wins inside getServiceContext).
// ------------------------------------------------------------------
export function appReviewPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'appReview.public',
    requestId: undefined,
  };
}

// ============================================================
// App Review Module
// ============================================================

/**
 * Create a new App Review
 */
export async function createAppReview(input: {
  appId: number;
  userId: number;
  rating: number;
  review?: string;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appReview.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.appReview.create({
    data: withTenantId({
      app_id: input.appId,
      user_id: input.userId,
      rating: input.rating,
      review: input.review,
    }),
  });
  });}

/**
 * List all App Reviews
 */
export async function listAppReviews(appId?: number, userId?: number, rating?: number) {
  // Module 28 — public app-store reviews span the mall.
  return withTenantContext(appReviewPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.appReview.findMany({
      where: {
        app_id: appId,
        user_id: userId,
        rating: rating,
      },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
  });
}

/**
 * Get a specific App Review
 */
export async function getAppReview(id: number) {
  // Module 28 — by-id lookup (id is the credential).
  return withTenantContext(appReviewPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.appReview.findUnique({
      where: { id },
    });
  });
}

/**
 * Get App Review by app_id and user_id
 */
export async function getAppReviewByUser(appId: number, userId: number) {
  // Module 28 — by-app+user lookup (ids are the credential).
  return withTenantContext(appReviewPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.appReview.findFirst({
      where: {
        app_id: appId,
        user_id: userId,
      },
    });
  });
}

/**
 * Update an App Review
 */
export async function updateAppReview(
  id: number,
  input: {
    rating?: number;
    review?: string;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appReview.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.rating !== undefined) data.rating = input.rating;
  if (input.review !== undefined) data.review = input.review;

  return prisma.appReview.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an App Review
 */
export async function deleteAppReview(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appReview.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.appReview.delete({
    where: { id },
  });
  });}

/**
 * Get average rating for an app
 */
export async function getAverageRating(appId: number) {
  // Module 28 — public app-store average spans every tenant's reviews.
  return withTenantContext(appReviewPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const result = await prisma.appReview.aggregate({
      where: { app_id: appId },
      _avg: { rating: true },
      _count: { _all: true },
    });
    return {
      average: result._avg.rating || 0,
      count: result._count._all || 0,
    };
  });
}
