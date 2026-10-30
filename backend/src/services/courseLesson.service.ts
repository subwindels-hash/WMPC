import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 34 (2026-08-12) — Hosted courses read posture.
// listChapters is a PUBLIC by-product-id mall preview (content
// stripped unless includeContent). hasCourseAccess + getEnrollment
// are the USER's OWN access/orders/enrollment served to header-less
// clients (record-derived via authIdentityContext, module-12
// doctrine). Nested hasCourseAccess from enrollCourse reuses the
// outer tenant tx (no new SET LOCAL).
// ------------------------------------------------------------------
export function coursePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'course.public',
    requestId: undefined,
  };
}

export function courseUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'course.user',
    requestId: undefined,
  };
}

export async function resolveCourseUserTenant(userId: number): Promise<number | null> {
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ============================================================
// Session 14 Step 129 — Hosted Courses & Learning (deep)
// Video/audio lessons, chapters, quizzes, assignments, progress tracking,
// student dashboard, certificates (reuses Step 167 certification logic),
// lesson locking, AI tutor (reuses Step 181 AI Agent OS).
// Pure helpers for progress & ordering.
// ============================================================

export function courseProgressPct(completedLessons: number, totalLessons: number): number {
  if (totalLessons === 0) return 0;
  return Math.min(100, Math.round((completedLessons / totalLessons) * 100));
}

export function nextLessonPosition(lessons: Array<{ position: number }>): number {
  if (lessons.length === 0) return 0;
  return Math.max(...lessons.map(l => l.position)) + 1;
}

export function canAccessLesson(enrolled: boolean, lessonLocked: boolean, previousCompleted: boolean): boolean {
  if (!enrolled) return false;
  if (!lessonLocked) return true;
  return previousCompleted;
}

export async function createChapter(vendorId: number, productId: number, input: { title: string; description?: string; position?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('courseLesson.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  if (product.product_type !== 'COURSE') throw createError(400, 'TYPE_MISMATCH', 'Product must be COURSE type');
  const count = await prisma.courseChapter.count({ where: { product_id: productId } });
  return prisma.courseChapter.create({
    data: withTenantId({
      product_id: productId,
      title: input.title,
      description: input.description,
      position: input.position ?? count,
    }),
  });
  });}

export async function createLesson(vendorId: number, productId: number, input: { chapterId?: number; title: string; body?: string; videoUrl?: string; audioUrl?: string; durationMin?: number; position?: number; isLocked?: boolean; quiz?: Record<string, unknown>; assignment?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('courseLesson.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  if (product.product_type !== 'COURSE') throw createError(400, 'TYPE_MISMATCH', 'Product must be COURSE type');
  if (input.chapterId) {
    const chapter = await prisma.courseChapter.findFirst({ where: { id: input.chapterId, product_id: productId } });
    if (!chapter) throw createError(404, 'NOT_FOUND', 'Chapter not found for this product');
  }
  const count = await prisma.courseLesson.count({ where: { product_id: productId, chapter_id: input.chapterId ?? undefined } });
  const lesson = await prisma.courseLesson.create({
    data: withTenantId({
      product_id: productId,
      chapter_id: input.chapterId,
      title: input.title,
      body: input.body,
      video_url: input.videoUrl,
      audio_url: input.audioUrl,
      duration_min: input.durationMin ?? 0,
      position: input.position ?? count,
      is_locked: input.isLocked ?? false,
      quiz: input.quiz as any,
      assignment: input.assignment as any,
    }),
  });

  // Update total duration on course extension
  const allLessons = await prisma.courseLesson.findMany({ where: { product_id: productId } });
  const totalMin = allLessons.reduce((sum, l) => sum + (l.duration_min ?? 0), 0);
  await prisma.courseProduct.update({ where: { product_id: productId }, data: { total_duration_min: totalMin } }).catch(() => {});

  return lesson;
  });}

/**
 * Does a user have paid access to a course? Deep Batch 2 (Session 14):
 * a digital-access grant OR a paid (non-cancelled/refunded) order for the
 * product. Previously enrollment was granted to ANY authenticated user —
 * paid course content was accessible without purchase.
 */
export async function hasCourseAccess(userId: number, productId: number): Promise<boolean> {
  // Module 34 — the user's OWN access/orders under the user's OWN tenant.
  // Nested from enrollCourse reuses the outer tenant tx (no new SET LOCAL).
  return withTenantContext(courseUserContext(await resolveCourseUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const [dpAccess, paidOrder] = await Promise.all([
      prisma.digitalAccess.findFirst({
        where: { user_id: userId, revoked: false, digital_product: { product_id: productId } },
      }),
      prisma.order.findFirst({
        where: { customer_id: userId, status: { notIn: ['CANCELLED', 'REFUNDED'] }, items: { some: { product_id: productId } } },
      }),
    ]);
    return Boolean(dpAccess || paidOrder);
  });
}

/** Whether full lesson content may be shown for a given access level. Pure (unit-tested). */
export function courseContentAllowed(hasAccess: boolean): boolean {
  return hasAccess;
}

/**
 * List chapters with their lessons. Deep Batch 2 (Session 14): the previous
 * implementation returned lesson `video_url`/`audio_url`/`body`/`quiz`/
 * `assignment` to ANY caller (the route was unauthenticated) — paid course
 * content leaked. Now: `includeContent` gates the media/quiz fields; without
 * access the caller gets a title/position/duration preview only.
 */
export async function listChapters(productId: number, opts: { includeContent?: boolean } = {}) {
  // Module 34 — public by-product-id mall preview (content stripped unless includeContent).
  return withTenantContext(coursePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const chapters = await prisma.courseChapter.findMany({
      where: { product_id: productId },
      orderBy: { position: 'asc' },
      include: { lessons: { orderBy: { position: 'asc' } } },
    });
    if (opts.includeContent) return chapters;
    return chapters.map((ch) => ({
      ...ch,
      lessons: ch.lessons.map(({ video_url, audio_url, body, quiz, assignment, ...rest }) => rest),
    }));
  });
}

