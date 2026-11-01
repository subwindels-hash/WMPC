import { PrismaClient } from '@prisma/client';
import { scheduleWebsiteContentSync } from './websiteContentIndex.service.js';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 7 — Content moderation queue (Step 75)
// Aggregates flagged/hideable content across existing surfaces (reviews +
// chat messages) into a single admin review queue. Reuses the moderation
// fields already on those tables — no new moderation store.
// ============================================================

export async function moderationQueue() {
  const [flaggedReviews, hiddenReviews, flaggedMessages, hiddenMessages] = await withTenantContext(resolveAdminReadContext(), (tx) =>
    Promise.all([
      tx.review.findMany({
        where: { status: { in: ['PENDING', 'REJECTED', 'HIDDEN'] } },
        include: { product: { select: { id: true, name: true } }, user: { select: { id: true, first_name: true, last_name: true } } },
        orderBy: { created_at: 'desc' },
        take: 100,
      }),
      tx.review.count({ where: { status: { in: ['PENDING', 'REJECTED', 'HIDDEN'] } } }),
      tx.chatMessage.findMany({
        where: { moderation_status: { in: ['FLAGGED', 'HIDDEN'] } },
        include: { sender: { select: { id: true, first_name: true, last_name: true } } },
        orderBy: { created_at: 'desc' },
        take: 100,
      }),
      tx.chatMessage.count({ where: { moderation_status: { in: ['FLAGGED', 'HIDDEN'] } } }),
    ]),
  );

  return {
    summary: { flaggedReviews: hiddenReviews, flaggedMessages: hiddenMessages },
    reviews: flaggedReviews,
    messages: flaggedMessages,
  };
}

export async function moderateReview(reviewId: number, action: 'PUBLISHED' | 'HIDDEN' | 'REJECTED') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('moderation.service'), async (dbtx) => {
  const prisma = dbtx;

  const updated = await prisma.review.update({ where: { id: reviewId }, data: { status: action } });
  // Hiding or rejecting a review changes the published rating; publishing one
  // restores it. Either way the product record must be re-synchronized.
  scheduleWebsiteContentSync({ entityType: 'PRODUCT', entityId: updated.product_id, action: 'UPSERT' });
  return updated;
  });}

export async function moderateMessage(messageId: number, action: 'CLEAN' | 'FLAGGED' | 'HIDDEN', flaggedBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('moderation.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.chatMessage.update({
    where: { id: messageId },
    data: { moderation_status: action, flagged_by: action === 'CLEAN' ? null : (flaggedBy ?? undefined) },
  });
  });}
