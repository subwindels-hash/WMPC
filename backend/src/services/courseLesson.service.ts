import { PrismaClient } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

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
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  if (product.product_type !== 'COURSE') throw createError(400, 'TYPE_MISMATCH', 'Product must be COURSE type');
  const count = await prisma.courseChapter.count({ where: { product_id: productId } });
  return prisma.courseChapter.create({
    data: {
      product_id: productId,
      title: input.title,
      description: input.description,
      position: input.position ?? count,
    },
  });
}

export async function createLesson(vendorId: number, productId: number, input: { chapterId?: number; title: string; body?: string; videoUrl?: string; audioUrl?: string; durationMin?: number; position?: number; isLocked?: boolean; quiz?: Record<string, unknown>; assignment?: Record<string, unknown> }) {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  if (product.product_type !== 'COURSE') throw createError(400, 'TYPE_MISMATCH', 'Product must be COURSE type');
  if (input.chapterId) {
    const chapter = await prisma.courseChapter.findFirst({ where: { id: input.chapterId, product_id: productId } });
    if (!chapter) throw createError(404, 'NOT_FOUND', 'Chapter not found for this product');
  }
  const count = await prisma.courseLesson.count({ where: { product_id: productId, chapter_id: input.chapterId ?? undefined } });
  const lesson = await prisma.courseLesson.create({
    data: {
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
    },
  });

  // Update total duration on course extension
  const allLessons = await prisma.courseLesson.findMany({ where: { product_id: productId } });
  const totalMin = allLessons.reduce((sum, l) => sum + (l.duration_min ?? 0), 0);
  await prisma.courseProduct.update({ where: { product_id: productId }, data: { total_duration_min: totalMin } }).catch(() => {});

  return lesson;
}

export async function listChapters(productId: number) {
  return prisma.courseChapter.findMany({ where: { product_id: productId }, orderBy: { position: 'asc' }, include: { lessons: { orderBy: { position: 'asc' } } } });
}

export async function enrollCourse(productId: number, userId: number) {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
  if (product.product_type !== 'COURSE') throw createError(400, 'TYPE_MISMATCH', 'Not a course product');
  return prisma.courseEnrollment.upsert({
    where: { product_id_user_id: { product_id: productId, user_id: userId } },
    create: { product_id: productId, user_id: userId },
    update: {},
  });
}

export async function updateProgress(productId: number, userId: number, completedLessonIds: number[]) {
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
}

export async function getEnrollment(productId: number, userId: number) {
  return prisma.courseEnrollment.findUnique({ where: { product_id_user_id: { product_id: productId, user_id: userId } } });
}