export async function enrollCourse(productId: number, userId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('courseLesson.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
  if (product.product_type !== 'COURSE') throw createError(400, 'TYPE_MISMATCH', 'Not a course product');
  // Deep Batch 2 (Session 14): enrollment requires paid access — a digital
  // access grant or a paid order. Free enrollment would unlock locked lessons
  // (`canAccessLesson(enrolled=true, locked, prev)` → true).
  if (!(await hasCourseAccess(userId, productId))) {
    throw createError(403, 'COURSE_NOT_PURCHASED', 'Purchase this course to enroll');
  }
  return prisma.courseEnrollment.upsert({
    where: { product_id_user_id: { product_id: productId, user_id: userId } },
    create: withTenantId({ product_id: productId, user_id: userId }),
    update: {},
  });
  });}

export async function updateProgress(productId: number, userId: number, completedLessonIds: number[]) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('courseLesson.service'), async (dbtx) => {
  const prisma = dbtx;

  const enrollment = await prisma.courseEnrollment.findUnique({ where: { product_id_user_id: { product_id: productId, user_id: userId } } });
  if (!enrollment) throw createError(404, 'NOT_FOUND', 'Not enrolled');
  const totalLessons = await prisma.courseLesson.count({ where: { product_id: productId } });
  const pct = courseProgressPct(completedLessonIds.length, totalLessons);
  const isCompleted = pct === 100;
  return prisma.courseEnrollment.update({
    where: { product_id_user_id: { product_id: productId, user_id: userId } },
    data: {
      completed_lessons: completedLessonIds.length,
      progress_pct: pct,
      is_completed: isCompleted,
      completed_at: isCompleted ? new Date() : null,
      certificate_url: isCompleted ? `/certificates/course-${productId}-${userId}.pdf` : null,
    },
  });
  });}

export async function getEnrollment(productId: number, userId: number) {
  // Module 34 — the user's OWN enrollment under the user's OWN tenant.
  return withTenantContext(courseUserContext(await resolveCourseUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.courseEnrollment.findUnique({ where: { product_id_user_id: { product_id: productId, user_id: userId } } });
  });
}
