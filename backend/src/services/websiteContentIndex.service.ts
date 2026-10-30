import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { withFreshTenantContext, type RequestContext } from '../config/database.js';
import publicSources from '../data/assistantPublicSources.json';

/**
 * WEBSITE CONTENT INDEXING & SYNCHRONIZATION SERVICE
 *
 * Maintains synchronized `SearchIndex` (`search_indexes`) entries across WMPC
 * website content — pages, landing pages, builder pages, blog posts, help/FAQ
 * articles, knowledge-base articles, legal documents, product/blog/forum
 * categories, forum discussions, vendor storefronts, and validated internal
 * website links.
 *
 * AUTHORITATIVE DOCTRINE:
 *   The live PostgreSQL database and CMS remain the sole source of truth.
 *   `SearchIndex` accelerates candidate discovery and synchronization tracking,
 *   never overrides live publication/visibility/role checks, and is invalidated
 *   immediately when content is unpublished, archived, future-scheduled, or deleted.
 */

export type IndexedWebsiteEntityType =
  | 'WEBSITE_PAGE'
  | 'LANDING_PAGE'
  | 'BUILDER_PAGE'
  | 'STATIC_PAGE'
  | 'BLOG_POST'
  | 'HELP_ARTICLE'
  | 'FAQ_ITEM'
  | 'KB_ARTICLE'
  | 'LEGAL_DOCUMENT'
  | 'PRODUCT_CATEGORY'
  | 'BLOG_CATEGORY'
  | 'FORUM_CATEGORY'
  | 'FORUM_TOPIC'
  | 'VENDOR_STORE'
  | 'WEBSITE_LINK';

export const ALL_WEBSITE_INDEX_ENTITY_TYPES: readonly IndexedWebsiteEntityType[] = [
  'WEBSITE_PAGE',
  'LANDING_PAGE',
  'BUILDER_PAGE',
  'STATIC_PAGE',
  'BLOG_POST',
  'HELP_ARTICLE',
  'FAQ_ITEM',
  'KB_ARTICLE',
  'LEGAL_DOCUMENT',
  'PRODUCT_CATEGORY',
  'BLOG_CATEGORY',
  'FORUM_CATEGORY',
  'FORUM_TOPIC',
  'VENDOR_STORE',
  'WEBSITE_LINK',
] as const;

export interface WebsiteIndexMetadata {
  canonicalUrl: string;
  contentType:
    | 'page'
    | 'post'
    | 'article'
    | 'category'
    | 'subcategory'
    | 'link'
    | 'forum_discussion'
    | 'vendor_store';
  slug?: string | null;
  excerpt?: string | null;
  category?: string | null;
  categorySlug?: string | null;
  parentCategory?: string | null;
  tags?: string[];
  author?: string | null;
  featuredImage?: string | null;
  publishedAt?: string | null;
  scheduledFor?: string | null;
  navigationPath?: string | null;
  sourcePage?: string | null;
  linkType?: string | null;
  visibility: 'PUBLIC' | 'AUTHENTICATED' | 'ROLE_RESTRICTED';
  allowedRoles: string[];
  contentHash: string;
}

export interface WebsiteContentChangeEvent {
  entityType: IndexedWebsiteEntityType;
  entityId: number;
  action: 'UPSERT' | 'DELETE' | 'UNPUBLISH';
  tenantId?: number | null;
}

export interface IndexingFailureRecord {
  key: string;
  entityType: IndexedWebsiteEntityType;
  entityId: number;
  action: 'UPSERT' | 'DELETE' | 'UNPUBLISH';
  tenantId: number | null;
  attempts: number;
  maxAttempts: number;
  lastError: string;
  firstFailedAt: string;
  lastFailedAt: string;
  nextRetryAt: string;
  status: 'PENDING_RETRY' | 'EXHAUSTED' | 'RESOLVED';
}

export function websiteContentIndexPlatformContext(): RequestContext {
  // Explicit platform context (same cross-tenant marketplace index posture as
  // searchIntelligence.service.ts): content indexing spans public marketplace
  // tenants while preserving each record's owning tenant_id on SearchIndex.
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'websiteContentIndex.service',
    requestId: undefined,
  };
}

