import { PrismaClient } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';

const prisma = new PrismaClient();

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
  return prisma.appReview.findMany({
    where: {
      app_id: appId,
      user_id: userId,
      rating: rating,
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific App Review
 */
export async function getAppReview(id: number) {
  return prisma.appReview.findUnique({
    where: { id },
  });
}

/**
 * Get App Review by app_id and user_id
 */
export async function getAppReviewByUser(appId: number, userId: number) {
  return prisma.appReview.findFirst({
    where: {
      app_id: appId,
      user_id: userId,
    },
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
  const result = await prisma.appReview.aggregate({
    where: { app_id: appId },
    _avg: { rating: true },
    _count: { _all: true },
  });
  return {
    average: result._avg.rating || 0,
    count: result._count._all || 0,
  };
}
