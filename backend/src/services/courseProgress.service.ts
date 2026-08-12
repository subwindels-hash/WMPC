import { PrismaClient } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// Session 9 — Lightweight course progress tracker (Step 103/110 precursor).
// The full Hosted Courses engine (lessons/chapters/quizzes) is Step 129 (S14);
// this tracks a single progress % + completion flag that Step 129 extends.

export function clampProgress(pct: number): number {
  if (!Number.isFinite(pct)) return 0;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

export async function upsertProgress(userId: number, digitalProductId: number, pct: number, lastPosition?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('courseProgress.service'), async (dbtx) => {
  const prisma = dbtx;

  const access = await prisma.digitalAccess.findUnique({
    where: { user_id_digital_product_id: { user_id: userId, digital_product_id: digitalProductId } },
  });
  if (!access) throw createError(403, 'NO_ACCESS', 'Purchase the course to track progress');
  const progress = clampProgress(pct);
  return prisma.digitalCourseProgress.upsert({
    where: { user_id_digital_product_id: { user_id: userId, digital_product_id: digitalProductId } },
    update: { progress_pct: progress, completed: progress >= 100, ...(lastPosition !== undefined ? { last_position: lastPosition } : {}) },
    create: { user_id: userId, digital_product_id: digitalProductId, progress_pct: progress, completed: progress >= 100, last_position: lastPosition },
  });
  });}

export async function getProgress(userId: number, digitalProductId: number) {
  return prisma.digitalCourseProgress.findUnique({ where: { user_id_digital_product_id: { user_id: userId, digital_product_id: digitalProductId } } });
}
