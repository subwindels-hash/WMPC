import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 7 — Blog & content system (Step 80)
// Rich-text posts, categories/tags, SEO, featured. Precursor to the Step 142
// Enterprise CMS & Experience Builder.
// ============================================================

// ------------------------------------------------------------------
// Module 32 (2026-08-12) — Blog / CMS / Page Builder read posture.
// Categories / published posts / by-slug detail are a PUBLIC marketplace
// surface (GET /blog/* has no auth). Post-FORCE an unscoped (or
// tenant-ambient) read empties the blog. getPost was phase-4 wrapped
// with getServiceContext because it also increments views — that ambient
// GUC hid other tenants' posts; it now runs under blogPlatformContext
// (SUPER_ADMIN, constructed directly). Slug uniqueness spans the mall
// (blog_posts.slug is globally unique); nested uniqueSlug from createPost
// reuses the outer tenant tx (no new SET LOCAL).
// ------------------------------------------------------------------
export function blogPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'blog.public',
    requestId: undefined,
  };
}

function slugify(input: string): string {
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 100);
}

async function uniqueSlug(title: string): Promise<string> {
  const base = slugify(title) || 'post';
  let slug = base;
  let i = 1;
  // Module 32 — slug uniqueness spans the mall. Nested calls from
  // createPost reuse the outer tenant tx (no new GUC).
  return withTenantContext(blogPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    while (await prisma.blogPost.findUnique({ where: { slug } })) slug = `${base}-${i++}`;
    return slug;
  });
}

export async function listCategories() {
  // Module 32 — public category rail spans the mall.
  return withTenantContext(blogPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.blogCategory.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { posts: true } } } });
  });
}

export async function createCategory(name: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(blogPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const slug = slugify(name) || `cat-${Date.now()}`;
  return prisma.blogCategory.create({ data: withTenantId({ name, slug }) });
  });}

export async function listPosts(opts: { publishedOnly?: boolean; categoryId?: number; page?: number; limit?: number; q?: string } = {}) {
  const { page, limit, skip } = getPagination(opts);
  const where: Record<string, unknown> = {};
  if (opts.publishedOnly) where.status = 'PUBLISHED';
  if (opts.categoryId) where.category_id = opts.categoryId;
  if (opts.q) where.OR = [{ title: { contains: opts.q, mode: 'insensitive' } }, { body: { contains: opts.q, mode: 'insensitive' } }];
  // Module 32 — public blog listing spans the mall.
  return withTenantContext(blogPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const [items, total] = await Promise.all([
      prisma.blogPost.findMany({
        where,
        include: {
          author: { select: { id: true, first_name: true, last_name: true } },
          category: { select: { id: true, name: true, slug: true } },
        },
        orderBy: [{ is_featured: 'desc' }, { created_at: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.blogPost.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

export async function getPost(slug: string, includeDraft = false) {
  // Module 32 — by-slug public post page (slug is the credential).
  // View increment stays inside the same platform tx (best-effort).
  return withTenantContext(blogPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const post = await prisma.blogPost.findUnique({
      where: { slug },
      include: {
        author: { select: { id: true, first_name: true, last_name: true } },
        category: { select: { id: true, name: true, slug: true } },
      },
    });
    if (!post) throw createError(404, 'NOT_FOUND', 'Post not found');
    if (!includeDraft && post.status !== 'PUBLISHED') throw createError(404, 'NOT_FOUND', 'Post not found');
    // best-effort view increment
    prisma.blogPost.update({ where: { id: post.id }, data: { views: { increment: 1 } } }).catch(() => undefined);
    return post;
  });
}

// Admin-console writes run under the platform context like the reads:
// under the ambient service context a header-less tenant-bound admin
// stamped a NULL tenant_id and blog_posts RLS rejected every create
// (verified on a live embedded-PG staging stack).
export async function createPost(
  authorId: number,
  input: { title: string; body: string; excerpt?: string; categoryId?: number; tags?: string[]; coverImageUrl?: string; status?: string; isFeatured?: boolean; seoTitle?: string; seoDescription?: string }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(blogPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  if (!input.title.trim() || !input.body.trim()) throw createError(400, 'INVALID_INPUT', 'Title and body are required');
  return prisma.blogPost.create({
    data: withTenantId({
      author_id: authorId,
      category_id: input.categoryId,
      title: input.title.trim(),
      slug: await uniqueSlug(input.title),
      excerpt: input.excerpt,
      body: input.body,
      tags: input.tags ?? [],
      cover_image_url: input.coverImageUrl,
      status: (input.status as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED') ?? 'DRAFT',
      is_featured: input.isFeatured ?? false,
      seo_title: input.seoTitle,
      seo_description: input.seoDescription,
    }),
  });
  });}

/** Editable post fields: camelCase API input → snake_case DB column. Pure (unit-tested). */
const POST_UPDATE_MAP: Record<string, string> = {
  title: 'title',
  body: 'body',
  excerpt: 'excerpt',
  categoryId: 'category_id',
  tags: 'tags',
  coverImageUrl: 'cover_image_url',
  status: 'status',
  isFeatured: 'is_featured',
  seoTitle: 'seo_title',
  seoDescription: 'seo_description',
};

/**
 * Whitelist + rename an edit payload for `prisma.blogPost.update`.
 * Unknown keys are dropped (never forwarded to the DB); undefined values are
 * skipped so callers can spread optional input safely. Pure (unit-tested).
 */
export function mapPostUpdate(input: Record<string, unknown>): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (key in POST_UPDATE_MAP && value !== undefined) patch[POST_UPDATE_MAP[key]] = value;
  }
  return patch;
}

export async function updatePost(slug: string, authorId: number, roleName: string, data: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(blogPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const post = await prisma.blogPost.findUnique({ where: { slug } });
  if (!post) throw createError(404, 'NOT_FOUND', 'Post not found');
  if (roleName !== 'ADMIN' && roleName !== 'SUPER_ADMIN' && post.author_id !== authorId) {
    throw createError(403, 'FORBIDDEN', 'You can only edit your own posts');
  }
  const patch = mapPostUpdate(data);
  if (Object.keys(patch).length === 0) {
    throw createError(400, 'INVALID_INPUT', 'No editable fields provided');
  }
  return prisma.blogPost.update({ where: { slug }, data: patch });
  });}
