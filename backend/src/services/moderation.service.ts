import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Session 7 — Content moderation queue (Step 75)
// Aggregates flagged/hideable content across existing surfaces (reviews +
// chat messages) into a single admin review queue. Reuses the moderation
// fields already on those tables — no new moderation store.
// ============================================================

export async function moderationQueue() {
  const [flaggedReviews, hiddenReviews, flaggedMessages, hiddenMessages] = await Promise.all([
    prisma.review.findMany({
      where: { status: { in: ['PENDING', 'REJECTED', 'HIDDEN'] } },
      include: { product: { select: { id: true, name: true } }, user: { select: { id: true, first_name: true, last_name: true } } },
      orderBy: { created_at: 'desc' },
      take: 100,
    }),
    prisma.review.count({ where: { status: { in: ['PENDING', 'REJECTED', 'HIDDEN'] } } }),
    prisma.chatMessage.findMany({
      where: { moderation_status: { in: ['FLAGGED', 'HIDDEN'] } },
      include: { sender: { select: { id: true, first_name: true, last_name: true } } },
      orderBy: { created_at: 'desc' },
      take: 100,
    }),
    prisma.chatMessage.count({ where: { moderation_status: { in: ['FLAGGED', 'HIDDEN'] } } }),
  ]);

  return {
    summary: { flaggedReviews: hiddenReviews, flaggedMessages: hiddenMessages },
    reviews: flaggedReviews,
    messages: flaggedMessages,
  };
}

export async function moderateReview(reviewId: number, action: 'PUBLISHED' | 'HIDDEN' | 'REJECTED') {
  return prisma.review.update({ where: { id: reviewId }, data: { status: action } });
}

export async function moderateMessage(messageId: number, action: 'CLEAN' | 'FLAGGED' | 'HIDDEN', flaggedBy?: number) {
  return prisma.chatMessage.update({
    where: { id: messageId },
    data: { moderation_status: action, flagged_by: action === 'CLEAN' ? null : (flaggedBy ?? undefined) },
  });
}