const VALID_STATIC_HELP_SLUGS = new Set(
  (publicSources.help ?? []).map((h: { slug?: string; url: string }) => h.slug ?? h.url.replace(/^\/help\//, '')),
);
const VALID_ROUTES = new Set<string>((publicSources as { validRoutes?: string[] }).validRoutes ?? []);

const MAX_RETRY_ATTEMPTS = 4;
const failureRegistry = new Map<string, IndexingFailureRecord>();
let lastFullReindexAt: string | null = null;
let testWriteInterceptor: ((event: WebsiteContentChangeEvent) => Promise<void> | void) | null = null;

export function setWebsiteIndexWriteInterceptorForTest(
  fn: ((event: WebsiteContentChangeEvent) => Promise<void> | void) | null,
): void {
  testWriteInterceptor = fn;
}

export function clearWebsiteIndexStateForTest(): void {
  failureRegistry.clear();
  lastFullReindexAt = null;
  testWriteInterceptor = null;
}

export function getWebsiteIndexingFailures(): IndexingFailureRecord[] {
  return [...failureRegistry.values()].sort((a, b) => a.key.localeCompare(b.key));
}

function stripMarkup(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`{1,3}[^`]*`{1,3}/g, ' ')
    .replace(/^[#>*\-\d.]+\s+/gm, '')
    .replace(/[*~]+/g, '')
    .replace(/(^|\s)_+|_+(\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const VISIBLE_BLOCK_KEYS = new Set([
  'title',
  'subtitle',
  'heading',
  'subheading',
  'text',
  'body',
  'description',
  'content',
  'label',
  'question',
  'answer',
  'q',
  'a',
  'summary',
  'caption',
  'ctaText',
  'buttonText',
]);

export function extractVisibleJsonText(node: unknown, depth = 0): string {
  if (depth > 7 || node == null) return '';
  if (typeof node === 'string') return stripMarkup(node);
  if (Array.isArray(node)) {
    return node
      .map((item) => extractVisibleJsonText(item, depth + 1))
      .filter(Boolean)
      .join(' ');
  }
  if (typeof node === 'object') {
    const out: string[] = [];
    for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
      if (typeof val === 'string' && VISIBLE_BLOCK_KEYS.has(key)) {
        out.push(stripMarkup(val));
      } else if (Array.isArray(val) || (val && typeof val === 'object')) {
        if (!['style', 'styles', ' responsive', 'settings', 'conditions', 'credentials', 'secret'].includes(key)) {
          const nested = extractVisibleJsonText(val, depth + 1);
          if (nested) out.push(nested);
        }
      }
    }
    return out.join(' ').replace(/\s+/g, ' ').trim();
  }
  return '';
}

export function extractInternalLinksFromJson(
  node: unknown,
  sourcePage: string,
  depth = 0,
): Array<{ title: string; url: string; sourcePage: string }> {
  if (depth > 7 || node == null) return [];
  const found: Array<{ title: string; url: string; sourcePage: string }> = [];
  if (Array.isArray(node)) {
    for (const item of node) found.push(...extractInternalLinksFromJson(item, sourcePage, depth + 1));
    return found;
  }
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    const hrefCandidate = obj.href ?? obj.url ?? obj.ctaUrl ?? obj.buttonUrl ?? obj.link;
    const labelCandidate = obj.label ?? obj.title ?? obj.ctaText ?? obj.buttonText ?? obj.text;
    if (typeof hrefCandidate === 'string' && hrefCandidate.startsWith('/') && !hrefCandidate.startsWith('//') && !hrefCandidate.startsWith('/api/')) {
      if (isValidCanonicalWebsiteUrl(hrefCandidate)) {
        found.push({
          title: typeof labelCandidate === 'string' && labelCandidate.trim() ? stripMarkup(labelCandidate).slice(0, 120) : hrefCandidate,
          url: hrefCandidate,
          sourcePage,
        });
      }
    }
    for (const val of Object.values(obj)) {
      if (val && typeof val === 'object') {
        found.push(...extractInternalLinksFromJson(val, sourcePage, depth + 1));
      }
    }
  }
  return found;
}

export function isValidCanonicalWebsiteUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  if (!url.startsWith('/') || url.startsWith('//') || url.startsWith('/api/')) return false;
  if (/[\s<>"{}|\\^`]/.test(url)) return false;
  const clean = url.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (clean === '/access-denied' || clean === '/offline') return false;
  if (VALID_ROUTES.has(clean)) return true;

  for (const route of VALID_ROUTES) {
    if (!route.includes('[')) continue;
    const pattern = route
      .split('/')
      .map((seg) => {
        if (/^\[\[\.\.\.\w+\]\]$/.test(seg)) return '(?:.*)?';
        if (/^\[\.\.\.\w+\]$/.test(seg)) return '.+';
        if (/^\[\w+\]$/.test(seg)) return '[^/]+';
        return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('/');
    if (new RegExp(`^${pattern}$`).test(clean)) {
      // Extra guard: `/help/[slug]` has dynamicParams = false in Next.js!
      if (route === '/help/[slug]') {
        const slug = clean.slice('/help/'.length);
        return VALID_STATIC_HELP_SLUGS.has(slug);
      }
      return true;
    }
  }
  return false;
}

function stableSyntheticId(key: string): number {
  const digest = createHash('sha256').update(key).digest();
  // Positive 30-bit integer in high synthetic range [1_000_000_000, 2_073_741_823]
  return 1_000_000_000 + (digest.readUInt32BE(0) & 0x3fffffff) % 1_000_000_000;
}

function hashContent(parts: Array<string | null | undefined>): string {
  return createHash('sha256')
    .update(parts.map((p) => p ?? '').join('|'))
    .digest('hex')
    .slice(0, 24);
}

function makeExcerpt(text: string, maxLen = 220): string {
  const clean = stripMarkup(text);
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastPeriod = sliced.lastIndexOf('. ');
  if (lastPeriod >= 80) return `${sliced.slice(0, lastPeriod + 1).trim()}`;
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 60 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function legalCanonicalUrl(docType: string): string {
  const upper = docType.toUpperCase();
  if (upper.includes('PRIVACY')) return '/privacy';
  if (upper.includes('RETURN') || upper.includes('REFUND')) return '/returns';
  if (upper.includes('SHIPPING') || upper.includes('DELIVERY')) return '/shipping';
  if (upper.includes('TERM')) return '/terms';
  return '/policies';
}

interface PreparedIndexPayload {
  entityType: IndexedWebsiteEntityType;
  entityId: number;
  tenantId: number | null;
  title: string;
  content: string;
  isActive: boolean;
  metadata: WebsiteIndexMetadata;
}

async function upsertIndexRow(db: Prisma.TransactionClient, payload: PreparedIndexPayload): Promise<'INDEXED' | 'UNCHANGED' | 'DEACTIVATED'> {
  if (!db.searchIndex) return payload.isActive ? 'INDEXED' : 'DEACTIVATED';
  const existing = await db.searchIndex.findMany({
    where: { entity_type: payload.entityType, entity_id: payload.entityId },
    orderBy: { id: 'asc' },
  });

  if (!payload.isActive || !isValidCanonicalWebsiteUrl(payload.metadata.canonicalUrl)) {
    if (existing.length === 0) return 'DEACTIVATED';
    await db.searchIndex.updateMany({
      where: { entity_type: payload.entityType, entity_id: payload.entityId },
      data: { is_active: false, last_indexed_at: new Date() },
    });
    // Deduplicate if multiple legacy rows existed
    if (existing.length > 1) {
      await db.searchIndex.deleteMany({
        where: { id: { in: existing.slice(1).map((r) => r.id) } },
      });
    }
    return 'DEACTIVATED';
  }

  const primary = existing[0];
  if (existing.length > 1) {
    await db.searchIndex.deleteMany({
      where: { id: { in: existing.slice(1).map((r) => r.id) } },
    });
  }

  const prevHash = (primary?.embedding as { contentHash?: string } | null)?.contentHash;
  if (primary && primary.is_active && prevHash === payload.metadata.contentHash && primary.title === payload.title) {
    return 'UNCHANGED';
  }

  const now = new Date();
  if (primary) {
    await db.searchIndex.update({
      where: { id: primary.id },
      data: {
        tenant_id: payload.tenantId,
        title: payload.title.slice(0, 500),
        content: payload.content,
        embedding: payload.metadata as unknown as Prisma.InputJsonValue,
        is_active: true,
        last_indexed_at: now,
      },
    });
  } else {
    await db.searchIndex.create({
      data: {
        tenant_id: payload.tenantId,
        entity_type: payload.entityType,
        entity_id: payload.entityId,
        title: payload.title.slice(0, 500),
        content: payload.content,
        embedding: payload.metadata as unknown as Prisma.InputJsonValue,
        locale: 'en',
        is_active: true,
        last_indexed_at: now,
      },
    });
  }
  return 'INDEXED';
}

async function deactivateIndexRow(
  db: Prisma.TransactionClient,
  entityType: IndexedWebsiteEntityType,
  entityId: number,
): Promise<void> {
  if (!db.searchIndex) return;
  await db.searchIndex.updateMany({
    where: { entity_type: entityType, entity_id: entityId },
    data: { is_active: false, last_indexed_at: new Date() },
  });
}

async function buildEntityPayloadFromLiveDb(
  db: Prisma.TransactionClient,
  entityType: IndexedWebsiteEntityType,
  entityId: number,
  now: Date,
): Promise<PreparedIndexPayload | null> {
  switch (entityType) {
    case 'WEBSITE_PAGE': {
      const page = await db.page?.findUnique?.({
        where: { id: entityId },
        include: { blocks: { orderBy: { position: 'asc' } }, author: { select: { first_name: true, last_name: true } } },
      });
      if (!page) return null;
      const isPublished = page.status === 'PUBLISHED' && Boolean(page.slug?.trim());
      const bodyText = (page.blocks ?? []).map((b) => extractVisibleJsonText(b.config)).filter(Boolean).join(' ');
      const url = `/pages/${encodeURIComponent(page.slug)}`;
      const author = [page.author?.first_name, page.author?.last_name].filter(Boolean).join(' ') || null;
      const content = [page.title, page.slug, bodyText].filter(Boolean).join(' ');
      return {
        entityType: 'WEBSITE_PAGE',
        entityId: page.id,
        tenantId: page.tenant_id ?? null,
        title: page.title,
        content,
        isActive: isPublished,
        metadata: {
          canonicalUrl: url,
          contentType: 'page',
          slug: page.slug,
          excerpt: makeExcerpt(bodyText || page.title),
          author,
          publishedAt: page.updated_at?.toISOString?.() ?? page.created_at?.toISOString?.() ?? null,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([page.title, page.slug, page.status, bodyText]),
        },
      };
    }

    case 'LANDING_PAGE': {
      const lp = await db.landingPage?.findUnique?.({ where: { id: entityId } });
      if (!lp) return null;
      const isPublished = lp.status === 'PUBLISHED' && Boolean(lp.slug?.trim());
      const bodyText = extractVisibleJsonText(lp.blocks);
      const seoDesc = typeof (lp.seo as { description?: unknown } | null)?.description === 'string'
        ? String((lp.seo as { description: string }).description)
        : '';
      const url = `/pages/${encodeURIComponent(lp.slug)}`;
      const content = [lp.title, seoDesc, bodyText].filter(Boolean).join(' ');
      return {
        entityType: 'LANDING_PAGE',
        entityId: lp.id,
        tenantId: lp.tenant_id ?? null,
        title: lp.title,
        content,
        isActive: isPublished,
        metadata: {
          canonicalUrl: url,
          contentType: 'page',
          slug: lp.slug,
          excerpt: makeExcerpt(seoDesc || bodyText || lp.title),
          publishedAt: lp.updated_at?.toISOString?.() ?? lp.created_at?.toISOString?.() ?? null,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([lp.title, lp.slug, lp.status, seoDesc, bodyText]),
        },
      };
    }

    case 'BUILDER_PAGE': {
      const doc = await db.builderDocument?.findUnique?.({ where: { id: entityId } });
      if (!doc) return null;
      const isPublished =
        doc.status === 'PUBLISHED' &&
        doc.kind === 'PAGE' &&
        !doc.is_template &&
        doc.published_tree != null &&
        (!doc.published_at || doc.published_at <= now);
      // Security: ONLY index `published_tree`, NEVER `draft_tree`.
      const bodyText = isPublished ? extractVisibleJsonText(doc.published_tree) : '';
      const seo = (doc.seo ?? {}) as { metaDescription?: string; noindex?: boolean };
      if (seo.noindex) return null;
      let url = `/pages/${encodeURIComponent(doc.slug)}`;
      if (doc.vendor_id != null) {
        const vp = await db.vendorProfile?.findUnique?.({
          where: { id: doc.vendor_id },
          select: { user_id: true },
        });
        url = vp ? `/stores/${vp.user_id}` : `/pages/${encodeURIComponent(doc.slug)}`;
      }
      const content = [doc.title, seo.metaDescription ?? '', bodyText].filter(Boolean).join(' ');
      return {
        entityType: 'BUILDER_PAGE',
        entityId: doc.id,
        tenantId: doc.tenant_id ?? null,
        title: doc.title,
        content,
        isActive: isPublished,
        metadata: {
          canonicalUrl: url,
          contentType: 'page',
          slug: doc.slug,
          excerpt: makeExcerpt(seo.metaDescription || bodyText || doc.title),
          publishedAt: doc.published_at?.toISOString?.() ?? null,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([doc.title, doc.slug, doc.status, seo.metaDescription, bodyText]),
        },
      };
    }

    case 'BLOG_POST': {
      const post = await db.blogPost?.findUnique?.({
        where: { id: entityId },
        include: {
          category: { select: { name: true, slug: true } },
          author: { select: { first_name: true, last_name: true } },
        },
      });
      if (!post) return null;
      const isScheduledFuture = Boolean(post.published_at && post.published_at > now);
      const isActive = post.status === 'PUBLISHED' && !isScheduledFuture && Boolean(post.slug?.trim());
      const cleanBody = stripMarkup(post.body ?? '');
      const excerpt = post.excerpt ? stripMarkup(post.excerpt) : makeExcerpt(cleanBody);
      const author = [post.author?.first_name, post.author?.last_name].filter(Boolean).join(' ').trim() || 'WMPC Editorial';
      const url = `/blog/${encodeURIComponent(post.slug)}`;
      const publishedIso = (post.published_at ?? post.created_at)?.toISOString?.() ?? null;
      const content = [
        post.title,
        excerpt,
        cleanBody,
        post.category?.name ?? '',
        (post.tags ?? []).join(' '),
        author,
      ]
        .filter(Boolean)
        .join(' ');
      return {
        entityType: 'BLOG_POST',
        entityId: post.id,
        tenantId: post.tenant_id ?? null,
        title: post.title,
        content,
        isActive,
        metadata: {
          canonicalUrl: url,
          contentType: 'post',
          slug: post.slug,
          excerpt,
          category: post.category?.name ?? null,
          categorySlug: post.category?.slug ?? null,
          tags: post.tags ?? [],
          author,
          featuredImage: post.cover_image_url ?? null,
          publishedAt: isActive ? publishedIso : null,
          scheduledFor: isScheduledFuture ? post.published_at?.toISOString?.() ?? null : null,
          navigationPath: post.category?.name ? `WMPC Blog → ${post.category.name}` : 'WMPC Blog',
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([
            post.title,
            post.slug,
            post.status,
            publishedIso,
            excerpt,
            cleanBody,
            post.category?.slug,
            (post.tags ?? []).join(','),
            author,
          ]),
        },
      };
    }

    case 'HELP_ARTICLE': {
      const art = await db.helpArticle?.findUnique?.({ where: { id: entityId } });
      if (!art) return null;
      const cleanBody = stripMarkup(art.body ?? '');
      const url = art.slug && VALID_STATIC_HELP_SLUGS.has(art.slug) ? `/help/${art.slug}` : '/help';
      return {
        entityType: 'HELP_ARTICLE',
        entityId: art.id,
        tenantId: art.tenant_id ?? null,
        title: art.title,
        content: [art.title, art.category ?? '', cleanBody].filter(Boolean).join(' '),
        isActive: Boolean(art.is_published),
        metadata: {
          canonicalUrl: url,
          contentType: 'article',
          slug: art.slug,
          excerpt: makeExcerpt(cleanBody),
          category: art.category ?? 'Help Center',
          publishedAt: art.created_at?.toISOString?.() ?? null,
          navigationPath: art.category ? `Help Center → ${art.category}` : 'Help Center',
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([art.title, art.slug, String(art.is_published), art.category, cleanBody]),
        },
      };
    }

    case 'FAQ_ITEM': {
      const faq = await db.faqItem?.findUnique?.({ where: { id: entityId } });
      if (!faq) return null;
      const cleanAnswer = stripMarkup(faq.answer ?? '');
      return {
        entityType: 'FAQ_ITEM',
        entityId: faq.id,
        tenantId: faq.tenant_id ?? null,
        title: faq.question,
        content: [faq.question, faq.category ?? '', cleanAnswer].filter(Boolean).join(' '),
        isActive: Boolean(faq.is_published),
        metadata: {
          canonicalUrl: '/faq',
          contentType: 'article',
          excerpt: makeExcerpt(cleanAnswer),
          category: faq.category ?? 'FAQ',
          publishedAt: faq.created_at?.toISOString?.() ?? null,
          navigationPath: 'Help Center → Frequently Asked Questions',
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([faq.question, String(faq.is_published), faq.category, cleanAnswer]),
        },
      };
    }

    case 'KB_ARTICLE': {
      const kb = await db.knowledgeBaseArticle?.findUnique?.({ where: { id: entityId } });
      if (!kb) return null;
      const cleanBody = stripMarkup(kb.body ?? '');
      return {
        entityType: 'KB_ARTICLE',
        entityId: kb.id,
        tenantId: kb.tenant_id ?? null,
        title: kb.title,
        content: [kb.title, (kb.tags ?? []).join(' '), cleanBody].filter(Boolean).join(' '),
        isActive: Boolean(kb.title?.trim()),
        metadata: {
          canonicalUrl: '/learning-kb',
          contentType: 'article',
          slug: kb.slug,
          excerpt: makeExcerpt(cleanBody),
          tags: kb.tags ?? [],
          publishedAt: kb.created_at?.toISOString?.() ?? null,
          navigationPath: 'Learning & Knowledge Base',
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([kb.title, kb.slug, (kb.tags ?? []).join(','), cleanBody]),
        },
      };
    }

    case 'LEGAL_DOCUMENT': {
      const doc = await db.legalDocument?.findUnique?.({ where: { id: entityId } });
      if (!doc) return null;
      const isActive = Boolean(doc.is_active) && (!doc.effective_at || doc.effective_at <= now);
      const cleanBody = stripMarkup(doc.body ?? '');
      const url = legalCanonicalUrl(String(doc.type));
      return {
        entityType: 'LEGAL_DOCUMENT',
        entityId: doc.id,
        tenantId: doc.tenant_id ?? null,
        title: doc.title,
        content: [doc.title, String(doc.type), cleanBody].filter(Boolean).join(' '),
        isActive,
        metadata: {
          canonicalUrl: url,
          contentType: 'page',
          excerpt: makeExcerpt(cleanBody),
          category: 'Legal & Policies',
          publishedAt: doc.effective_at?.toISOString?.() ?? doc.updated_at?.toISOString?.() ?? null,
          navigationPath: `Policies & Legal → ${doc.title}`,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([doc.title, String(doc.type), doc.version, String(doc.is_active), cleanBody]),
        },
      };
    }

    case 'PRODUCT_CATEGORY': {
      const cat = await db.productCategory?.findUnique?.({
        where: { id: entityId },
        include: {
          parent: { select: { id: true, name: true, slug: true, is_active: true } },
          children: { where: { is_active: true }, select: { id: true, name: true, slug: true } },
        },
      });
      if (!cat) return null;
      const parentInactive = cat.parent && !cat.parent.is_active;
      const isActive = Boolean(cat.is_active) && !parentInactive;
      const childNames = (cat.children ?? []).map((c) => c.name);
      const isSubcategory = Boolean(cat.parent_id);
      const desc = isSubcategory
        ? `${cat.name} subcategory under ${cat.parent?.name ?? 'Marketplace Categories'} on WMPC.`
        : childNames.length > 0
          ? `${cat.name} department on WMPC. Subcategories: ${childNames.join(', ')}.`
          : `${cat.name} product category on WMPC.`;
      const url = `/products?categoryId=${cat.id}`;
      return {
        entityType: 'PRODUCT_CATEGORY',
        entityId: cat.id,
        tenantId: cat.tenant_id ?? null,
        title: cat.name,
        content: [cat.name, cat.slug, cat.parent?.name ?? '', childNames.join(' '), desc].filter(Boolean).join(' '),
        isActive,
        metadata: {
          canonicalUrl: url,
          contentType: isSubcategory ? 'subcategory' : 'category',
          slug: cat.slug,
          excerpt: desc,
          category: cat.parent?.name ?? 'Product Categories',
          parentCategory: cat.parent?.name ?? null,
          tags: childNames,
          navigationPath: isSubcategory
            ? `Categories → ${cat.parent?.name ?? 'Departments'} → ${cat.name}`
            : `Categories → ${cat.name}`,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([cat.name, cat.slug, String(cat.is_active), cat.parent?.name, childNames.join(',')]),
        },
      };
    }

    case 'BLOG_CATEGORY': {
      const cat = await db.blogCategory?.findUnique?.({ where: { id: entityId } });
      if (!cat) return null;
      const url = `/blog?category=${encodeURIComponent(cat.slug)}`;
      const desc = `Articles, guides, and stories published in the ${cat.name} blog category on WMPC.`;
      return {
        entityType: 'BLOG_CATEGORY',
        entityId: cat.id,
        tenantId: cat.tenant_id ?? null,
        title: cat.name,
        content: [cat.name, cat.slug, desc].join(' '),
        isActive: Boolean(cat.slug?.trim()),
        metadata: {
          canonicalUrl: url,
          contentType: 'category',
          slug: cat.slug,
          excerpt: desc,
          category: 'Blog Categories',
          navigationPath: `WMPC Blog → ${cat.name}`,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([cat.name, cat.slug]),
        },
      };
    }

    case 'FORUM_CATEGORY': {
      const cat = await db.forumCategory?.findUnique?.({ where: { id: entityId } });
      if (!cat) return null;
      const desc = cat.description ? stripMarkup(cat.description) : `Community forum discussions in ${cat.name}.`;
      return {
        entityType: 'FORUM_CATEGORY',
        entityId: cat.id,
        tenantId: cat.tenant_id ?? null,
        title: cat.name,
        content: [cat.name, cat.slug, desc].join(' '),
        isActive: true,
        metadata: {
          canonicalUrl: '/forum',
          contentType: 'category',
          slug: cat.slug,
          excerpt: desc,
          category: 'Community Forum',
          navigationPath: `Community Forum → ${cat.name}`,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([cat.name, cat.slug, desc]),
        },
      };
    }

    case 'FORUM_TOPIC': {
      const topic = await db.forumTopic?.findUnique?.({
        where: { id: entityId },
        include: {
          category: { select: { name: true, slug: true } },
          author: { select: { first_name: true, last_name: true } },
        },
      });
      if (!topic) return null;
      const cleanBody = stripMarkup(topic.body ?? '');
      const author = [topic.author?.first_name, topic.author?.last_name].filter(Boolean).join(' ') || null;
      return {
        entityType: 'FORUM_TOPIC',
        entityId: topic.id,
        tenantId: topic.tenant_id ?? null,
        title: topic.title,
        content: [topic.title, topic.category?.name ?? '', cleanBody].filter(Boolean).join(' '),
        isActive: true,
        metadata: {
          canonicalUrl: `/forum/${topic.id}`,
          contentType: 'forum_discussion',
          slug: topic.slug,
          excerpt: makeExcerpt(cleanBody),
          category: topic.category?.name ?? 'Community Forum',
          author,
          publishedAt: topic.created_at?.toISOString?.() ?? null,
          navigationPath: `Community Forum → ${topic.category?.name ?? 'Discussions'} → ${topic.title}`,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([topic.title, topic.slug, cleanBody, topic.category?.slug]),
        },
      };
    }

    case 'VENDOR_STORE': {
      const vp = await db.vendorProfile?.findUnique?.({ where: { id: entityId } });
      if (!vp) return null;
      const desc = stripMarkup(vp.business_description || vp.what_are_you_selling || `${vp.business_name} store on WMPC.`);
      return {
        entityType: 'VENDOR_STORE',
        entityId: vp.id,
        tenantId: vp.tenant_id ?? null,
        title: vp.business_name,
        content: [vp.business_name, vp.what_are_you_selling, desc].filter(Boolean).join(' '),
        isActive: Boolean(vp.business_name?.trim()),
        metadata: {
          canonicalUrl: `/stores/${vp.user_id}`,
          contentType: 'vendor_store',
          excerpt: makeExcerpt(desc),
          category: vp.what_are_you_selling || 'Vendor Storefront',
          featuredImage: vp.logo_url ?? null,
          publishedAt: vp.created_at?.toISOString?.() ?? null,
          navigationPath: `Supplier Stores → ${vp.business_name}`,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([vp.business_name, vp.what_are_you_selling, desc, String(vp.is_verified)]),
        },
      };
    }

    default:
      return null;
  }
}

function recordFailure(event: WebsiteContentChangeEvent, error: unknown): IndexingFailureRecord {
  const key = `${event.entityType}:${event.entityId}`;
  const existing = failureRegistry.get(key);
  const attempts = (existing?.attempts ?? 0) + 1;
  const nowIso = new Date().toISOString();
  const delayMs = Math.min(60_000, 500 * 2 ** (attempts - 1));
  const nextRetryIso = new Date(Date.now() + delayMs).toISOString();
  const entry: IndexingFailureRecord = {
    key,
    entityType: event.entityType,
    entityId: event.entityId,
    action: event.action,
    tenantId: event.tenantId ?? existing?.tenantId ?? null,
    attempts,
    maxAttempts: MAX_RETRY_ATTEMPTS,
    lastError: error instanceof Error ? error.message : String(error),
    firstFailedAt: existing?.firstFailedAt ?? nowIso,
    lastFailedAt: nowIso,
    nextRetryAt: nextRetryIso,
    status: attempts >= MAX_RETRY_ATTEMPTS ? 'EXHAUSTED' : 'PENDING_RETRY',
  };
  failureRegistry.set(key, entry);
  return entry;
}

function resolveFailureIfPresent(entityType: IndexedWebsiteEntityType, entityId: number): void {
  const key = `${entityType}:${entityId}`;
  const existing = failureRegistry.get(key);
  if (existing && existing.status !== 'RESOLVED') {
    failureRegistry.set(key, {
      ...existing,
      status: 'RESOLVED',
      lastFailedAt: new Date().toISOString(),
    });
  }
}

/**
 * Synchronize a single website entity into `SearchIndex` from live authoritative DB state.
 * Never throws when `safe: true` (records in retry queue instead).
 */
export async function syncWebsiteContentEntity(
  event: WebsiteContentChangeEvent,
  options: { now?: Date; safe?: boolean } = {},
): Promise<{ status: 'INDEXED' | 'UNCHANGED' | 'DEACTIVATED' | 'FAILED'; failure?: IndexingFailureRecord }> {
  const now = options.now ?? new Date();
  try {
    if (testWriteInterceptor) {
      await testWriteInterceptor(event);
    }
    const status = await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
      if (event.action === 'DELETE' || event.action === 'UNPUBLISH') {
        await deactivateIndexRow(db, event.entityType, event.entityId);
        return 'DEACTIVATED' as const;
      }
      const payload = await buildEntityPayloadFromLiveDb(db, event.entityType, event.entityId, now);
      if (!payload) {
        await deactivateIndexRow(db, event.entityType, event.entityId);
        return 'DEACTIVATED' as const;
      }
      return upsertIndexRow(db, payload);
    });
    resolveFailureIfPresent(event.entityType, event.entityId);
    return { status };
  } catch (error) {
    const failure = recordFailure(event, error);
    if (!options.safe) throw error;
    return { status: 'FAILED', failure };
  }
}

