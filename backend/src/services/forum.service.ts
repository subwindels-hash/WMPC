import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { notifyWebsiteContentChanged, scheduleWebsiteContentSync } from './websiteContentIndex.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 5 — Community forum (Step 44)
// Lightweight marketplace forum (categories/topics/posts). The Session 18
// Enterprise Community & Collaboration Platform (Step 168) extends — not
// replaces — this forum (moderation roles, badges, reputation, AI assistant).
// ============================================================

// ------------------------------------------------------------------
// Module 31 (2026-08-12) — Forum / Community discussions read posture.
// Categories / topics / posts are a PUBLIC marketplace surface (any
// tenant's discussion must show on GET /forum/*). By-id ownership
// checks (assertTopicAuthor / assertPostAuthor) use the topic/post id
// as the credential. Slug uniqueness spans the mall
// (@@unique([category_id, slug])) — uniqueTopicSlug is platform-scoped;
// nested calls from createTopic reuse the outer tenant tx (no new SET
// LOCAL). There is no "my topics" list — user-owned forum reads are
// not a surface. communityPlatform.service writers stay ambient.
// ------------------------------------------------------------------
export function forumPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'forum.public',
    requestId: undefined,
  };
}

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
  // Module 31 — slug uniqueness spans the mall. Nested calls from
  // createTopic reuse the outer tenant tx (no new GUC).
  return withTenantContext(forumPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    while (await prisma.forumTopic.findUnique({ where: { category_id_slug: { category_id: categoryId, slug } } })) {
      slug = `${base}-${i++}`;
    }
    return slug;
  });
}

// ---- Categories (read public; write admin/super-admin) ----

export async function listCategories() {
  // Module 31 — public category rail spans the mall.
  return withTenantContext(forumPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.forumCategory.findMany({
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { topics: true } } },
    });
  });
}

export async function createCategory(name: string, description?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('forum.service'), async (dbtx) => {
  const prisma = dbtx;

  const slug = slugify(name) || `cat-${Date.now()}`;
  return prisma.forumCategory.create({ data: withTenantId({ name, slug, description }) });
  }).then(async (cat) => {
    if (cat?.id) await notifyWebsiteContentChanged({ entityType: 'FORUM_CATEGORY', entityId: cat.id, action: 'UPSERT', tenantId: cat.tenant_id ?? null });
    return cat;
  });}

// ---- Topics ----

export async function listTopics(categoryId: number | undefined, page = 1, limit = 20) {
  const { skip } = getPagination({ page, limit });
  const where = categoryId ? { category_id: categoryId } : {};
  // Module 31 — public topic listing spans the mall.
  return withTenantContext(forumPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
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
  });
}

export async function getTopic(topicId: number) {
  // Module 31 — by-id topic page (topic id is the credential).
  return withTenantContext(forumPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const topic = await prisma.forumTopic.findUnique({
      where: { id: topicId },
      include: {
        author: { select: { id: true, first_name: true, last_name: true } },
        category: { select: { id: true, name: true, slug: true } },
      },
    });
    if (!topic) throw createError(404, 'TOPIC_NOT_FOUND', 'Topic not found');
    return topic;
  });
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
    data: withTenantId({
      category_id: input.categoryId,
      author_id: authorId,
      title: input.title.trim(),
      slug,
      body: input.body.trim(),
    }),
    include: { category: { select: { id: true, name: true, slug: true } } },
  });
  }).then(async (topic) => {
    if (topic?.id) await notifyWebsiteContentChanged({ entityType: 'FORUM_TOPIC', entityId: topic.id, action: 'UPSERT', tenantId: topic.tenant_id ?? null });
    return topic;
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
  // Module 31 — public reply listing (topic id is the credential).
  return withTenantContext(forumPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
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
  });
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
    data: withTenantId({ topic_id: topicId, author_id: authorId, body: body.trim() }),
    include: { author: { select: { id: true, first_name: true, last_name: true } } },
  });
  await prisma.forumTopic.update({
    where: { id: topicId },
    data: { reply_count: { increment: 1 } },
  });
  // The discussion's knowledge record carries recent reply text, so a new reply
  // changes it. Deferred to the next macrotask so this transaction has committed.
  scheduleWebsiteContentSync({ entityType: 'FORUM_TOPIC', entityId: topicId, action: 'UPSERT' });
  return post;
  });}

// ---- Ownership helpers ----

export async function assertTopicAuthor(topicId: number, userId: number, roleName: string): Promise<void> {
  if (roleName === 'ADMIN' || roleName === 'SUPER_ADMIN') return;
  // Module 31 — by-id ownership check (topic id is the credential).
  const topic = await withTenantContext(forumPlatformContext(), async (dbtx) =>
    dbtx.forumTopic.findUnique({ where: { id: topicId }, select: { author_id: true } }),
  );
  if (!topic || topic.author_id !== userId) {
    throw createError(403, 'FORBIDDEN', 'You can only modify your own topics');
  }
}

export async function assertPostAuthor(postId: number, userId: number, roleName: string): Promise<void> {
  if (roleName === 'ADMIN' || roleName === 'SUPER_ADMIN') return;
  // Module 31 — by-id ownership check (post id is the credential).
  const post = await withTenantContext(forumPlatformContext(), async (dbtx) =>
    dbtx.forumPost.findUnique({ where: { id: postId }, select: { author_id: true } }),
  );
  if (!post || post.author_id !== userId) {
    throw createError(403, 'FORBIDDEN', 'You can only modify your own posts');
  }
}
