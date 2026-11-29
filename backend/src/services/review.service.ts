import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { scheduleWebsiteContentSync } from './websiteContentIndex.service.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, ReviewStatus } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 28 (2026-08-12) — Reviews/ratings read posture.
// Product-review listing is a PUBLIC cross-tenant mall surface (any
// tenant's PUBLISHED reviews must show on the product page) —
// platform scope. listMyReviews is the USER's OWN data served to
// header-less clients (record-derived via authIdentityContext,
// module-12 doctrine). Admin moderation listing is platform-wide.
// ------------------------------------------------------------------
export function reviewPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'review.public',
    requestId: undefined,
  };
}

export function reviewUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'review.user',
    requestId: undefined,
  };
}

export async function resolveReviewUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ---- Step 12 — Review & rating system with verified-purchase validation ----

export interface CreateReviewInput {
  productId: number;
  userId: number;
  rating: number;
  title?: string;
  body?: string;
  images?: string[];
}

export async function createReview(input: CreateReviewInput) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('review.service'), async (dbtx) => {
  const prisma = dbtx;

  if (![1, 2, 3, 4, 5].includes(input.rating)) {
    throw createError(400, 'INVALID_RATING', 'Rating must be between 1 and 5');
  }

  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

  const existing = await prisma.review.findUnique({
    where: { product_id_user_id: { product_id: input.productId, user_id: input.userId } },
  });
  if (existing) throw createError(409, 'ALREADY_REVIEWED', 'You already reviewed this product');

  // Verified-purchase validation: a completed order containing this product
  const verifiedOrder = await prisma.order.findFirst({
    where: {
      customer_id: input.userId,
      status: 'COMPLETED',
      is_demo: false,
      items: { some: { product_id: input.productId } },
    },
  });

  const review = await prisma.review.create({
    data: withTenantId({
      product_id: input.productId,
      user_id: input.userId,
      order_id: verifiedOrder?.id,
      rating: input.rating,
      title: input.title,
      body: input.body,
      images: (input.images ?? []).slice(0, 5),
      is_verified_purchase: Boolean(verifiedOrder),
      status: 'PUBLISHED',
    }),
  });

  await recalculateProductRating(input.productId);
  // A new review changes the product's published rating, so the AI's record of
  // that listing must be re-synchronized rather than waiting for the sweep.
  scheduleWebsiteContentSync({ entityType: 'PRODUCT', entityId: input.productId, action: 'UPSERT' });

  await prisma.auditLog.create({
    data: withTenantId({
      user_id: input.userId,
      action_type: 'review_create',
      entity_type: 'review',
      entity_id: review.id,
      metadata: { product_id: input.productId, rating: input.rating, verified: Boolean(verifiedOrder) },
    }),
  });

  return review;
  });}

async function recalculateProductRating(productId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('review.service'), async (dbtx) => {
  const prisma = dbtx;

  const agg = await prisma.review.aggregate({
    where: { product_id: productId, status: 'PUBLISHED', is_demo: false },
    _avg: { rating: true },
    _count: { rating: true },
  });
  await prisma.product.update({
    where: { id: productId },
    data: {
      average_rating: agg._avg.rating ?? 0,
      rating_count: agg._count.rating,
    },
  });
  });}

export const REVIEW_SORTS = ['relevant', 'recent', 'helpful', 'highest', 'lowest'] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];

/**
 * Sort/filter options for the public review list. Unknown values are rejected
 * (400) rather than silently ignored, so a bookmarked filter never shows a
 * list the customer did not ask for.
 */
export function reviewListOptions(query: { sort?: unknown; rating?: unknown; verified?: unknown; withPhotos?: unknown }): {
  sort: ReviewSort;
  rating: number | null;
  verifiedOnly: boolean;
  withPhotosOnly: boolean;
  orderBy: Array<Record<string, 'asc' | 'desc'>>;
} {
  const sort = (query.sort === undefined || query.sort === '' ? 'relevant' : String(query.sort)) as ReviewSort;
  if (!REVIEW_SORTS.includes(sort)) throw createError(400, 'INVALID_REVIEW_SORT', 'Unknown review sort order');
  let rating: number | null = null;
  if (query.rating !== undefined && query.rating !== '' && query.rating !== 'all') {
    const parsed = Number(query.rating);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) throw createError(400, 'INVALID_REVIEW_RATING', 'Rating filter must be 1 to 5');
    rating = parsed;
  }
  if (query.verified !== undefined && !['true', 'false', '1', '0', ''].includes(String(query.verified))) {
    throw createError(400, 'INVALID_REVIEW_FILTER', 'Verified filter must be true or false');
  }
  if (query.withPhotos !== undefined && !['true', 'false', '1', '0', ''].includes(String(query.withPhotos))) {
    throw createError(400, 'INVALID_REVIEW_FILTER', 'withPhotos filter must be true or false');
  }
  const verifiedOnly = ['true', '1'].includes(String(query.verified));
  const withPhotosOnly = ['true', '1'].includes(String(query.withPhotos));
  const orderByBySort: Record<ReviewSort, Array<Record<string, 'asc' | 'desc'>>> = {
    relevant: [{ is_verified_purchase: 'desc' }, { created_at: 'desc' }],
    recent: [{ created_at: 'desc' }],
    helpful: [{ helpful_count: 'desc' }, { created_at: 'desc' }],
    highest: [{ rating: 'desc' }, { created_at: 'desc' }],
    lowest: [{ rating: 'asc' }, { created_at: 'desc' }],
  };
  const orderBy = orderByBySort[sort];
  return { sort, rating, verifiedOnly, withPhotosOnly, orderBy };
}