/**
 * Non-blocking lifecycle hook called by CMS, Blog, PageBuilder, Forum, and VisualBuilder services
 * whenever content is created, edited, published, unpublished, or deleted.
 */
export function notifyWebsiteContentChanged(event: WebsiteContentChangeEvent): Promise<{
  status: 'INDEXED' | 'UNCHANGED' | 'DEACTIVATED' | 'FAILED';
  failure?: IndexingFailureRecord;
}> {
  return syncWebsiteContentEntity(event, { safe: true });
}

/**
 * Retry pending failed indexing operations safely with bounded attempts.
 */
export async function retryFailedWebsiteIndexOps(options: { force?: boolean; now?: Date } = {}): Promise<{
  attempted: number;
  succeeded: number;
  stillFailing: number;
}> {
  const now = options.now ?? new Date();
  const pending = [...failureRegistry.values()].filter(
    (entry) =>
      entry.status === 'PENDING_RETRY' &&
      (options.force || new Date(entry.nextRetryAt).getTime() <= now.getTime()),
  );
  let succeeded = 0;
  let stillFailing = 0;
  for (const entry of pending) {
    const res = await syncWebsiteContentEntity(
      {
        entityType: entry.entityType,
        entityId: entry.entityId,
        action: entry.action,
        tenantId: entry.tenantId,
      },
      { now, safe: true },
    );
    if (res.status === 'FAILED') stillFailing += 1;
    else succeeded += 1;
  }
  return { attempted: pending.length, succeeded, stillFailing };
}

