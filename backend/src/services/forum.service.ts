import { PrismaClient } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';

const prisma = new PrismaClient();

// ============================================================
// Session 5 — Community forum (Step 44)
// Lightweight marketplace forum (categories/topics/posts). The Session 18
// Enterprise Community & Collaboration Platform (Step 168) extends — not
// replaces — this forum (moderation roles, badges, reputation, AI assistant).
// ============================================================

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
}

async function uniqueTopicSlug(categoryId: number, title: string): Promise<string> {
  const base = slugify(title) || 'topic';
  let slug = base;
  let i = 1;
  while (await prisma.forumTopic.findUnique({ where: { category_id_slug: { category_id: categoryId, slug } } })) {
    slug = `${base}-${i++}`;
  }
  return slug;
}

// ---- Categories (read public; write admin/super-admin) ----

export async function listCategories() {
  return prisma.forumCategory.findMany({
    orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
    include: { _count: { select: { topics: true } } },
  });
}

export async function createCategory(name: string, description?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('forum.service'), async (dbtx) => {
  const prisma = dbtx;

  const slug = slugify(name) || `cat-${Date.now()}`;
  return prisma.forumCategory.create({ data: { name, slug, description } });
  });}

// ---- Topics ----

export async function listTopics(categoryId: number | undefined, page = 1, limit = 20) {
  const { skip } = getPagination({ page, limit });
  const where = categoryId ? { category_id: categoryId } : {};
  const [items, total] = await Promise.all([
    prisma.forumTopic.findMany({
      where,
      include: {
        author: { select: { id: true, first_name: true, last_name: true } },
        category: { select: { id: true, name: true, slug: true } },
      },
      orderBy: [{ is_pinned: 'desc' }, { updated_at: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.forumTopic.count({ where }),
  ]);
  return { items, meta: paginationMeta(page, limit, total) };
}

export async function getTopic(topicId: number) {
  const topic = await prisma.forumTopic.findUnique({
    where: { id: topicId },
    include: {
      author: { select: { id: true, first_name: true, last_name: true } },
      category: { select: { id: true, name: true, slug: true } },
    },
  });
  if (!topic) throw createError(404, 'TOPIC_NOT_FOUND', 'Topic not found');
  return topic;
}

export async function createTopic(authorId: number, input: { categoryId: number; title: string; body: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('forum.service'), async (dbtx) => {
  const prisma = dbtx;

  const category = await prisma.forumCategory.findUnique({ where: { id: input.categoryId } });
  if (!category) throw createError(400, 'CATEGORY_NOT_FOUND', 'Forum category not found');
  if (!input.title.trim() || !input.body.trim()) {
    throw createError(400, 'INVALID_INPUT', 'Title and body are required');
  }
  const slug = await uniqueTopicSlug(input.categoryId, input.title);
  return prisma.forumTopic.create({
    data: {
      category_id: input.categoryId,
      author_id: authorId,
      title: input.title.trim(),
      slug,
      body: input.body.trim(),
    },
    include: { category: { select: { id: true, name: true, slug: true } } },
  });
  });}

/** Increment view count (best-effort). */
export async function incrementTopicViews(topicId: number): Promise<void> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('forum.service'), async (dbtx) => {
  const prisma = dbtx;

  try {
    await prisma.forumTopic.update({ where: { id: topicId }, data: { view_count: { increment: 1 } } });
  } catch {
    // ignore
  }
  });}

// ---- Posts (replies) ----

export async function listPosts(topicId: number, page = 1, limit = 50) {
  const { skip } = getPagination({ page, limit });
  const [items, total] = await Promise.all([
    prisma.forumPost.findMany({
      where: { topic_id: topicId },
      include: { author: { select: { id: true, first_name: true, last_name: true } } },
      orderBy: { created_at: 'asc' },
      skip,
      take: limit,
    }),
    prisma.forumPost.count({ where: { topic_id: topicId } }),
  ]);
  return { items, meta: paginationMeta(page, limit, total) };
}

export async function createPost(authorId: number, topicId: number, body: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('forum.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!body.trim()) throw createError(400, 'INVALID_INPUT', 'Reply body is required');
  const topic = await prisma.forumTopic.findUnique({ where: { id: topicId } });
  if (!topic) throw createError(404, 'TOPIC_NOT_FOUND', 'Topic not found');
  if (topic.is_locked) throw createError(403, 'TOPIC_LOCKED', 'This topic is locked');

  // Sequential on the tenant-scoped tx (was array-form $transaction).
  const post = await prisma.forumPost.create({
    data: { topic_id: topicId, author_id: authorId, body: body.trim() },
    include: { author: { select: { id: true, first_name: true, last_name: true } } },
  });
  await prisma.forumTopic.update({
    where: { id: topicId },
    data: { reply_count: { increment: 1 } },
  });
  return post;
  });}

// ---- Ownership helpers ----

export async function assertTopicAuthor(topicId: number, userId: number, roleName: string): Promise<void> {
  if (roleName === 'ADMIN' || roleName === 'SUPER_ADMIN') return;
  const topic = await prisma.forumTopic.findUnique({ where: { id: topicId }, select: { author_id: true } });
  if (!topic || topic.author_id !== userId) {
    throw createError(403, 'FORBIDDEN', 'You can only modify your own topics');
  }
}

export async function assertPostAuthor(postId: number, userId: number, roleName: string): Promise<void> {
  if (roleName === 'ADMIN' || roleName === 'SUPER_ADMIN') return;
  const post = await prisma.forumPost.findUnique({ where: { id: postId }, select: { author_id: true } });
  if (!post || post.author_id !== userId) {
    throw createError(403, 'FORBIDDEN', 'You can only modify your own posts');
  }
}
