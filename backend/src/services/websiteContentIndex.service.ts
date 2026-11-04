import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Prisma } from '@prisma/client';
import { backfillKnowledgeLedgerFromIndex, raiseKnowledgeSyncAlerts, recordKnowledgeSync } from './knowledgeLedger.service.js';
import { backfillKnowledgeVectors, embedText, embeddingBackendInfo, vectorCapability } from './knowledgeEmbedding.service.js';
import { buildSearchAliases, pageIntentAliases } from './searchAlias.service.js';
import { onPostCommit, withFreshTenantContext, type RequestContext } from '../config/database.js';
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
  | 'STATIC_HELP_ARTICLE'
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
  | 'WEBSITE_LINK'
  // ── Marketplace knowledge (docs/AI_KNOWLEDGE_SYSTEM.md, Phase 2) ──────────
  // The storefront's commerce records were the one part of the website the
  // knowledge index did not cover, so price/stock/promotion changes had no
  // synchronization trail. They are indexed here with the same publication,
  // deactivation and content-hash guarantees as the CMS content above.
  | 'PRODUCT'
  | 'EVENT'
  | 'ANNOUNCEMENT'
  | 'PROMOTION';

export const ALL_WEBSITE_INDEX_ENTITY_TYPES: readonly IndexedWebsiteEntityType[] = [
  'WEBSITE_PAGE',
  'LANDING_PAGE',
  'BUILDER_PAGE',
  'STATIC_PAGE',
  'STATIC_HELP_ARTICLE',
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
  'PRODUCT',
  'EVENT',
  'ANNOUNCEMENT',
  'PROMOTION',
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
    | 'vendor_store'
    | 'product'
    | 'event'
    | 'announcement'
    | 'promotion';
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
  /** Entity-specific public fields (for example product price or event dates). */
  [key: string]: unknown;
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
const SNAPSHOT_PAGE_HREFS = new Set<string>(
  ((publicSources as { pages?: Array<{ href?: string }> }).pages ?? [])
    .map((p) => String(p.href ?? ''))
    .filter(Boolean),
);

export interface LiveDiscoveredStaticPage {
  href: string;
  title: string;
  pageTitle?: string;
  description: string;
  content: string;
  pageType: string;
  group: string;
  badge?: string | null;
  parentHref?: string | null;
  childHrefs?: string[];
  navigationLocations?: string[];
  visibility: 'PUBLIC' | 'AUTHENTICATED' | 'ROLE_RESTRICTED';
  allowedRoles: string[];
  authOnly: boolean;
  keywords?: string[];
}

export interface LiveDiscoveredStaticLink {
  title: string;
  url: string;
  destinationPath: string;
  destinationTitle: string;
  sourcePage?: string | null;
  sourcePages?: string[];
  linkType: string;
  navigationPath?: string | null;
  visibility: 'PUBLIC' | 'AUTHENTICATED' | 'ROLE_RESTRICTED';
  allowedRoles: string[];
  authOnly: boolean;
}

export interface LiveDiscoveredHelpArticle {
  type: string;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  categoryId: string;
  body: string;
  url: string;
  keywords: string[];
  links: Array<{ label: string; href: string }>;
}

export interface LiveStaticWebsiteOverlay {
  routes: Set<string>;
  extraHelpSlugs: Set<string>;
  extraPages: LiveDiscoveredStaticPage[];
  extraLinks: LiveDiscoveredStaticLink[];
  extraHelpArticles: LiveDiscoveredHelpArticle[];
}

const LIVE_OVERLAY_TTL_MS = 5_000;
let liveOverlayCache: { key: string; expiresAt: number; value: LiveStaticWebsiteOverlay } | null = null;
let testFrontendRootOverride: string | null = null;

export function setLiveFrontendRootForTest(dir: string | null): void {
  testFrontendRootOverride = dir;
  liveOverlayCache = null;
}

export function invalidateLiveStaticRouteCache(): void {
  liveOverlayCache = null;
}

function classifyLiveStaticRouteAccess(cleanHref: string): {
  visibility: 'PUBLIC' | 'AUTHENTICATED' | 'ROLE_RESTRICTED';
  allowedRoles: string[];
  authOnly: boolean;
  group: string;
} {
  if (/^\/super-admin(\/|$)/.test(cleanHref)) {
    return { visibility: 'ROLE_RESTRICTED', allowedRoles: ['SUPER_ADMIN'], authOnly: true, group: 'Super Admin' };
  }
  if (/^\/control-admin(\/|$)/.test(cleanHref)) {
    return {
      visibility: 'ROLE_RESTRICTED',
      allowedRoles: ['CONTROL_ADMIN', 'SUPER_ADMIN'],
      authOnly: true,
      group: 'Control Admin',
    };
  }
  if (/^\/admin(\/|$)/.test(cleanHref) || /^\/dashboard\/admin(\/|$)/.test(cleanHref)) {
    return {
      visibility: 'ROLE_RESTRICTED',
      allowedRoles: ['ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
      authOnly: true,
      group: 'Admin',
    };
  }
  if (
    /^\/vendor(\/|$)/.test(cleanHref) &&
    cleanHref !== '/vendor/register' &&
    cleanHref !== '/vendor/login'
  ) {
    return {
      visibility: 'ROLE_RESTRICTED',
      allowedRoles: ['VENDOR', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
      authOnly: true,
      group: 'Vendor Dashboard',
    };
  }
  if (/^\/dashboard\/vendor(\/|$)/.test(cleanHref)) {
    return {
      visibility: 'ROLE_RESTRICTED',
      allowedRoles: ['VENDOR', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
      authOnly: true,
      group: 'Vendor Dashboard',
    };
  }
  if (/^\/delivery(\/|$)/.test(cleanHref) && cleanHref !== '/delivery/register') {
    return {
      visibility: 'ROLE_RESTRICTED',
      allowedRoles: ['DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
      authOnly: true,
      group: 'Delivery Partner',
    };
  }
  // Platform-staff surfaces. These MUST be classified before the generic
  // `/dashboard/*` rule below, which grants CUSTOMER access: without these
  // branches every `/dashboard/super-admin/*` and `/dashboard/admin/*` page was
  // indexed as readable by any signed-in customer, i.e. the AI could describe
  // and link to staff-only screens (requirement §11 — no admin-only data to
  // customers).
  if (/^\/dashboard\/super-admin(\/|$)/.test(cleanHref)) {
    return {
      visibility: 'ROLE_RESTRICTED',
      allowedRoles: ['SUPER_ADMIN'],
      authOnly: true,
      group: 'Platform Administration',
    };
  }
  // NOTE: `/dashboard/security` and `/dashboard/legal` are deliberately NOT
  // listed — despite the name those are customer self-service pages (security
  // PIN, policy acceptance, GDPR export) and must stay visible to customers.
  // `/dashboard/sms` is NOT listed either: its page guard is a plain
  // `ProtectedRoute`, so it is a customer tool, not staff-only. Only routes
  // whose own guard restricts the role belong here.
  if (/^\/dashboard\/control-admin(\/|$)/.test(cleanHref)) {
    return {
      visibility: 'ROLE_RESTRICTED',
      allowedRoles: ['ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
      authOnly: true,
      group: 'Administration',
    };
  }
  if (
    /^\/(dashboard|account|profile|orders|wallet|wishlist|notifications|messages|bookings|addresses|security|settings|saved-searches|loyalty|referrals)(\/|$)/.test(
      cleanHref,
    )
  ) {
    return {
      visibility: 'AUTHENTICATED',
      allowedRoles: ['CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
      authOnly: true,
      group: 'Customer Account',
    };
  }
  return {
    visibility: 'PUBLIC',
    allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
    authOnly: false,
    group: 'Website',
  };
}

/**
 * Combine a stored/snapshot classification with the live filesystem
 * classification, and never loosen: the live classifier may TIGHTEN access
 * (e.g. a snapshot entry for `/dashboard/sms` claiming CUSTOMER access), but it
 * may not grant access a curated source deliberately withheld.
 *
 * Why this exists: `assistantPublicSources.json` is a generated snapshot. When a
 * staff route was later added to the app, or a rule here was corrected, pages
 * already listed in the snapshot kept their old, too-permissive roles forever —
 * the exact failure that made `/dashboard/sms` readable by customers in the
 * index even after the classifier was fixed.
 */
export function effectiveStaticPageAccess(
  href: string,
  storedVisibility: 'PUBLIC' | 'AUTHENTICATED' | 'ROLE_RESTRICTED',
  storedRoles: string[],
): { visibility: 'PUBLIC' | 'AUTHENTICATED' | 'ROLE_RESTRICTED'; allowedRoles: string[] } {
  const live = classifyLiveStaticRouteAccess(href.split('?')[0].split('#')[0]);
  if (live.visibility === 'ROLE_RESTRICTED') {
    if (storedVisibility === 'ROLE_RESTRICTED') {
      // Keep whichever list is narrower.
      const narrowed = storedRoles.filter((role) => live.allowedRoles.includes(role));
      return { visibility: 'ROLE_RESTRICTED', allowedRoles: narrowed.length ? narrowed : live.allowedRoles };
    }
    return { visibility: 'ROLE_RESTRICTED', allowedRoles: live.allowedRoles };
  }
  return { visibility: storedVisibility, allowedRoles: storedRoles };
}

function humanizeRouteTitle(href: string): string {
  if (href === '/') return 'WMPC Home';
  const last = href.split('/').filter(Boolean).pop() ?? href;
  return last
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

function walkLiveAppPages(dir: string, prefix = ''): Array<{ route: string; filePath: string }> {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const found: Array<{ route: string; filePath: string }> = [];
  for (const entry of entries) {
    if (entry.name.startsWith('(') || entry.name.startsWith('@')) {
      if (entry.isDirectory()) found.push(...walkLiveAppPages(path.join(dir, entry.name), prefix));
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...walkLiveAppPages(full, `${prefix}/${entry.name}`));
    } else if (entry.name === 'page.tsx' || entry.name === 'page.ts') {
      found.push({ route: prefix || '/', filePath: full });
    }
  }
  return found;
}

function resolveFrontendRoot(): string | null {
  if (testFrontendRootOverride) {
    return fs.existsSync(testFrontendRootOverride) ? testFrontendRootOverride : null;
  }
  const candidates = [
    path.resolve(process.cwd(), '../frontend'),
    path.resolve(process.cwd(), 'frontend'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'src', 'app'))) return candidate;
  }
  return null;
}

function parseLivePageSource(raw: string, href: string): {
  title: string;
  description: string;
  content: string;
  links: Array<{ title: string; url: string }>;
} {
  const metaTitle =
    raw.match(/title\s*:\s*['"`]([^'"`]{2,140})['"`]/)?.[1] ??
    raw.match(/<h1[^>]*>([^<]{2,140})<\/h1>/i)?.[1] ??
    humanizeRouteTitle(href);
  const metaDesc =
    raw.match(/description\s*:\s*['"`]([^'"`]{4,320})['"`]/)?.[1] ??
    raw.match(/<p[^>]*>([^<{]{8,300})<\/p>/i)?.[1] ??
    `${metaTitle} on WINDELS Marketplace Community.`;

  const textChunks: string[] = [];
  for (const m of raw.matchAll(/>([^<>{}\n]{3,240})</g)) {
    const cleaned = m[1].replace(/\s+/g, ' ').trim();
    if (cleaned && !/^(return|const|import|export)\b/.test(cleaned)) textChunks.push(cleaned);
  }
  const links: Array<{ title: string; url: string }> = [];
  for (const m of raw.matchAll(/href\s*=\s*["'](\/[A-Za-z0-9/_?=&%-]*)["'][^>]*>([^<]{1,120})</g)) {
    const url = m[1].trim();
    const label = m[2].replace(/\s+/g, ' ').trim();
    if (url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/api/') && label) {
      links.push({ title: label, url });
    }
  }
  const content = [metaTitle, metaDesc, ...textChunks].join(' ').replace(/\s+/g, ' ').trim();
  return {
    title: metaTitle.trim(),
    description: metaDesc.trim(),
    content: content || metaTitle.trim(),
    links,
  };
}

function parseLiveHelpCenterSource(raw: string): LiveDiscoveredHelpArticle[] {
  const results: LiveDiscoveredHelpArticle[] = [];
  const blockPattern = /\{\s*slug\s*:\s*['"`]([a-z0-9-]+)['"`]([\s\S]*?)\}/gi;
  for (const m of raw.matchAll(blockPattern)) {
    const slug = m[1].trim();
    if (!slug || VALID_STATIC_HELP_SLUGS.has(slug)) continue;
    const bodyChunk = m[2] ?? '';
    const title = bodyChunk.match(/title\s*:\s*['"`]([^'"`]+)['"`]/)?.[1]?.trim() ?? humanizeRouteTitle(slug);
    const summary =
      bodyChunk.match(/(?:summary|excerpt|description)\s*:\s*['"`]([^'"`]+)['"`]/)?.[1]?.trim() ??
      `${title} — Help Center guide on WMPC.`;
    const category =
      bodyChunk.match(/category(?:Title|Name)?\s*:\s*['"`]([^'"`]+)['"`]/)?.[1]?.trim() ?? 'Help Center';
    const quotedStrings = [...bodyChunk.matchAll(/['"`]([^'"`\n]{6,220})['"`]/g)].map((q) => q[1].trim());
    results.push({
      type: 'help',
      slug,
      title,
      excerpt: summary,
      category,
      categoryId: category.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      body: [title, summary, ...quotedStrings].join(' ').replace(/\s+/g, ' ').trim(),
      url: `/help/${slug}`,
      keywords: slug.split('-').filter(Boolean),
      links: [],
    });
  }
  return results;
}

/**
 * Runtime static-route & Help Center overlay.
 * Scans `frontend/src/app` and `frontend/src/lib/helpCenter.ts` (cached with a
 * lightweight 5s TTL) so newly added static Next.js routes and help articles
 * become immediately valid, RBAC-classified, discoverable, and indexable even
 * before `assistantPublicSources.json` is regenerated.
 */
export function getLiveStaticWebsiteOverlay(): LiveStaticWebsiteOverlay {
  const nowMs = Date.now();
  const root = resolveFrontendRoot();
  const cacheKey = root ?? 'snapshot-only';
  if (liveOverlayCache && liveOverlayCache.key === cacheKey && liveOverlayCache.expiresAt > nowMs) {
    return liveOverlayCache.value;
  }

  const routes = new Set<string>(VALID_ROUTES);
  const extraHelpSlugs = new Set<string>();
  const extraPages: LiveDiscoveredStaticPage[] = [];
  const extraLinks: LiveDiscoveredStaticLink[] = [];
  const extraHelpArticles: LiveDiscoveredHelpArticle[] = [];

  if (root) {
    const appDir = path.join(root, 'src', 'app');
    const discoveredFiles = walkLiveAppPages(appDir);
    const pendingRawLinks: Array<{ sourceHref: string; title: string; url: string }> = [];

    for (const item of discoveredFiles) {
      routes.add(item.route);
      if (
        item.route.includes('[') ||
        item.route === '/access-denied' ||
        item.route === '/offline' ||
        SNAPSHOT_PAGE_HREFS.has(item.route)
      ) {
        continue;
      }
      let raw = '';
      try {
        raw = fs.readFileSync(item.filePath, 'utf8');
      } catch {
        continue;
      }
      const parsed = parseLivePageSource(raw, item.route);
      const access = classifyLiveStaticRouteAccess(item.route);
      const segments = item.route.split('/').filter(Boolean);
      const parentHref = segments.length > 1 ? `/${segments.slice(0, -1).join('/')}` : '/';
      extraPages.push({
        href: item.route,
        title: parsed.title,
        pageTitle: parsed.title,
        description: parsed.description,
        content: parsed.content,
        pageType: 'page',
        group: access.group,
        parentHref,
        childHrefs: [],
        navigationLocations: [`${access.group} → ${parsed.title}`],
        visibility: access.visibility,
        allowedRoles: access.allowedRoles,
        authOnly: access.authOnly,
        keywords: segments.flatMap((s) => s.split('-')).filter(Boolean),
      });
      for (const lnk of parsed.links) {
        pendingRawLinks.push({ sourceHref: item.route, title: lnk.title, url: lnk.url });
      }
    }

    const helpCenterPath = path.join(root, 'src', 'lib', 'helpCenter.ts');
    if (fs.existsSync(helpCenterPath)) {
      try {
        const rawHelp = fs.readFileSync(helpCenterPath, 'utf8');
        for (const art of parseLiveHelpCenterSource(rawHelp)) {
          extraHelpSlugs.add(art.slug);
          extraHelpArticles.push(art);
        }
      } catch {
        // Ignore unreadable optional helpCenter file
      }
    }

    for (const rawLink of pendingRawLinks) {
      const cleanDest = rawLink.url.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
      if (!routes.has(cleanDest)) continue;
      const destAccess = classifyLiveStaticRouteAccess(cleanDest);
      extraLinks.push({
        title: rawLink.title,
        url: rawLink.url,
        destinationPath: cleanDest,
        destinationTitle: humanizeRouteTitle(cleanDest),
        sourcePage: rawLink.sourceHref,
        sourcePages: [rawLink.sourceHref],
        linkType: 'in_page',
        navigationPath: `${humanizeRouteTitle(rawLink.sourceHref)} → ${rawLink.title}`,
        visibility: destAccess.visibility,
        allowedRoles: destAccess.allowedRoles,
        authOnly: destAccess.authOnly,
      });
    }
  }

  const value: LiveStaticWebsiteOverlay = {
    routes,
    extraHelpSlugs,
    extraPages,
    extraLinks,
    extraHelpArticles,
  };
  liveOverlayCache = { key: cacheKey, expiresAt: nowMs + LIVE_OVERLAY_TTL_MS, value };
  const sig = [
    ...extraPages.map((p) => `P:${p.href}:${p.title}`),
    ...extraHelpArticles.map((h) => `H:${h.slug}:${h.title}`),
  ].join('|');
  if (sig && sig !== lastSyncedOverlaySignature && !overlayAutoSyncRunning) {
    lastSyncedOverlaySignature = sig;
    overlayAutoSyncRunning = true;
    void syncLiveStaticOverlayToIndex()
      .catch(() => {
        // If PostgreSQL is offline (e.g. unit test), reset signature so next sweep indexes them
        lastSyncedOverlaySignature = '';
      })
      .finally(() => {
        overlayAutoSyncRunning = false;
      });
  }
  return value;
}

export function hasValidStaticHelpSlug(slug: string): boolean {
  if (!slug) return false;
  if (VALID_STATIC_HELP_SLUGS.has(slug)) return true;
  return getLiveStaticWebsiteOverlay().extraHelpSlugs.has(slug);
}

const SYNC_STATE_ENTITY_TYPE = 'WEBSITE_SYNC_STATE';
const SYNC_STATE_ENTITY_ID = 0;

interface DurableWebsiteSyncState {
  lastFullReindexAt: string | null;
  lastSweepAt: string | null;
  failures: IndexingFailureRecord[];
}

const MAX_RETRY_ATTEMPTS = 4;
const failureRegistry = new Map<string, IndexingFailureRecord>();
let lastFullReindexAt: string | null = null;
let lastSweepAt: string | null = null;
let durableStateHydrated = false;
let lastSyncedOverlaySignature = '';
let overlayAutoSyncRunning = false;
let testWriteInterceptor: ((event: WebsiteContentChangeEvent) => Promise<void> | void) | null = null;

export function setWebsiteIndexWriteInterceptorForTest(
  fn: ((event: WebsiteContentChangeEvent) => Promise<void> | void) | null,
): void {
  testWriteInterceptor = fn;
}

export function clearWebsiteIndexStateForTest(): void {
  failureRegistry.clear();
  lastFullReindexAt = null;
  lastSweepAt = null;
  durableStateHydrated = false;
  lastSyncedOverlaySignature = '';
  testWriteInterceptor = null;
  liveOverlayCache = null;
}

/**
 * Simulates a clean Node process restart (clears all in-memory state while
 * preserving durable PostgreSQL `WEBSITE_SYNC_STATE` rows) so restart-recovery
 * behavior can be verified against live PostgreSQL.
 */
export function simulateWebsiteIndexProcessRestartForTest(): void {
  failureRegistry.clear();
  lastFullReindexAt = null;
  lastSweepAt = null;
  durableStateHydrated = false;
  lastSyncedOverlaySignature = '';
  liveOverlayCache = null;
}

export async function resetDurableWebsiteSyncStateForTest(): Promise<void> {
  clearWebsiteIndexStateForTest();
  await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
    await db.searchIndex?.deleteMany?.({
      where: { entity_type: SYNC_STATE_ENTITY_TYPE, entity_id: SYNC_STATE_ENTITY_ID },
    });
  }).catch(() => undefined);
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
  const overlay = getLiveStaticWebsiteOverlay();
  if (overlay.routes.has(clean)) return true;

  for (const route of overlay.routes) {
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
        return VALID_STATIC_HELP_SLUGS.has(slug) || overlay.extraHelpSlugs.has(slug);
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

async function acquireEntityIndexLock(
  db: Prisma.TransactionClient,
  entityType: string,
  entityId: number,
): Promise<void> {
  if (typeof db.$executeRaw !== 'function') return;
  const lockKey = `${entityType}:${entityId}`;
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('wmpc_sidx'), hashtext(${lockKey}))`;
}

/**
 * §19 — a page answers to what customers want to DO on it, not only to its name.
 * Intent phrases are stored as aliases on the page's own row, so the shared
 * resolver, the storefront search box and the assistant all understand
 * "I want to save products" without a second search system. Recomputed on every
 * index write, so a rename, move or republish regenerates them automatically.
 */
const PAGE_LIKE_ENTITY_TYPES = new Set(['STATIC_PAGE', 'WEBSITE_PAGE', 'WEBSITE_LINK', 'STATIC_HELP_ARTICLE', 'FAQ_ITEM']);

function expectedAliases(payload: { entityType: string; title: string; metadata?: Record<string, unknown> }): string[] {
  return mergeIntentAliases(payload);
}

function mergeIntentAliases(payload: { entityType: string; title: string; metadata?: Record<string, unknown> }): string[] {
  const fromName = buildSearchAliases(payload.title);
  if (!PAGE_LIKE_ENTITY_TYPES.has(payload.entityType)) return fromName;
  const metadata = (payload.metadata ?? {}) as { canonicalUrl?: unknown; excerpt?: unknown; description?: unknown };
  const href = typeof metadata.canonicalUrl === 'string' ? metadata.canonicalUrl : '';
  if (!href) return fromName;
  const description = typeof metadata.excerpt === 'string' ? metadata.excerpt : typeof metadata.description === 'string' ? metadata.description : '';
  const extras = pageIntentAliases(href, payload.title, description);
  return [...new Set([...fromName, ...extras])];
}

async function upsertIndexRow(db: Prisma.TransactionClient, payload: PreparedIndexPayload): Promise<'INDEXED' | 'UNCHANGED' | 'DEACTIVATED'> {
  if (!db.searchIndex) return payload.isActive ? 'INDEXED' : 'DEACTIVATED';
  await acquireEntityIndexLock(db, payload.entityType, payload.entityId);
  const existing = await db.searchIndex.findMany({
    where: { entity_type: payload.entityType, entity_id: payload.entityId },
    orderBy: { id: 'asc' },
  });

  if (!payload.isActive || !isValidCanonicalWebsiteUrl(payload.metadata.canonicalUrl)) {
    if (existing.length === 0) return 'DEACTIVATED';
    await db.searchIndex.update({
      where: { id: existing[0].id },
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
  // The alias vocabulary is part of the record: if the pages a customer can reach
  // it by changed (a rename, or the intent vocabulary itself gaining phrases),
  // the row must be rewritten rather than reported unchanged. Without this a
  // vocabulary change never reaches rows whose content hash had not moved.
  const prevAliases = (primary?.aliases ?? []).slice().sort().join('\u0001');
  const nextAliases = expectedAliases(payload).slice().sort().join('\u0001');
  if (
    primary && primary.is_active && prevHash === payload.metadata.contentHash
    && primary.title === payload.title && prevAliases === nextAliases
  ) {
    return 'UNCHANGED';
  }

  // Semantic vector for this revision. Computed before the write so the row is
  // never queryable with a stale vector; a provider outage falls back to the
  // local vectoriser inside embedText().
  const embedding = await embedText(`${payload.title} ${payload.content}`);
  // Alternative names, derived from the record's own title (§16). Recomputed on
  // every write for the same reason the vector is: a renamed record must not keep
  // answering to its old name.
  const aliases = mergeIntentAliases(payload);

  const now = new Date();
  if (primary) {
    await db.searchIndex.update({
      where: { id: primary.id },
      data: {
        tenant_id: payload.tenantId,
        title: payload.title.slice(0, 500),
        content: payload.content,
        embedding: payload.metadata as unknown as Prisma.InputJsonValue,
        vector: embedding.vector,
        vector_provider: embedding.provider,
        aliases,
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
        vector: embedding.vector,
        vector_provider: embedding.provider,
        aliases,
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
  await acquireEntityIndexLock(db, entityType, entityId);
  const existing = await db.searchIndex.findMany({
    where: { entity_type: entityType, entity_id: entityId },
    orderBy: { id: 'asc' },
    select: { id: true },
  });
  if (existing.length === 0) return;
  await db.searchIndex.update({
    where: { id: existing[0].id },
    data: { is_active: false, last_indexed_at: new Date() },
  });
  if (existing.length > 1) {
    await db.searchIndex.deleteMany({
      where: { id: { in: existing.slice(1).map((r) => r.id) } },
    });
  }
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
          contentHash: hashContent([
            doc.title,
            doc.slug,
            doc.status,
            String(isPublished),
            doc.published_at?.toISOString?.() ?? '',
            seo.metaDescription,
            bodyText,
          ]),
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
      const url = art.slug && hasValidStaticHelpSlug(art.slug) ? `/help/${art.slug}` : '/help';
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
      // Replies are part of the discussion a shopper may ask about ("what did
      // people say about X?"). The reply TEXT is indexed; the repliers' names
      // and ids are not, because a public thread is knowledge while its
      // participants are private data (§11).
      const replies = await (db as unknown as {
        forumPost?: { count: (args: unknown) => Promise<number>; findMany: (args: unknown) => Promise<Array<{ body: string; created_at: Date }>> };
      }).forumPost;
      const replyCount = replies?.count ? await replies.count({ where: { topic_id: topic.id } }).catch(() => 0) : 0;
      const recentReplies = replies?.findMany
        ? await replies.findMany({ where: { topic_id: topic.id }, orderBy: [{ created_at: 'desc' }], take: 3, select: { body: true, created_at: true } }).catch(() => [])
        : [];
      const replyText = recentReplies.map((reply) => stripMarkup(reply.body)).filter(Boolean).join(' ');
      const lastReplyAt = recentReplies[0]?.created_at?.toISOString?.() ?? null;
      return {
        entityType: 'FORUM_TOPIC',
        entityId: topic.id,
        tenantId: topic.tenant_id ?? null,
        title: topic.title,
        content: [topic.title, topic.category?.name ?? '', cleanBody, replyText].filter(Boolean).join(' '),
        isActive: true,
        metadata: {
          canonicalUrl: `/forum/${topic.id}`,
          contentType: 'forum_discussion',
          slug: topic.slug,
          excerpt: makeExcerpt(cleanBody),
          category: topic.category?.name ?? 'Community Forum',
          author,
          replyCount,
          lastReplyAt,
          publishedAt: topic.created_at?.toISOString?.() ?? null,
          navigationPath: `Community Forum → ${topic.category?.name ?? 'Discussions'} → ${topic.title}`,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([topic.title, topic.slug, cleanBody, topic.category?.slug, String(replyCount), replyText]),
        },
      };
    }

    case 'VENDOR_STORE': {
      const vp = await db.vendorProfile?.findUnique?.({ where: { id: entityId } });
      if (!vp) return null;
      const desc = stripMarkup(vp.business_description || vp.what_are_you_selling || `${vp.business_name} store on WMPC.`);
      // Public store policies the vendor configured (delivery, support channels,
      // legal pages, charges). Only PUBLIC-SAFE settings are read: payout and
      // password settings are never part of what the assistant may say.
      // NOTE: `vendor_store_settings.vendor_id` references `users.id` (the FK is
      // to User), NOT `vendor_profiles.id`. Reading it with the profile id
      // silently returned nothing, so no store policy ever reached the index.
      const settingRow = await db.vendorStoreSetting?.findUnique?.({ where: { vendor_id: vp.user_id } }).catch(() => null);
      const settings = (settingRow?.settings ?? {}) as Record<string, unknown>;
      const publicSettingText = (key: string, fields: string[]): string[] => {
        const value = settings[key];
        if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
        return fields
          .map((field) => (value as Record<string, unknown>)[field])
          .filter((raw): raw is string => typeof raw === 'string' && raw.trim().length > 0)
          .map((raw) => stripMarkup(raw));
      };
      const deliveryNotes = publicSettingText('DELIVERY', ['description', 'policy', 'areas', 'timeframe', 'fee']);
      const supportNotes = publicSettingText('SUPPORT_CHANNELS', ['email', 'phone', 'whatsapp', 'hours']);
      const legalNotes = publicSettingText('LEGAL_PAGES', ['returns', 'refunds', 'terms', 'privacy']);
      const chargeNotes = publicSettingText('CHARGES', ['description', 'note']);
      const policyText = [...deliveryNotes, ...supportNotes, ...legalNotes, ...chargeNotes].join(' ');
      return {
        entityType: 'VENDOR_STORE',
        entityId: vp.id,
        tenantId: vp.tenant_id ?? null,
        title: vp.business_name,
        content: [vp.business_name, vp.what_are_you_selling, desc, policyText].filter(Boolean).join(' '),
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
          verified: Boolean(vp.is_verified),
          deliveryPolicy: deliveryNotes.join(' '),
          supportChannels: supportNotes.join(' '),
          legalPolicies: legalNotes.join(' '),
          contentHash: hashContent([
            vp.business_name, vp.what_are_you_selling, desc, String(vp.is_verified),
            deliveryNotes.join(' '), supportNotes.join(' '), legalNotes.join(' '), chargeNotes.join(' '),
          ]),
        },
      };
    }

    case 'PRODUCT': {
      // A listing is knowledge a shopper asks about constantly ("how much is
      // this?", "is it in stock?"), so its synchronized record carries the live
      // price, stock, availability and vendor. Only publicly purchasable
      // statuses are active; anything else is deactivated immediately even
      // though the row still exists.
      const product = await db.product?.findUnique?.({
        where: { id: entityId },
        include: {
          category: { select: { id: true, name: true, parent: { select: { name: true } } } },
          vendor: { select: { vendor_profile: { select: { business_name: true, is_verified: true } } } },
        },
      });
      if (!product) return null;
      // Published rating summary. Reviews are a real part of what a shopper asks
      // about ("what do buyers say?"), and a review landing or a moderation
      // decision changes the answer — so it belongs in the record and its hash.
      const ratingRows = await (db as unknown as {
        review?: { aggregate?: (args: unknown) => Promise<{ _avg: { rating: number | null }; _count: { _all: number } }> };
      }).review?.aggregate?.({
        where: { product_id: product.id, status: 'PUBLISHED' },
        _avg: { rating: true },
        _count: { _all: true },
      }).catch(() => null);
      const ratingCount = Number(ratingRows?._count?._all ?? 0);
      const averageRating = ratingRows?._avg?.rating == null ? null : Math.round(Number(ratingRows._avg.rating) * 10) / 10;
      const purchasable = ['ACTIVE', 'PUBLISHED', 'OUT_OF_STOCK'].includes(String(product.status));
      const vendorName = product.vendor?.vendor_profile?.business_name ?? null;
      const inStock = Number(product.stock ?? 0) > 0 && String(product.status) !== 'OUT_OF_STOCK';
      const price = Number(product.price);
      const desc = stripMarkup(product.description || '');
      const url = `/products/${product.id}`;
      const availability = String(product.product_type) === 'SERVICE'
        ? 'service'
        : inStock ? 'in_stock' : 'out_of_stock';
      return {
        entityType: 'PRODUCT',
        entityId: product.id,
        tenantId: product.tenant_id ?? null,
        title: product.name,
        content: [product.name, product.slug, desc, product.category?.name ?? '', vendorName ?? '', String(price), ratingCount ? `rated ${averageRating} of 5 from ${ratingCount} reviews` : ''].filter(Boolean).join(' '),
        isActive: purchasable,
        metadata: {
          canonicalUrl: url,
          contentType: 'product',
          slug: product.slug,
          excerpt: makeExcerpt(desc || product.name),
          category: product.category?.name ?? null,
          parentCategory: product.category?.parent?.name ?? null,
          vendor: vendorName,
          vendorId: product.vendor_id ?? null,
          ratingCount,
          averageRating,
          price,
          currency: product.currency,
          stock: Number(product.stock ?? 0),
          availability,
          productStatus: String(product.status),
          featuredImage: null,
          publishedAt: product.created_at?.toISOString?.() ?? null,
          navigationPath: ['Products', product.category?.parent?.name, product.category?.name].filter(Boolean).join(' → '),
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          // Price and stock are part of the hash: a price or stock edit changes
          // the version, so the sync ledger records a new revision instead of
          // "UNCHANGED".
          contentHash: hashContent([
            product.name, product.slug, desc, String(price), product.currency,
            String(product.stock ?? 0), String(product.status), vendorName,
            product.category?.name ?? '', String(ratingCount), String(averageRating ?? ''),
          ]),
        },
      };
    }

    case 'EVENT': {
      const event = await db.event?.findUnique?.({ where: { id: entityId } });
      if (!event) return null;
      const live = ['PUBLISHED', 'LIVE'].includes(String(event.status)) && !event.cancelled_at;
      const desc = stripMarkup(event.description || '');
      const when = event.start_time?.toISOString?.() ?? null;
      return {
        entityType: 'EVENT',
        entityId: event.id,
        tenantId: event.tenant_id ?? null,
        title: event.title,
        content: [event.title, desc, event.location_name ?? '', when ? when.slice(0, 10) : ''].filter(Boolean).join(' '),
        isActive: live,
        metadata: {
          canonicalUrl: `/events/${event.id}`,
          contentType: 'event',
          slug: event.slug,
          excerpt: makeExcerpt(desc || event.title),
          eventStatus: String(event.status),
          startsAt: when,
          endsAt: event.end_time?.toISOString?.() ?? null,
          location: event.location_name ?? null,
          isVirtual: Boolean(event.is_virtual),
          featuredImage: event.cover_image_url ?? null,
          navigationPath: `Events → ${event.title}`,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([event.title, desc, String(event.status), when, event.location_name]),
        },
      };
    }

    case 'ANNOUNCEMENT': {
      const item = await db.announcement?.findUnique?.({ where: { id: entityId } });
      if (!item) return null;
      const body = stripMarkup(item.message || '');
      return {
        entityType: 'ANNOUNCEMENT',
        entityId: item.id,
        tenantId: item.tenant_id ?? null,
        title: item.title,
        content: [item.title, body, item.cta_text ?? ''].filter(Boolean).join(' '),
        isActive: String(item.status) === 'ACTIVE',
        metadata: {
          canonicalUrl: '/',
          contentType: 'announcement',
          excerpt: makeExcerpt(body || item.title),
          announcementStatus: String(item.status),
          priority: String(item.priority),
          publishedAt: (item as { published_at?: Date | null }).published_at?.toISOString?.() ?? null,
          navigationPath: 'Announcements',
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([item.title, body, String(item.status), String(item.priority)]),
        },
      };
    }

    case 'PROMOTION': {
      const promo = await db.promotion?.findUnique?.({ where: { id: entityId } });
      if (!promo) return null;
      const nowIso = now.getTime();
      const started = !promo.starts_at || promo.starts_at.getTime() <= nowIso;
      const notEnded = !promo.ends_at || promo.ends_at.getTime() >= nowIso;
      const active = Boolean(promo.is_active) && started && notEnded;
      const summary = `${promo.name} — ${String(promo.discount_type).toLowerCase().replace(/_/g, ' ')} ${Number(promo.discount_value)}`;
      return {
        entityType: 'PROMOTION',
        entityId: promo.id,
        tenantId: promo.tenant_id ?? null,
        title: promo.name,
        content: [promo.name, promo.slug, summary, promo.scope].filter(Boolean).join(' '),
        isActive: active,
        metadata: {
          canonicalUrl: '/deals',
          contentType: 'promotion',
          slug: promo.slug,
          excerpt: makeExcerpt(summary),
          discountType: String(promo.discount_type),
          discountValue: Number(promo.discount_value),
          scope: String(promo.scope),
          startsAt: promo.starts_at?.toISOString?.() ?? null,
          endsAt: promo.ends_at?.toISOString?.() ?? null,
          navigationPath: `Promotions → ${promo.name}`,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([promo.name, String(promo.discount_value), String(promo.is_active), promo.starts_at?.toISOString?.() ?? '', promo.ends_at?.toISOString?.() ?? '']),
        },
      };
    }

    default:
      return null;
  }
}

async function hydrateDurableSyncState(): Promise<void> {
  if (durableStateHydrated) return;
  await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
    if (!db.searchIndex) return;
    const row = await db.searchIndex.findFirst({
      where: { entity_type: SYNC_STATE_ENTITY_TYPE, entity_id: SYNC_STATE_ENTITY_ID },
      orderBy: { id: 'asc' },
    });
    if (!row) {
      durableStateHydrated = true;
      return;
    }
    const stored = (row.embedding ?? {}) as Partial<DurableWebsiteSyncState>;
    if (!lastFullReindexAt && typeof stored.lastFullReindexAt === 'string') {
      lastFullReindexAt = stored.lastFullReindexAt;
    }
    if (!lastSweepAt && typeof stored.lastSweepAt === 'string') {
      lastSweepAt = stored.lastSweepAt;
    }
    if (Array.isArray(stored.failures)) {
      for (const item of stored.failures) {
        if (!item?.key) continue;
        const current = failureRegistry.get(item.key);
        if (!current || new Date(item.lastFailedAt).getTime() > new Date(current.lastFailedAt).getTime()) {
          failureRegistry.set(item.key, item);
        }
      }
    }
    durableStateHydrated = true;
  }).catch(() => undefined);
}

async function persistDurableSyncState(): Promise<void> {
  const snapshot: DurableWebsiteSyncState = {
    lastFullReindexAt,
    lastSweepAt,
    failures: [...failureRegistry.values()].slice(-200),
  };
  await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
    if (!db.searchIndex) return;
    await acquireEntityIndexLock(db, SYNC_STATE_ENTITY_TYPE, SYNC_STATE_ENTITY_ID);
    const existing = await db.searchIndex.findMany({
      where: { entity_type: SYNC_STATE_ENTITY_TYPE, entity_id: SYNC_STATE_ENTITY_ID },
      orderBy: { id: 'asc' },
    });
    const now = new Date();
    if (existing.length > 0) {
      await db.searchIndex.update({
        where: { id: existing[0].id },
        data: {
          title: 'WMPC Website Content Sync State',
          content: `lastFullReindexAt=${lastFullReindexAt ?? 'none'} lastSweepAt=${lastSweepAt ?? 'none'}`,
          embedding: snapshot as unknown as Prisma.InputJsonValue,
          is_active: false,
          last_indexed_at: now,
        },
      });
      if (existing.length > 1) {
        await db.searchIndex.deleteMany({
          where: { id: { in: existing.slice(1).map((r) => r.id) } },
        });
      }
    } else {
      await db.searchIndex.create({
        data: {
          tenant_id: null,
          entity_type: SYNC_STATE_ENTITY_TYPE,
          entity_id: SYNC_STATE_ENTITY_ID,
          title: 'WMPC Website Content Sync State',
          content: `lastFullReindexAt=${lastFullReindexAt ?? 'none'} lastSweepAt=${lastSweepAt ?? 'none'}`,
          embedding: snapshot as unknown as Prisma.InputJsonValue,
          locale: 'en',
          is_active: false,
          last_indexed_at: now,
        },
      });
    }
  }).catch(() => undefined);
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
  void persistDurableSyncState();
  return entry;
}

function resolveFailureIfPresent(entityType: IndexedWebsiteEntityType, entityId: number): boolean {
  const key = `${entityType}:${entityId}`;
  const existing = failureRegistry.get(key);
  if (existing && existing.status !== 'RESOLVED') {
    failureRegistry.set(key, {
      ...existing,
      status: 'RESOLVED',
      lastFailedAt: new Date().toISOString(),
    });
    return true;
  }
  return false;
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
    // Return the payload with the outcome so the knowledge ledger records what
    // was actually stored (label, URL, vendor, content hash) without re-reading
    // the row or relying on mutation across the async callback boundary.
    const { status, payload: captured } = await withFreshTenantContext(
      websiteContentIndexPlatformContext(),
      async (db) => {
        if (event.action === 'DELETE' || event.action === 'UNPUBLISH') {
          await deactivateIndexRow(db, event.entityType, event.entityId);
          return { status: 'DEACTIVATED' as const, payload: null };
        }
        const payload = await buildEntityPayloadFromLiveDb(db, event.entityType, event.entityId, now);
        if (!payload) {
          await deactivateIndexRow(db, event.entityType, event.entityId);
          return { status: 'DEACTIVATED' as const, payload: null };
        }
        return { status: await upsertIndexRow(db, payload), payload };
      },
    );
    if (resolveFailureIfPresent(event.entityType, event.entityId)) {
      await persistDurableSyncState();
    }
    // §7 change tracking: every attempt is written to the ledger, including
    // "unchanged" (proof the sweep ran) and "deactivated" (proof the record was
    // withdrawn rather than silently dropped). Best-effort by design — a ledger
    // failure must never fail synchronization.
    await recordKnowledgeSync({
      entityType: event.entityType,
      entityId: event.entityId,
      action: event.action,
      status,
      tenantId: captured?.tenantId ?? null,
      label: captured?.title ?? null,
      canonicalUrl: captured?.metadata?.canonicalUrl ?? null,
      vendorId: (captured?.metadata as { vendorId?: number | null } | undefined)?.vendorId ?? null,
      contentHash: captured?.metadata?.contentHash ?? null,
      isPublished: status === 'INDEXED' || status === 'UNCHANGED',
    });
    return { status };
  } catch (error) {
    const failure = recordFailure(event, error);
    await recordKnowledgeSync({
      entityType: event.entityType,
      entityId: event.entityId,
      action: event.action,
      status: 'FAILED',
      tenantId: event.tenantId ?? null,
      error: error instanceof Error ? error.message : String(error),
      attempts: failure.attempts,
    });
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
 * Synchronize a vendor store when the caller only knows the vendor's USER id —
 * which is what `vendor_store_settings` and the storefront URL use. The index is
 * keyed by `vendor_profiles.id`, so the profile id is resolved first.
 */
export async function syncVendorStoreByUserId(userId: number): Promise<void> {
  try {
    const profileId = await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
      const profile = await db.vendorProfile?.findUnique?.({ where: { user_id: userId }, select: { id: true } });
      return profile?.id ?? null;
    });
    if (profileId) await notifyWebsiteContentChanged({ entityType: 'VENDOR_STORE', entityId: profileId, action: 'UPSERT' });
  } catch {
    // best-effort: the reconciliation sweep is the backstop
  }
}

/**
 * Fire-and-forget synchronization for call sites that run inside a transaction
 * and cannot await indexing (events, announcements, promotions).
 *
 * Deferred to the next macrotask so the surrounding transaction has committed
 * before the payload is read from the live row — indexing a row mid-transaction
 * would snapshot state that may still roll back. Failures are swallowed here
 * and left to `retryFailedWebsiteIndexOps` / the reconciliation sweep.
 */
export function scheduleWebsiteContentSync(event: WebsiteContentChangeEvent): void {
  const notify = () => {
    void notifyWebsiteContentChanged(event).catch(() => undefined);
  };
  // Inside a tenant transaction the row is not visible to any other connection
  // until COMMIT, so reading it from a deferral can see nothing and mark the
  // record withdrawn. `onPostCommit` guarantees the order; `setImmediate` is only
  // the fallback for call sites that are not inside a transaction at all.
  if (onPostCommit(notify)) return;
  setImmediate(notify);
}

/**
 * Retry pending failed indexing operations safely with bounded attempts.
 * Hydrates durable retry entries from PostgreSQL so server restarts and
 * separate API/worker containers converge without losing failed ops.
 */
export async function retryFailedWebsiteIndexOps(options: { force?: boolean; now?: Date } = {}): Promise<{
  attempted: number;
  succeeded: number;
  stillFailing: number;
}> {
  await hydrateDurableSyncState();
  const now = options.now ?? new Date();
  const pending = [...failureRegistry.values()].filter(
    (entry) =>
      entry.status === 'PENDING_RETRY' &&
      (options.force || new Date(entry.nextRetryAt).getTime() <= now.getTime()),
  );
  // Alert on anything that has exhausted its attempts, before retrying: the
  // operator should hear about a stuck record even if this pass fixes it.
  await raiseKnowledgeSyncAlerts([...failureRegistry.values()]).catch(() => undefined);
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
  if (pending.length > 0) {
    await persistDurableSyncState();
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
    const [posts, builderDocs] = await Promise.all([
      db.blogPost?.findMany?.({
        where: { published_at: { not: null } },
        select: { id: true, status: true, published_at: true },
      }) ?? [],
      db.builderDocument?.findMany?.({
        where: { published_at: { not: null }, kind: 'PAGE', is_template: false },
        select: { id: true, status: true, published_at: true },
      }) ?? [],
    ]);
    for (const p of posts) {
      const payload = await buildEntityPayloadFromLiveDb(db, 'BLOG_POST', p.id, now);
      if (!payload) continue;
      const outcome = await upsertIndexRow(db, payload);
      if (outcome === 'INDEXED') promoted += 1;
      else if (outcome === 'DEACTIVATED') deactivated += 1;
    }
    for (const doc of builderDocs) {
      const payload = await buildEntityPayloadFromLiveDb(db, 'BUILDER_PAGE', doc.id, now);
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
/**
 * Populate `aliases` for rows indexed before §16 existed.
 *
 * Only touches rows whose alias list is empty, so it is cheap to run on every
 * rebuild and never overwrites aliases with stale text after a rename.
 */
export async function backfillSearchAliases(batchSize = 500, options: { force?: boolean } = {}): Promise<{ updated: number; examined: number }> {
  return withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
    const rows = await db.searchIndex.findMany({
      where: options.force ? {} : { aliases: { isEmpty: true } },
      select: { id: true, title: true, entity_type: true, embedding: true },
      take: 5000,
      orderBy: { id: 'asc' },
    });
    let updated = 0;
    for (let index = 0; index < rows.length; index += batchSize) {
      const chunk = rows.slice(index, index + batchSize);
      for (const row of chunk) {
        const aliases = mergeIntentAliases({
          entityType: row.entity_type,
          title: row.title ?? '',
          metadata: (row.embedding ?? {}) as Record<string, unknown>,
        });
        if (!aliases.length) continue;
        await db.searchIndex.update({ where: { id: row.id }, data: { aliases } });
        updated += 1;
      }
    }
    return { updated, examined: rows.length };
  }).catch(() => ({ updated: 0, examined: 0 }));
}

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

  const activeKeysByType = new Map<IndexedWebsiteEntityType, Set<number>>();
  const markSeen = (type: IndexedWebsiteEntityType, id: number) => {
    let s = activeKeysByType.get(type);
    if (!s) {
      s = new Set<number>();
      activeKeysByType.set(type, s);
    }
    s.add(id);
  };

  const stagedPayloads = new Map<string, PreparedIndexPayload>();
  const stagePayload = (payload: PreparedIndexPayload | null) => {
    if (!payload) return;
    markSeen(payload.entityType, payload.entityId);
    stagedPayloads.set(`${payload.entityType}:${payload.entityId}`, payload);
  };

  // Phase A: Read authoritative snapshot + live DB entities in a single clean read pass
  await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
    // 1. Static Website Pages from authoritative snapshot + live filesystem overlay
    const liveOverlay = getLiveStaticWebsiteOverlay();
    const staticPages: Array<Record<string, unknown>> = [
      ...((publicSources as { pages?: Array<Record<string, unknown>> }).pages ?? []),
      ...(liveOverlay.extraPages as unknown as Array<Record<string, unknown>>),
    ];
    for (const sp of staticPages) {
      const href = String(sp.href ?? '');
      if (!isValidCanonicalWebsiteUrl(href)) continue;
      const synId = stableSyntheticId(`STATIC_PAGE:${href}`);
      const title = String(sp.title ?? href);
      const description = String(sp.description ?? '');
      const body = String(sp.content ?? description);
      const navLocs = Array.isArray(sp.navigationLocations) ? (sp.navigationLocations as string[]) : [];
      const storedVisibility = (sp.visibility as 'PUBLIC' | 'AUTHENTICATED' | 'ROLE_RESTRICTED') ?? 'PUBLIC';
      const storedRoles = Array.isArray(sp.allowedRoles) ? (sp.allowedRoles as string[]) : ['PUBLIC'];
      // Snapshot metadata can only be tightened here, never loosened.
      const { visibility, allowedRoles } = effectiveStaticPageAccess(href, storedVisibility, storedRoles);
      stagePayload({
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

    // 1b. Static & Live-Overlay Help Center Articles (`assistantPublicSources.json` + `helpCenter.ts`)
    const staticHelpArticles: Array<Record<string, unknown>> = [
      ...((publicSources as { help?: Array<Record<string, unknown>> }).help ?? []),
      ...(liveOverlay.extraHelpArticles as unknown as Array<Record<string, unknown>>),
    ];
    for (const h of staticHelpArticles) {
      const url = String(h.url ?? '');
      const title = String(h.title ?? '').trim();
      if (!title || !isValidCanonicalWebsiteUrl(url)) continue;
      const slug = String(h.slug ?? url.replace(/^\/help\//, ''));
      const excerpt = String(h.excerpt ?? title);
      const body = stripMarkup(String(h.body ?? excerpt));
      const category = String(h.category ?? 'Help Center');
      const synId = stableSyntheticId(`STATIC_HELP:${url}`);
      stagePayload({
        entityType: 'STATIC_HELP_ARTICLE',
        entityId: synId,
        tenantId: null,
        title,
        content: [title, excerpt, category, body, url].filter(Boolean).join(' '),
        isActive: true,
        metadata: {
          canonicalUrl: url,
          contentType: 'article',
          slug,
          excerpt: makeExcerpt(excerpt || body),
          category,
          navigationPath: `Help Center → ${category} → ${title}`,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([url, title, excerpt, category, body]),
        },
      });
    }

    // 2. Validated Internal Website Links (static + live overlay + dynamic CMS/blog links)
    const staticLinks: Array<Record<string, unknown>> = [
      ...((publicSources as { links?: Array<Record<string, unknown>> }).links ?? []),
      ...(liveOverlay.extraLinks as unknown as Array<Record<string, unknown>>),
    ];
    for (const lnk of staticLinks) {
      const url = String(lnk.url ?? '');
      const title = String(lnk.title ?? '');
      if (!title || !isValidCanonicalWebsiteUrl(url)) continue;
      const synId = stableSyntheticId(`WEBSITE_LINK:${url}::${title.toLowerCase()}`);
      const visibility = (lnk.visibility as 'PUBLIC' | 'AUTHENTICATED' | 'ROLE_RESTRICTED') ?? 'PUBLIC';
      const allowedRoles = Array.isArray(lnk.allowedRoles) ? (lnk.allowedRoles as string[]) : ['PUBLIC'];
      stagePayload({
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
      products,
      events,
      announcements,
      promotions,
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
      // Marketplace knowledge (Phase 2): the storefront's commerce records are
      // part of "everything published on the website", so the full
      // reconciliation must cover them too — otherwise a price or stock change
      // made while the API was down would never be re-indexed.
      db.product?.findMany?.({ select: { id: true } }) ?? [],
      db.event?.findMany?.({ select: { id: true } }) ?? [],
      db.announcement?.findMany?.({ select: { id: true } }) ?? [],
      db.promotion?.findMany?.({ select: { id: true } }) ?? [],
    ]);

    for (const row of pages) {
      stagePayload(await buildEntityPayloadFromLiveDb(db, 'WEBSITE_PAGE', row.id, now));
      if (row.status === 'PUBLISHED') {
        const blockLinks = extractInternalLinksFromJson(row.blocks, `/pages/${row.slug}`);
        for (const bl of blockLinks) {
          const synId = stableSyntheticId(`WEBSITE_LINK:${bl.url}::${bl.title.toLowerCase()}::cms:${row.id}`);
          stagePayload({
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
    for (const row of landingPages) stagePayload(await buildEntityPayloadFromLiveDb(db, 'LANDING_PAGE', row.id, now));
    for (const row of builderDocs) stagePayload(await buildEntityPayloadFromLiveDb(db, 'BUILDER_PAGE', row.id, now));
    for (const row of blogPosts) stagePayload(await buildEntityPayloadFromLiveDb(db, 'BLOG_POST', row.id, now));
    for (const row of helpArticles) stagePayload(await buildEntityPayloadFromLiveDb(db, 'HELP_ARTICLE', row.id, now));
    for (const row of faqItems) stagePayload(await buildEntityPayloadFromLiveDb(db, 'FAQ_ITEM', row.id, now));
    for (const row of kbArticles) stagePayload(await buildEntityPayloadFromLiveDb(db, 'KB_ARTICLE', row.id, now));
    for (const row of legalDocs) stagePayload(await buildEntityPayloadFromLiveDb(db, 'LEGAL_DOCUMENT', row.id, now));
    for (const row of productCats) stagePayload(await buildEntityPayloadFromLiveDb(db, 'PRODUCT_CATEGORY', row.id, now));
    for (const row of blogCats) stagePayload(await buildEntityPayloadFromLiveDb(db, 'BLOG_CATEGORY', row.id, now));
    for (const row of forumCats) stagePayload(await buildEntityPayloadFromLiveDb(db, 'FORUM_CATEGORY', row.id, now));
    for (const row of forumTopics) stagePayload(await buildEntityPayloadFromLiveDb(db, 'FORUM_TOPIC', row.id, now));
    for (const row of vendorStores) stagePayload(await buildEntityPayloadFromLiveDb(db, 'VENDOR_STORE', row.id, now));
    for (const row of products) stagePayload(await buildEntityPayloadFromLiveDb(db, 'PRODUCT', row.id, now));
    for (const row of events) stagePayload(await buildEntityPayloadFromLiveDb(db, 'EVENT', row.id, now));
    for (const row of announcements) stagePayload(await buildEntityPayloadFromLiveDb(db, 'ANNOUNCEMENT', row.id, now));
    for (const row of promotions) stagePayload(await buildEntityPayloadFromLiveDb(db, 'PROMOTION', row.id, now));
  });

  // Phase B: Write deterministically sorted bounded batches (eliminates lock-order inversions & 5s tx timeouts)
  const orderedPayloads = [...stagedPayloads.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, p]) => p);
  const BATCH_SIZE = 75;
  for (let i = 0; i < orderedPayloads.length; i += BATCH_SIZE) {
    const batch = orderedPayloads.slice(i, i + BATCH_SIZE);
    await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
      for (const payload of batch) {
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
      }
    });
  }

  // Phase C: Sweep & invalidate orphan `SearchIndex` rows under deterministic advisory lock order
  const orphanRows = await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
    if (!db.searchIndex) return [] as Array<{ id: number; entity_type: string; entity_id: number }>;
    const existingRows = await db.searchIndex.findMany({
      where: { entity_type: { in: [...ALL_WEBSITE_INDEX_ENTITY_TYPES] }, is_active: true },
      select: { id: true, entity_type: true, entity_id: true },
    });
    return existingRows
      .filter((row) => {
        const seen = activeKeysByType.get(row.entity_type as IndexedWebsiteEntityType);
        return !seen || !seen.has(row.entity_id);
      })
      .sort(
        (a, b) =>
          `${a.entity_type}:${a.entity_id}`.localeCompare(`${b.entity_type}:${b.entity_id}`) || a.id - b.id,
      );
  });

  for (let i = 0; i < orphanRows.length; i += BATCH_SIZE) {
    const batch = orphanRows.slice(i, i + BATCH_SIZE);
    await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
      if (!db.searchIndex) return;
      for (const row of batch) {
        await acquireEntityIndexLock(db, row.entity_type, row.entity_id);
        await db.searchIndex.update({
          where: { id: row.id },
          data: { is_active: false, last_indexed_at: now },
        });
        deactivated += 1;
      }
    });
  }

  lastFullReindexAt = now.toISOString();
  await persistDurableSyncState();
  // A rebuild writes `search_indexes` directly, so records that were already
  // present keep no per-record history. Seed the ledger for anything missing —
  // otherwise the console would report zero tracked records right after an
  // operator rebuild, which reads like total data loss.
  await backfillKnowledgeLedgerFromIndex();
  // Rows that were already present keep their previous vector; embed anything
  // missing so semantic retrieval covers the whole index after a rebuild.
  await backfillKnowledgeVectors();
  await backfillSearchAliases();
  return { indexed, unchanged, deactivated, byEntityType, reindexedAt: lastFullReindexAt };
}

/**
 * Incrementally index newly discovered runtime static Next.js pages, Help Center
 * articles, and internal links into PostgreSQL `SearchIndex` without waiting for
 * the 6-hour full reindex window.
 */
export async function syncLiveStaticOverlayToIndex(
  now = new Date(),
): Promise<{ indexed: number; unchanged: number }> {
  const overlay = getLiveStaticWebsiteOverlay();
  if (
    overlay.extraPages.length === 0 &&
    overlay.extraHelpArticles.length === 0 &&
    overlay.extraLinks.length === 0
  ) {
    return { indexed: 0, unchanged: 0 };
  }
  let indexed = 0;
  let unchanged = 0;
  await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
    for (const sp of overlay.extraPages) {
      if (!isValidCanonicalWebsiteUrl(sp.href)) continue;
      const res = await upsertIndexRow(db, {
        entityType: 'STATIC_PAGE',
        entityId: stableSyntheticId(`STATIC_PAGE:${sp.href}`),
        tenantId: null,
        title: sp.title,
        content: [sp.title, sp.pageTitle ?? '', sp.description, sp.content, sp.href].filter(Boolean).join(' '),
        isActive: true,
        metadata: {
          canonicalUrl: sp.href,
          contentType: 'page',
          slug: sp.href === '/' ? 'home' : sp.href.slice(1),
          excerpt: makeExcerpt(sp.description || sp.content),
          category: sp.group,
          navigationPath: sp.navigationLocations?.[0] ?? null,
          visibility: sp.visibility,
          allowedRoles: sp.allowedRoles,
          contentHash: hashContent([
            sp.href,
            sp.title,
            sp.description,
            sp.content,
            sp.visibility,
            sp.allowedRoles.join(','),
          ]),
        },
      });
      if (res === 'INDEXED') indexed += 1;
      else if (res === 'UNCHANGED') unchanged += 1;
    }

    for (const h of overlay.extraHelpArticles) {
      if (!isValidCanonicalWebsiteUrl(h.url)) continue;
      const body = stripMarkup(h.body || h.excerpt);
      const res = await upsertIndexRow(db, {
        entityType: 'STATIC_HELP_ARTICLE',
        entityId: stableSyntheticId(`STATIC_HELP:${h.url}`),
        tenantId: null,
        title: h.title,
        content: [h.title, h.excerpt, h.category, body, h.url].filter(Boolean).join(' '),
        isActive: true,
        metadata: {
          canonicalUrl: h.url,
          contentType: 'article',
          slug: h.slug,
          excerpt: makeExcerpt(h.excerpt || body),
          category: h.category,
          navigationPath: `Help Center → ${h.category} → ${h.title}`,
          visibility: 'PUBLIC',
          allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
          contentHash: hashContent([h.url, h.title, h.excerpt, h.category, body]),
        },
      });
      if (res === 'INDEXED') indexed += 1;
      else if (res === 'UNCHANGED') unchanged += 1;
    }

    for (const lnk of overlay.extraLinks) {
      if (!lnk.title || !isValidCanonicalWebsiteUrl(lnk.url)) continue;
      const res = await upsertIndexRow(db, {
        entityType: 'WEBSITE_LINK',
        entityId: stableSyntheticId(`WEBSITE_LINK:${lnk.url}::${lnk.title.toLowerCase()}`),
        tenantId: null,
        title: lnk.title,
        content: [lnk.title, lnk.destinationTitle, lnk.url, lnk.sourcePage ?? ''].filter(Boolean).join(' '),
        isActive: true,
        metadata: {
          canonicalUrl: lnk.url,
          contentType: 'link',
          excerpt: `${lnk.title} → ${lnk.destinationTitle}`,
          category: lnk.linkType,
          navigationPath: lnk.navigationPath ?? null,
          sourcePage: lnk.sourcePage ?? '',
          linkType: lnk.linkType,
          visibility: lnk.visibility,
          allowedRoles: lnk.allowedRoles,
          contentHash: hashContent([lnk.url, lnk.title, lnk.sourcePage ?? '', lnk.visibility]),
        },
      });
      if (res === 'INDEXED') indexed += 1;
      else if (res === 'UNCHANGED') unchanged += 1;
    }
  });
  void now;
  return { indexed, unchanged };
}

/**
 * Inspect current website content indexing coverage & synchronization status.
 */
export async function getWebsiteIndexingStatus(): Promise<{
  activeByEntityType: Record<string, number>;
  inactiveCount: number;
  totalActive: number;
  lastFullReindexAt: string | null;
  lastSweepAt: string | null;
  /**
   * Which embedding backend produced the stored vectors, and which one is
   * active now. Anything in `mismatched` cannot take part in retrieval until a
   * rebuild re-embeds it, because vectors from different spaces are not
   * comparable (§11) — so this has to be visible to an operator.
   */
  vectors: {
    activeBackend: string;
    semantic: boolean;
    storedByBackend: Record<string, number>;
    mismatched: number;
    engine: string;
    engineNote: string;
  };
  failures: {
    pendingRetry: number;
    exhausted: number;
    resolved: number;
    items: IndexingFailureRecord[];
  };
}> {
  await hydrateDurableSyncState();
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

  const engine = await vectorCapability();
  const vectors = await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
    const grouped = await db.searchIndex.groupBy({ by: ['vector_provider'], _count: { _all: true } });
    const storedByBackend: Record<string, number> = {};
    for (const row of grouped) storedByBackend[row.vector_provider ?? 'none'] = row._count._all;
    return storedByBackend;
  }).catch(() => ({} as Record<string, number>));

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
    lastSweepAt,
    vectors: (() => {
      const info = embeddingBackendInfo();
      const storedByBackend: Record<string, number> = {};
      for (const [key, value] of Object.entries(vectors)) storedByBackend[key] = value;
      const mismatched = Object.entries(storedByBackend)
        .filter(([key]) => key !== info.provider && key !== 'none')
        .reduce((total, [, value]) => total + value, 0);
      return {
        activeBackend: info.provider,
        semantic: info.semantic,
        storedByBackend,
        mismatched,
        engine: engine.engine,
        engineNote: engine.note,
      };
    })(),
    failures: {
      pendingRetry: failures.filter((f) => f.status === 'PENDING_RETRY').length,
      exhausted: failures.filter((f) => f.status === 'EXHAUSTED').length,
      resolved: failures.filter((f) => f.status === 'RESOLVED').length,
      items: failures,
    },
  };
}

const DEFAULT_FULL_REINDEX_INTERVAL_MS = 6 * 60 * 60 * 1000;
let syncSweepInFlight = false;

/**
 * Single-flight + cluster-coordinated background sweep wired into the WMPC worker
 * scheduler (`sweeps.job.ts`) and API fallback (`index.ts`).
 * - Coordinates across multi-replica deployments via PostgreSQL advisory lock +
 *   durable `WEBSITE_SYNC_STATE` lease (`minSweepIntervalMs`).
 * - Promotes due scheduled `BlogPost` and `BuilderDocument` entries into active
 *   `SearchIndex` rows and deactivates items rescheduled into the future.
 * - Retries due failed indexing operations persisted across restarts without duplicates.
 * - Executes cold-boot or periodic 6-hour full website reconciliation when
 *   `lastFullReindexAt` is null or stale, and syncs live filesystem overlays in between.
 */
export async function runWebsiteContentSyncSweep(
  options: { now?: Date; fullReindexIntervalMs?: number; minSweepIntervalMs?: number } = {},
): Promise<{
  skipped: boolean;
  skipReason?: 'in_flight' | 'cluster_lock_held' | 'recent_lease';
  fullReindexRan: boolean;
  overlayIndexed: number;
  scheduled: { promoted: number; deactivated: number };
  retried: { attempted: number; succeeded: number; stillFailing: number };
}> {
  if (syncSweepInFlight) {
    return {
      skipped: true,
      skipReason: 'in_flight',
      fullReindexRan: false,
      overlayIndexed: 0,
      scheduled: { promoted: 0, deactivated: 0 },
      retried: { attempted: 0, succeeded: 0, stillFailing: 0 },
    };
  }
  syncSweepInFlight = true;
  try {
    const now = options.now ?? new Date();
    const minSweepIntervalMs = options.minSweepIntervalMs ?? 0;

    // Cluster-wide non-blocking check + durable state hydration inside a quick tx
    const gate = await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
      if (typeof db.$queryRaw === 'function') {
        const lockRows = await db.$queryRaw<Array<{ locked: boolean }>>`
          SELECT pg_try_advisory_xact_lock(hashtext('wmpc_website_sync_sweep'), 1) AS locked
        `;
        if (!lockRows?.[0]?.locked) {
          return { proceed: false as const, reason: 'cluster_lock_held' as const };
        }
      }
      if (db.searchIndex) {
        const stateRow = await db.searchIndex.findFirst({
          where: { entity_type: SYNC_STATE_ENTITY_TYPE, entity_id: SYNC_STATE_ENTITY_ID },
          orderBy: { id: 'asc' },
        });
        const stored = (stateRow?.embedding ?? {}) as Partial<DurableWebsiteSyncState>;
        if (typeof stored.lastFullReindexAt === 'string') {
          if (
            !lastFullReindexAt ||
            new Date(stored.lastFullReindexAt).getTime() > new Date(lastFullReindexAt).getTime()
          ) {
            lastFullReindexAt = stored.lastFullReindexAt;
          }
        }
        if (typeof stored.lastSweepAt === 'string') {
          if (
            !lastSweepAt ||
            new Date(stored.lastSweepAt).getTime() > new Date(lastSweepAt).getTime()
          ) {
            lastSweepAt = stored.lastSweepAt;
          }
        }
        if (Array.isArray(stored.failures)) {
          for (const item of stored.failures) {
            if (!item?.key) continue;
            const current = failureRegistry.get(item.key);
            if (!current || new Date(item.lastFailedAt).getTime() > new Date(current.lastFailedAt).getTime()) {
              failureRegistry.set(item.key, item);
            }
          }
        }
        durableStateHydrated = true;

        if (
          minSweepIntervalMs > 0 &&
          lastSweepAt &&
          now.getTime() - new Date(lastSweepAt).getTime() < minSweepIntervalMs
        ) {
          return { proceed: false as const, reason: 'recent_lease' as const };
        }

        // Claim the lease timestamp immediately while holding the xact advisory lock
        lastSweepAt = now.toISOString();
        const snapshot: DurableWebsiteSyncState = {
          lastFullReindexAt,
          lastSweepAt,
          failures: [...failureRegistry.values()].slice(-200),
        };
        if (stateRow) {
          await db.searchIndex.update({
            where: { id: stateRow.id },
            data: {
              embedding: snapshot as unknown as Prisma.InputJsonValue,
              last_indexed_at: now,
            },
          });
        } else {
          await db.searchIndex.create({
            data: {
              tenant_id: null,
              entity_type: SYNC_STATE_ENTITY_TYPE,
              entity_id: SYNC_STATE_ENTITY_ID,
              title: 'WMPC Website Content Sync State',
              content: `lastFullReindexAt=${lastFullReindexAt ?? 'none'} lastSweepAt=${lastSweepAt}`,
              embedding: snapshot as unknown as Prisma.InputJsonValue,
              locale: 'en',
              is_active: false,
              last_indexed_at: now,
            },
          });
        }
      }
      return { proceed: true as const };
    });

    if (!gate.proceed) {
      return {
        skipped: true,
        skipReason: gate.reason,
        fullReindexRan: false,
        overlayIndexed: 0,
        scheduled: { promoted: 0, deactivated: 0 },
        retried: { attempted: 0, succeeded: 0, stillFailing: 0 },
      };
    }

    const intervalMs = options.fullReindexIntervalMs ?? DEFAULT_FULL_REINDEX_INTERVAL_MS;
    const needsFullReindex =
      lastFullReindexAt === null ||
      now.getTime() - new Date(lastFullReindexAt).getTime() >= intervalMs;

    let fullReindexRan = false;
    let overlayIndexed = 0;
    if (needsFullReindex) {
      await reindexAllWebsiteContent({ now });
      fullReindexRan = true;
    } else {
      const overlayRes = await syncLiveStaticOverlayToIndex(now);
      overlayIndexed = overlayRes.indexed;
    }

    const scheduled = await syncDueScheduledContent(now);
    const retried = await retryFailedWebsiteIndexOps({ now });
    lastSweepAt = now.toISOString();
    await persistDurableSyncState();

    return {
      skipped: false,
      fullReindexRan,
      overlayIndexed,
      scheduled,
      retried,
    };
  } finally {
    syncSweepInFlight = false;
  }
}