/**
 * Synchronize scheduled blog posts / builder documents whose `published_at` has arrived
 * and deactivate any scheduled items moved into the future.
 */
export async function syncDueScheduledContent(now = new Date()): Promise<{ promoted: number; deactivated: number }> {
  return withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
    let promoted = 0;
    let deactivated = 0;
    const posts = (await db.blogPost?.findMany?.({
      where: { published_at: { not: null } },
      select: { id: true, status: true, published_at: true },
    })) ?? [];
    for (const p of posts) {
      const payload = await buildEntityPayloadFromLiveDb(db, 'BLOG_POST', p.id, now);
      if (!payload) continue;
      const outcome = await upsertIndexRow(db, payload);
      if (outcome === 'INDEXED') promoted += 1;
      else if (outcome === 'DEACTIVATED') deactivated += 1;
    }
    return { promoted, deactivated };
  });
}

/**
 * Full authoritative re-index of all WMPC website content sources:
 * - Static website pages & validated internal links (`assistantPublicSources.json`)
 * - CMS `Page` + `PageBlock`, `LandingPage`, `BuilderDocument`
 * - `BlogPost` + `BlogCategory`
 * - `HelpArticle`, `FaqItem`, `KnowledgeBaseArticle`, `LegalDocument`
 * - `ProductCategory` (including nested subcategories), `ForumCategory`, `ForumTopic`
 * - `VendorProfile` storefronts
 * - Deactivates orphan/stale `SearchIndex` rows whose authoritative record was deleted or unpublished.
 */