export async function listProductReviews(
  productId: number,
  query: { page?: number; limit?: number; sort?: unknown; rating?: unknown; verified?: unknown; withPhotos?: unknown },
) {
  const { page, limit, skip } = getPagination(query);
  const options = reviewListOptions(query);
  // Module 28 — public product-page reviews span the mall.
  return withTenantContext(reviewPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const base = { product_id: productId, status: 'PUBLISHED' as ReviewStatus };
    // The distribution always describes every published review, whatever the list is filtered to.
    const distribution = await prisma.review.groupBy({ by: ['rating', 'is_demo'], where: base, _count: { _all: true } });
    const where = {
      ...base,
      ...(options.rating !== null ? { rating: options.rating } : {}),
      ...(options.verifiedOnly ? { is_verified_purchase: true } : {}),
      ...(options.withPhotosOnly ? { images: { isEmpty: false } } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.review.findMany({
        where,
        include: { user: { select: { id: true, first_name: true, last_name: true, avatar_url: true } } },
        orderBy: options.orderBy,
        skip,
        take: limit,
      }),
      prisma.review.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total), distribution: distribution.map(d => ({ rating: d.rating, is_demo: d.is_demo, count: d._count._all })) };
  });
}

export async function listMyReviews(userId: number) {
  // Module 28 — the user's OWN reviews under the user's OWN tenant.
  return withTenantContext(reviewUserContext(await resolveReviewUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.review.findMany({
      where: { user_id: userId },
      include: { product: { select: { id: true, name: true, images: true } } },
      orderBy: { created_at: 'desc' },
    });
  });
}

export async function updateReview(reviewId: number, userId: number, data: { rating?: number; title?: string; body?: string; images?: string[] }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('review.service'), async (dbtx) => {
  const prisma = dbtx;

  const review = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!review) throw createError(404, 'NOT_FOUND', 'Review not found');
  if (review.user_id !== userId) throw createError(403, 'FORBIDDEN', 'You can only edit your own reviews');
  if (data.rating !== undefined && ![1, 2, 3, 4, 5].includes(data.rating)) {
    throw createError(400, 'INVALID_RATING', 'Rating must be between 1 and 5');
  }
  const updated = await prisma.review.update({
    where: { id: reviewId },
    data: {
      ...(data.rating !== undefined ? { rating: data.rating } : {}),
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.body !== undefined ? { body: data.body } : {}),
      ...(data.images !== undefined ? { images: data.images.slice(0, 5) } : {}),
    },
  });
  await recalculateProductRating(review.product_id);
  scheduleWebsiteContentSync({ entityType: 'PRODUCT', entityId: review.product_id, action: 'UPSERT' });
  return updated;
  });}

export async function deleteReview(reviewId: number, userId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('review.service'), async (dbtx) => {
  const prisma = dbtx;

  const review = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!review) throw createError(404, 'NOT_FOUND', 'Review not found');
  if (review.user_id !== userId) throw createError(403, 'FORBIDDEN', 'You can only delete your own reviews');
  await prisma.review.delete({ where: { id: reviewId } });
  await recalculateProductRating(review.product_id);
  return { deleted: true };
  });}

// ---- Vendor reply ----

export async function replyToReview(reviewId: number, vendorId: number, reply: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('review.service'), async (dbtx) => {
  const prisma = dbtx;

  const review = await prisma.review.findUnique({
    where: { id: reviewId },
    include: { product: true },
  });
  if (!review) throw createError(404, 'NOT_FOUND', 'Review not found');
  if (review.product.vendor_id !== vendorId) {
    throw createError(403, 'FORBIDDEN', 'You can only reply to reviews on your own products');
  }
  return prisma.review.update({
    where: { id: reviewId },
    data: { vendor_reply: reply, vendor_replied_at: new Date() },
  });
  });}

// ---- Helpful votes ----

export async function toggleHelpful(reviewId: number, userId: number, isHelpful = true) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('review.service'), async (dbtx) => {
  const prisma = dbtx;

  const review = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!review) throw createError(404, 'NOT_FOUND', 'Review not found');

  const existing = await prisma.reviewHelpful.findUnique({
    where: { review_id_user_id: { review_id: reviewId, user_id: userId } },
  });

  if (existing) {
    await prisma.reviewHelpful.delete({ where: { id: existing.id } });
    await prisma.review.update({
      where: { id: reviewId },
      data: { helpful_count: { decrement: existing.is_helpful ? 1 : 0 } },
    });
    return { helpful: false };
  }

  await prisma.reviewHelpful.create({
    data: withTenantId({ review_id: reviewId, user_id: userId, is_helpful: isHelpful }),
  });
  await prisma.review.update({
    where: { id: reviewId },
    data: { helpful_count: { increment: isHelpful ? 1 : 0 } },
  });
  return { helpful: isHelpful };
  });}

// ---- Admin moderation ----

export async function adminListReviews(query: { page?: number; limit?: number; status?: ReviewStatus; productId?: number }) {
  const { page, limit, skip } = getPagination(query);
  // Module 28 — admin moderation console is platform-wide.
  return withTenantContext(reviewPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;
    if (query.productId) where.product_id = query.productId;

    const [items, total] = await Promise.all([
      prisma.review.findMany({
        where,
        include: {
          user: { select: { id: true, email: true, first_name: true, last_name: true } },
          product: { select: { id: true, name: true } },
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.review.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

export async function adminSetReviewStatus(reviewId: number, status: ReviewStatus) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('review.service'), async (dbtx) => {
  const prisma = dbtx;

  const review = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!review) throw createError(404, 'NOT_FOUND', 'Review not found');
  const updated = await prisma.review.update({ where: { id: reviewId }, data: { status } });
  await recalculateProductRating(review.product_id);
  return updated;
  });}
