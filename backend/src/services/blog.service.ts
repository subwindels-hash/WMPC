import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { notifyWebsiteContentChanged } from './websiteContentIndex.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 7 — Blog & content system (Step 80)
// Rich-text posts, categories/tags, SEO, featured. Precursor to the Step 142
// Enterprise CMS & Experience Builder.
//
// Articles update (2026-10-21) — publication workflow:
//   * `published_at` is the public publication timestamp. A PUBLISHED row with
//     a FUTURE timestamp is scheduled: hidden from every public surface
//     (listing, detail, categories counts, related rails, sitemap) until then.
//   * A PUBLISHED row with a NULL timestamp is legacy data and is treated as
//     published at `created_at` (the migration backfills existing rows).
//   * Drafts and archived articles are never publicly readable, even by slug.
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

export type BlogStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface PublicationInput {
  status?: string;
  publishedAt?: string | Date | null;
}

export interface PublicationState {
  status: BlogStatus;
  published_at: Date | null;
}

export function slugify(input: string): string {
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 100);
}

/**
 * Normalize a human-entered slug. `"How to Sell on WMPC!"` becomes
 * `how-to-sell-on-wmpc`; input with no usable characters is rejected rather
 * than silently creating a `post` URL.
 */
export function normalizeSlug(input: string): string {
  const slug = slugify(input);
  if (!slug) throw createError(400, 'INVALID_INPUT', 'Slug must contain at least one letter or number');
  return slug;
}

const SAFE_STATUSES: BlogStatus[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];

function asStatus(value: string | undefined, fallback: BlogStatus): BlogStatus {
  if (value === undefined) return fallback;
  return SAFE_STATUSES.includes(value as BlogStatus) ? (value as BlogStatus) : fallback;
}

function toDate(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw createError(400, 'INVALID_INPUT', 'Publication date is not a valid date');
  return date;
}

/**
 * Decide the stored status/publication timestamp for a create or update.
 *
 * Publishing without an explicit date stamps `now` the first time, so the
 * article appears immediately and keeps its original publication date on
 * later edits. Passing a future date while PUBLISHED schedules the article.
 * Drafts and archived rows keep any historical date for the audit trail.
 */
export function resolvePublication(
  existing: { status?: string; published_at?: Date | string | null } | null | undefined,
  input: PublicationInput,
  now: Date = new Date(),
): PublicationState {
  const status = asStatus(input.status, asStatus(existing?.status, 'DRAFT'));
  let publishedAt =
    input.publishedAt !== undefined ? toDate(input.publishedAt) : toDate(existing?.published_at ?? null);
  // A PUBLISHED draft with no date is being published right now.
  if (status === 'PUBLISHED' && !publishedAt) publishedAt = now;
  return { status, published_at: publishedAt };
}

/** Public visibility rule — mirrored by `visibilityFilter` for queries. */
export function isPubliclyVisible(
  post: { status: string; published_at?: Date | string | null },
  now: Date = new Date(),
): boolean {
  if (post.status !== 'PUBLISHED') return false;
  if (!post.published_at) return true; // legacy row: published at created_at
  const published = post.published_at instanceof Date ? post.published_at : new Date(post.published_at);
  return published.getTime() <= now.getTime();
}

/**
 * Prisma filter for publicly visible posts. Composed inside `AND` by callers
 * so it can never be clobbered by a search `OR`.
 */
export function visibilityFilter(now: Date = new Date()): Prisma.BlogPostWhereInput {
  return {
    status: 'PUBLISHED',
    OR: [{ published_at: null }, { published_at: { lte: now } }],
  };
}

/** Admin status filter. SCHEDULED is derived, not a stored enum value. */
export function statusFilter(status: string | undefined, now: Date = new Date()): Prisma.BlogPostWhereInput {
  switch (status) {
    case 'DRAFT':
      return { status: 'DRAFT' };
    case 'ARCHIVED':
      return { status: 'ARCHIVED' };
    case 'SCHEDULED':
      return { status: 'PUBLISHED', published_at: { gt: now } };
    case 'PUBLISHED':
      return visibilityFilter(now);
    default:
      return {};
  }
}