export async function reindexAllWebsiteContent(options: { now?: Date } = {}): Promise<{
  indexed: number;
  unchanged: number;
  deactivated: number;
  byEntityType: Record<string, number>;
  reindexedAt: string;
}> {
  const now = options.now ?? new Date();
  let indexed = 0;
  let unchanged = 0;
  let deactivated = 0;
  const byEntityType: Record<string, number> = {};
  const bump = (type: string) => {
    byEntityType[type] = (byEntityType[type] ?? 0) + 1;
  };

  await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
    const activeKeysByType = new Map<IndexedWebsiteEntityType, Set<number>>();
    const markSeen = (type: IndexedWebsiteEntityType, id: number) => {
      let s = activeKeysByType.get(type);
      if (!s) {
        s = new Set<number>();
        activeKeysByType.set(type, s);
      }
      s.add(id);
    };

    const applyPayload = async (payload: PreparedIndexPayload | null) => {
      if (!payload) return;
      markSeen(payload.entityType, payload.entityId);
      const res = await upsertIndexRow(db, payload);
      if (res === 'INDEXED') {
        indexed += 1;
        bump(payload.entityType);
      } else if (res === 'UNCHANGED') {
        unchanged += 1;
        bump(payload.entityType);
      } else {
        deactivated += 1;
      }
    };

    // 1. Static Website Pages from authoritative snapshot
    const staticPages = (publicSources as { pages?: Array<Record<string, unknown>> }).pages ?? [];
    for (const sp of staticPages) {
      const href = String(sp.href ?? '');
      if (!isValidCanonicalWebsiteUrl(href)) continue;
      const synId = stableSyntheticId(`STATIC_PAGE:${href}`);
      const title = String(sp.title ?? href);
      const description = String(sp.description ?? '');
      const body = String(sp.content ?? description);
      const navLocs = Array.isArray(sp.navigationLocations) ? (sp.navigationLocations as string[]) : [];
      const visibility = (sp.visibility as 'PUBLIC' | 'AUTHENTICATED' | 'ROLE_RESTRICTED') ?? 'PUBLIC';
      const allowedRoles = Array.isArray(sp.allowedRoles) ? (sp.allowedRoles as string[]) : ['PUBLIC'];
      await applyPayload({
        entityType: 'STATIC_PAGE',
        entityId: synId,
        tenantId: null,
        title,
        content: [title, String(sp.pageTitle ?? ''), description, body, href].filter(Boolean).join(' '),
        isActive: true,
        metadata: {
          canonicalUrl: href,
          contentType: 'page',
          slug: href === '/' ? 'home' : href.slice(1),
          excerpt: makeExcerpt(description || body),
          category: String(sp.group ?? 'Website'),
          navigationPath: navLocs[0] ?? null,
          visibility,
          allowedRoles,
          contentHash: hashContent([href, title, description, body, visibility, allowedRoles.join(',')]),
        },
      });
    }

    // 2. Validated Internal Website Links (static + dynamic CMS/blog links)
    const staticLinks = (publicSources as { links?: Array<Record<string, unknown>> }).links ?? [];
    for (const lnk of staticLinks) {
      const url = String(lnk.url ?? '');
      const title = String(lnk.title ?? '');
      if (!title || !isValidCanonicalWebsiteUrl(url)) continue;
      const synId = stableSyntheticId(`WEBSITE_LINK:${url}::${title.toLowerCase()}`);
      const visibility = (lnk.visibility as 'PUBLIC' | 'AUTHENTICATED' | 'ROLE_RESTRICTED') ?? 'PUBLIC';
      const allowedRoles = Array.isArray(lnk.allowedRoles) ? (lnk.allowedRoles as string[]) : ['PUBLIC'];
      await applyPayload({
        entityType: 'WEBSITE_LINK',
        entityId: synId,
        tenantId: null,
        title,
        content: [title, String(lnk.destinationTitle ?? ''), url, String(lnk.sourcePage ?? '')].filter(Boolean).join(' '),
        isActive: true,
        metadata: {
          canonicalUrl: url,
          contentType: 'link',
          excerpt: `${title} → ${String(lnk.destinationTitle ?? url)}`,
          category: String(lnk.linkType ?? 'navigation'),
          navigationPath: (lnk.navigationPath as string | null) ?? null,
          sourcePage: String(lnk.sourcePage ?? ''),
          linkType: String(lnk.linkType ?? 'navigation'),
          visibility,
          allowedRoles,
          contentHash: hashContent([url, title, String(lnk.sourcePage ?? ''), visibility]),
        },
      });
    }

    // 3. Authoritative DB Tables
    const [
      pages,
      landingPages,
      builderDocs,
      blogPosts,
      helpArticles,
      faqItems,
      kbArticles,
      legalDocs,
      productCats,
      blogCats,
      forumCats,
      forumTopics,
      vendorStores,
    ] = await Promise.all([
      db.page?.findMany?.({ select: { id: true, slug: true, status: true, blocks: { select: { config: true } } } }) ?? [],
      db.landingPage?.findMany?.({ select: { id: true, slug: true, status: true, blocks: true } }) ?? [],
      db.builderDocument?.findMany?.({ select: { id: true } }) ?? [],
      db.blogPost?.findMany?.({ select: { id: true } }) ?? [],
      db.helpArticle?.findMany?.({ select: { id: true } }) ?? [],
      db.faqItem?.findMany?.({ select: { id: true } }) ?? [],
      db.knowledgeBaseArticle?.findMany?.({ select: { id: true } }) ?? [],
      db.legalDocument?.findMany?.({ select: { id: true } }) ?? [],
      db.productCategory?.findMany?.({ select: { id: true } }) ?? [],
      db.blogCategory?.findMany?.({ select: { id: true } }) ?? [],
      db.forumCategory?.findMany?.({ select: { id: true } }) ?? [],
      db.forumTopic?.findMany?.({ select: { id: true } }) ?? [],
      db.vendorProfile?.findMany?.({ select: { id: true } }) ?? [],
    ]);

    for (const row of pages) {
      await applyPayload(await buildEntityPayloadFromLiveDb(db, 'WEBSITE_PAGE', row.id, now));
      if (row.status === 'PUBLISHED') {
        const blockLinks = extractInternalLinksFromJson(row.blocks, `/pages/${row.slug}`);
        for (const bl of blockLinks) {
          const synId = stableSyntheticId(`WEBSITE_LINK:${bl.url}::${bl.title.toLowerCase()}::cms:${row.id}`);
          await applyPayload({
            entityType: 'WEBSITE_LINK',
            entityId: synId,
            tenantId: null,
            title: bl.title,
            content: `${bl.title} ${bl.url} ${bl.sourcePage}`,
            isActive: true,
            metadata: {
              canonicalUrl: bl.url,
              contentType: 'link',
              excerpt: `Link on /pages/${row.slug} pointing to ${bl.url}`,
              sourcePage: bl.sourcePage,
              linkType: 'contextual',
              visibility: 'PUBLIC',
              allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
              contentHash: hashContent([bl.url, bl.title, bl.sourcePage]),
            },
          });
        }
      }
    }
    for (const row of landingPages) await applyPayload(await buildEntityPayloadFromLiveDb(db, 'LANDING_PAGE', row.id, now));
    for (const row of builderDocs) await applyPayload(await buildEntityPayloadFromLiveDb(db, 'BUILDER_PAGE', row.id, now));
    for (const row of blogPosts) await applyPayload(await buildEntityPayloadFromLiveDb(db, 'BLOG_POST', row.id, now));
    for (const row of helpArticles) await applyPayload(await buildEntityPayloadFromLiveDb(db, 'HELP_ARTICLE', row.id, now));
    for (const row of faqItems) await applyPayload(await buildEntityPayloadFromLiveDb(db, 'FAQ_ITEM', row.id, now));
    for (const row of kbArticles) await applyPayload(await buildEntityPayloadFromLiveDb(db, 'KB_ARTICLE', row.id, now));
    for (const row of legalDocs) await applyPayload(await buildEntityPayloadFromLiveDb(db, 'LEGAL_DOCUMENT', row.id, now));
    for (const row of productCats) await applyPayload(await buildEntityPayloadFromLiveDb(db, 'PRODUCT_CATEGORY', row.id, now));
    for (const row of blogCats) await applyPayload(await buildEntityPayloadFromLiveDb(db, 'BLOG_CATEGORY', row.id, now));
    for (const row of forumCats) await applyPayload(await buildEntityPayloadFromLiveDb(db, 'FORUM_CATEGORY', row.id, now));
    for (const row of forumTopics) await applyPayload(await buildEntityPayloadFromLiveDb(db, 'FORUM_TOPIC', row.id, now));
    for (const row of vendorStores) await applyPayload(await buildEntityPayloadFromLiveDb(db, 'VENDOR_STORE', row.id, now));

    // 4. Sweep & invalidate orphan `SearchIndex` rows whose underlying record was deleted
    if (db.searchIndex) {
      const existingRows = await db.searchIndex.findMany({
        where: { entity_type: { in: [...ALL_WEBSITE_INDEX_ENTITY_TYPES] }, is_active: true },
        select: { id: true, entity_type: true, entity_id: true },
      });
      const orphanIds: number[] = [];
      for (const row of existingRows) {
        const seen = activeKeysByType.get(row.entity_type as IndexedWebsiteEntityType);
        if (!seen || !seen.has(row.entity_id)) {
          orphanIds.push(row.id);
        }
      }
      if (orphanIds.length > 0) {
        await db.searchIndex.updateMany({
          where: { id: { in: orphanIds } },
          data: { is_active: false, last_indexed_at: now },
        });
        deactivated += orphanIds.length;
      }
    }
  });

  lastFullReindexAt = now.toISOString();
  return { indexed, unchanged, deactivated, byEntityType, reindexedAt: lastFullReindexAt };
}

/**
 * Inspect current website content indexing coverage & synchronization status.
 */
export async function getWebsiteIndexingStatus(): Promise<{
  activeByEntityType: Record<string, number>;
  inactiveCount: number;
  totalActive: number;
  lastFullReindexAt: string | null;
  failures: {
    pendingRetry: number;
    exhausted: number;
    resolved: number;
    items: IndexingFailureRecord[];
  };
}> {
  const counts = await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
    if (!db.searchIndex) return { active: [] as Array<{ entity_type: string; _count: { _all: number } }>, inactive: 0 };
    const [active, inactive] = await Promise.all([
      db.searchIndex.groupBy({
        by: ['entity_type'],
        where: { entity_type: { in: [...ALL_WEBSITE_INDEX_ENTITY_TYPES] }, is_active: true },
        _count: { _all: true },
      }),
      db.searchIndex.count({
        where: { entity_type: { in: [...ALL_WEBSITE_INDEX_ENTITY_TYPES] }, is_active: false },
      }),
    ]);
    return { active, inactive };
  });

  const activeByEntityType: Record<string, number> = {};
  let totalActive = 0;
  for (const row of counts.active) {
    activeByEntityType[row.entity_type] = row._count._all;
    totalActive += row._count._all;
  }

  const failures = getWebsiteIndexingFailures();
  return {
    activeByEntityType,
    inactiveCount: counts.inactive,
    totalActive,
    lastFullReindexAt,
    failures: {
      pendingRetry: failures.filter((f) => f.status === 'PENDING_RETRY').length,
      exhausted: failures.filter((f) => f.status === 'EXHAUSTED').length,
      resolved: failures.filter((f) => f.status === 'RESOLVED').length,
      items: failures,
    },
  };
}