/** Strip the markdown the article body uses so reading time counts words. */
export function stripMarkdown(body: string): string {
  return body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, '')
    .replace(/[*_~`]/g, '')
    .replace(/<[^>]+>/g, ' ');
}

/** Estimated reading time at 200 words/minute; never returns 0. */
export function readingMinutes(body: string): number {
  const words = stripMarkdown(body ?? '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

/**
 * Cover images are rendered into `<img src>` / OG tags on public pages.
 * Only same-origin upload paths and http(s) URLs are accepted — `javascript:`
 * and `data:` values would be a stored-XSS vector.
 */
export function safeCoverImageUrl(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return trimmed;
  } catch {
    // fall through to the error below
  }
  throw createError(400, 'INVALID_INPUT', 'Cover image must be an http(s) URL or an /uploads path');
}

function authorName(author: { first_name?: string | null; last_name?: string | null } | null | undefined): string {
  return `${author?.first_name ?? ''} ${author?.last_name ?? ''}`.trim();
}

function decorateAuthor<T extends { first_name?: string | null; last_name?: string | null } | null>(author: T) {
  if (!author) return null;
  return { ...author, name: authorName(author) || 'WMPC editorial' };
}

/**
 * Add the derived fields the public UI needs (publication date, reading time,
 * scheduled marker, display author name). The list variant drops the body so
 * a 12-card page does not ship 12 full articles; reading time is computed
 * before the body is removed.
 */
export function decoratePost<T extends Record<string, any>>(post: T, now: Date = new Date()) {
  const { body, ...rest } = post;
  const publishedAt = rest.published_at ? new Date(rest.published_at) : null;
  return {
    ...rest,
    author: decorateAuthor(rest.author ?? null),
    publication_date: rest.published_at ?? rest.created_at ?? null,
    reading_minutes: readingMinutes(typeof body === 'string' ? body : ''),
    is_scheduled: Boolean(rest.status === 'PUBLISHED' && publishedAt && publishedAt.getTime() > now.getTime()),
  };
}

/** Like `decoratePost` but preserves the body (detail/preview responses). */
export function decorateFullPost<T extends Record<string, any>>(post: T, now: Date = new Date()) {
  const publishedAt = post.published_at ? new Date(post.published_at) : null;
  return {
    ...post,
    author: decorateAuthor(post.author ?? null),
    publication_date: post.published_at ?? post.created_at ?? null,
    reading_minutes: readingMinutes(typeof post.body === 'string' ? post.body : ''),
    is_scheduled: Boolean(post.status === 'PUBLISHED' && publishedAt && publishedAt.getTime() > now.getTime()),
  };
}

const AUTHOR_SELECT = { id: true, first_name: true, last_name: true, avatar_url: true } as const;
const CATEGORY_SELECT = { id: true, name: true, slug: true } as const;

// Public list cards need the body only to compute reading time; it is stripped
// from the response by decoratePost.
const LIST_SELECT = {
  id: true,
  title: true,
  slug: true,
  excerpt: true,
  body: true,
  tags: true,
  cover_image_url: true,
  status: true,
  published_at: true,
  is_featured: true,
  seo_title: true,
  seo_description: true,
  views: true,
  created_at: true,
  updated_at: true,
  author: { select: AUTHOR_SELECT },
  category: { select: CATEGORY_SELECT },
} as const;

async function uniqueSlug(title: string): Promise<string> {
  const base = slugify(title) || 'post';
  let slug = base;
  let i = 1;
  // Module 32 — slug uniqueness spans the mall. Nested calls from
  // createPost reuse the outer tenant tx (no new GUC).
  return withTenantContext(blogPlatformContext(), async (dbtx) => {
    while (await dbtx.blogPost.findUnique({ where: { slug } })) slug = `${base}-${i++}`;
    return slug;
  });
}

async function ensureUniqueSlug(slug: string, excludeId?: number): Promise<string> {
  return withTenantContext(blogPlatformContext(), async (dbtx) => {
    const existing = await dbtx.blogPost.findUnique({ where: { slug } });
    if (existing && existing.id !== excludeId) {
      throw createError(409, 'SLUG_CONFLICT', `The slug “${slug}” is already used by another article`);
    }
    return slug;
  });
}

async function assertStaffAuthor(dbtx: Prisma.TransactionClient, authorId: number): Promise<void> {
  const user = await dbtx.user.findUnique({ where: { id: authorId }, select: { id: true, role: { select: { name: true } } } });
  if (!user) throw createError(400, 'INVALID_INPUT', 'Selected author does not exist');
  if (!['ADMIN', 'SUPER_ADMIN'].includes(user.role?.name ?? '')) {
    throw createError(400, 'INVALID_INPUT', 'Articles can only be attributed to an administrator or editor');
  }
}

export async function listCategories(now: Date = new Date()) {
  // Module 32 — public category rail spans the mall. Counts only include
  // publicly visible posts so a category full of drafts does not advertise
  // content the reader cannot open.
  return withTenantContext(blogPlatformContext(), async (dbtx) => {
    const categories = await dbtx.blogCategory.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { posts: { where: visibilityFilter(now) } } } },
    });
    return categories.map(({ _count, ...category }) => ({ ...category, published_count: _count.posts }));
  });
}

export async function createCategory(name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw createError(400, 'INVALID_INPUT', 'Category name is required');
  const created = await withTenantContext(blogPlatformContext(), async (dbtx) => {
    const slug = slugify(trimmed) || `cat-${Date.now()}`;
    try {
      return await dbtx.blogCategory.create({ data: withTenantId({ name: trimmed, slug }) });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw createError(409, 'CATEGORY_EXISTS', 'A category with that name already exists');
      }
      throw error;
    }
  });
  if (created?.id) await notifyWebsiteContentChanged({ entityType: 'BLOG_CATEGORY', entityId: created.id, action: 'UPSERT', tenantId: created.tenant_id ?? null });
  return created;
}

export interface BlogListOptions {
  publishedOnly?: boolean;
  status?: string;
  categoryId?: number;
  categorySlug?: string;
  q?: string;
  page?: number;
  limit?: number;
  now?: Date;
}

export async function listPosts(opts: BlogListOptions = {}) {
  const now = opts.now ?? new Date();
  const { page, limit, skip } = getPagination(opts);

  const conditions: Prisma.BlogPostWhereInput[] = [];
  if (opts.publishedOnly) conditions.push(visibilityFilter(now));
  else conditions.push(statusFilter(opts.status, now));
  if (opts.categoryId) conditions.push({ category_id: opts.categoryId });
  if (opts.categorySlug) conditions.push({ category: { slug: opts.categorySlug } });
  if (opts.q?.trim()) {
    const q = opts.q.trim().slice(0, 120);
    conditions.push({
      OR: [
        { title: { contains: q, mode: 'insensitive' } },
        { excerpt: { contains: q, mode: 'insensitive' } },
        { body: { contains: q, mode: 'insensitive' } },
      ],
    });
  }

  const where: Prisma.BlogPostWhereInput = conditions.length ? { AND: conditions } : {};

  return withTenantContext(blogPlatformContext(), async (dbtx) => {
    const [items, total] = await Promise.all([
      dbtx.blogPost.findMany({
        where,
        select: LIST_SELECT,
        orderBy: opts.publishedOnly
          ? [
              { published_at: { sort: 'desc', nulls: 'last' } },
              { created_at: 'desc' },
            ]
          : [{ updated_at: 'desc' }],
        skip,
        take: limit,
      }),
      dbtx.blogPost.count({ where }),
    ]);
    return { items: items.map((item) => decoratePost(item, now)), meta: paginationMeta(page, limit, total) };
  });
}

async function relatedPosts(
  dbtx: Prisma.TransactionClient,
  post: { id: number; slug: string; category_id: number | null },
  now: Date,
  limit = 3,
) {
  const picked: Array<Record<string, unknown>> = [];
  if (post.category_id) {
    const sameCategory = await dbtx.blogPost.findMany({
      where: {
        AND: [
          visibilityFilter(now),
          { category_id: post.category_id },
          { id: { not: post.id } },
        ],
      },
      select: LIST_SELECT,
      orderBy: [{ published_at: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
      take: limit,
    });
    picked.push(...sameCategory);
  }
  if (picked.length < limit) {
    const remaining = limit - picked.length;
    const excludeIds = [post.id, ...picked.map((item) => Number(item.id))];
    const latest = await dbtx.blogPost.findMany({
      where: { AND: [visibilityFilter(now), { id: { notIn: excludeIds } }] },
      select: LIST_SELECT,
      orderBy: [{ published_at: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
      take: remaining,
    });
    picked.push(...latest);
  }
  return picked.map((item) => decoratePost(item, now));
}

export async function getPost(slug: string, now: Date = new Date()) {
  // Module 32 — by-slug public post page (slug is the credential).
  // View increment stays inside the same platform tx (best-effort).
  return withTenantContext(blogPlatformContext(), async (dbtx) => {
    const post = await dbtx.blogPost.findUnique({
      where: { slug },
      include: {
        author: { select: AUTHOR_SELECT },
        category: { select: CATEGORY_SELECT },
      },
    });
    // A non-public post is indistinguishable from a missing one: drafts must
    // not leak their existence (or title) through a 403.
    if (!post || !isPubliclyVisible(post, now)) throw createError(404, 'NOT_FOUND', 'Article not found');
    dbtx.blogPost.update({ where: { id: post.id }, data: { views: { increment: 1 } } }).catch(() => undefined);
    const related = await relatedPosts(dbtx, post, now);
    return { ...decorateFullPost(post, now), related };
  });
}

/** Admin preview/edit read — any status, no view increment. */
export async function adminGetPost(slug: string, now: Date = new Date()) {
  return withTenantContext(blogPlatformContext(), async (dbtx) => {
    const post = await dbtx.blogPost.findUnique({
      where: { slug },
      include: {
        author: { select: AUTHOR_SELECT },
        category: { select: CATEGORY_SELECT },
      },
    });
    if (!post) throw createError(404, 'NOT_FOUND', 'Article not found');
    return decorateFullPost(post, now);
  });
}

export interface BlogPostInput {
  title: string;
  body: string;
  excerpt?: string;
  categoryId?: number;
  tags?: string[];
  coverImageUrl?: string;
  status?: string;
  slug?: string;
  authorId?: number;
  publishedAt?: string | Date | null;
  isFeatured?: boolean;
  seoTitle?: string;
  seoDescription?: string;
}

// Admin-console writes run under the platform context like the reads:
// under the ambient service context a header-less tenant-bound admin
// stamped a NULL tenant_id and blog_posts RLS rejected every create
// (verified on a live embedded-PG staging stack).
export async function createPost(authorId: number, input: BlogPostInput) {
  if (!input.title?.trim() || !input.body?.trim()) throw createError(400, 'INVALID_INPUT', 'Title and body are required');
  const cover = safeCoverImageUrl(input.coverImageUrl);
  const publication = resolvePublication(null, { status: input.status, publishedAt: input.publishedAt });
  const requestedAuthor = input.authorId ?? authorId;

  const created = await withTenantContext(blogPlatformContext(), async (dbtx) => {
    await assertStaffAuthor(dbtx, requestedAuthor);
    const slug = input.slug ? await ensureUniqueSlug(normalizeSlug(input.slug)) : await uniqueSlug(input.title);
    return dbtx.blogPost.create({
      data: withTenantId({
        author_id: requestedAuthor,
        category_id: input.categoryId,
        title: input.title.trim(),
        slug,
        excerpt: input.excerpt?.trim() || null,
        body: input.body,
        tags: input.tags ?? [],
        cover_image_url: cover,
        status: publication.status,
        published_at: publication.published_at,
        is_featured: input.isFeatured ?? false,
        seo_title: input.seoTitle?.trim() || null,
        seo_description: input.seoDescription?.trim() || null,
      }),
      include: { author: { select: AUTHOR_SELECT }, category: { select: CATEGORY_SELECT } },
    });
  });
  if (created?.id) {
    await notifyWebsiteContentChanged({
      entityType: 'BLOG_POST',
      entityId: created.id,
      action: created.status === 'PUBLISHED' ? 'UPSERT' : 'UNPUBLISH',
      tenantId: created.tenant_id ?? null,
    });
  }
  return created;
}

/** Editable post fields: camelCase API input → snake_case DB column. Pure (unit-tested). */
const POST_UPDATE_MAP: Record<string, string> = {
  title: 'title',
  slug: 'slug',
  body: 'body',
  excerpt: 'excerpt',
  categoryId: 'category_id',
  tags: 'tags',
  coverImageUrl: 'cover_image_url',
  status: 'status',
  authorId: 'author_id',
  publishedAt: 'published_at',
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
  return withTenantContext(blogPlatformContext(), async (dbtx) => {
    const post = await dbtx.blogPost.findUnique({ where: { slug } });
    if (!post) throw createError(404, 'NOT_FOUND', 'Article not found');
    if (roleName !== 'ADMIN' && roleName !== 'SUPER_ADMIN' && post.author_id !== authorId) {
      throw createError(403, 'FORBIDDEN', 'You can only edit your own posts');
    }

    const patch = mapPostUpdate(data);
    if (Object.keys(patch).length === 0) throw createError(400, 'INVALID_INPUT', 'No editable fields provided');

    if (data.slug !== undefined) patch.slug = await ensureUniqueSlug(normalizeSlug(String(data.slug)), post.id);
    if (data.authorId !== undefined) {
      const nextAuthor = Number(data.authorId);
      await assertStaffAuthor(dbtx, nextAuthor);
      patch.author_id = nextAuthor;
    }
    if (patch.cover_image_url !== undefined) patch.cover_image_url = safeCoverImageUrl(String(patch.cover_image_url));
    if (data.status !== undefined || data.publishedAt !== undefined) {
      const publication = resolvePublication(post, {
        status: data.status === undefined ? undefined : String(data.status),
        publishedAt: data.publishedAt as string | Date | null | undefined,
      });
      patch.status = publication.status;
      patch.published_at = publication.published_at;
    }

    return dbtx.blogPost.update({
      where: { id: post.id },
      data: patch,
      include: { author: { select: AUTHOR_SELECT }, category: { select: CATEGORY_SELECT } },
    });
  }).then(async (updated) => {
    if (updated?.id) {
      await notifyWebsiteContentChanged({
        entityType: 'BLOG_POST',
        entityId: updated.id,
        action: updated.status === 'PUBLISHED' ? 'UPSERT' : 'UNPUBLISH',
        tenantId: updated.tenant_id ?? null,
      });
    }
    return updated;
  });
}
