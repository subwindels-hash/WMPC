import type { Prisma } from '@prisma/client';
import { withFreshTenantContext, type RequestContext } from '../config/database.js';
import publicSources from '../data/assistantPublicSources.json';
import {
  extractInternalLinksFromJson,
  extractVisibleJsonText,
  getLiveStaticWebsiteOverlay,
  hasValidStaticHelpSlug,
  isValidCanonicalWebsiteUrl,
} from './websiteContentIndex.service.js';

/**
 * WEBSITE CONTENT DISCOVERY ENGINE
 *
 * Authoritative content retrieval, ranking, summarization, category-tree
 * traversal, internal link lookup, and navigation hierarchy engine for the
 * WMPC AI orchestration system.
 *
 * Security & Grounding Invariants:
 * 1. Live database & CMS remain authoritative; `SearchIndex` never overrides
 *    live publication, scheduled-publish (`published_at <= now`), deletion, or
 *    role-permission boundaries.
 * 2. Backend RBAC (`callerRole` + `authenticated`) is enforced BEFORE any page,
 *    post, article, category, link, or navigation entry is returned.
 * 3. Every returned URL is validated against WMPC's canonical route registry
 *    — never guessed slugs, raw database IDs in customer prose, internal `/api/`
 *    endpoints, or broken links.
 */

export type WebsiteCallerRole =
  | 'PUBLIC'
  | 'CUSTOMER'
  | 'VENDOR'
  | 'DELIVERY'
  | 'ADMIN'
  | 'CONTROL_ADMIN'
  | 'SUPER_ADMIN';

export type WebsiteContentType =
  | 'page'
  | 'post'
  | 'article'
  | 'category'
  | 'subcategory'
  | 'tag'
  | 'link'
  | 'forum_discussion'
  | 'navigation'
  | 'vendor_store';

export interface DiscoveredWebsiteItem {
  title: string;
  contentType: WebsiteContentType;
  description: string;
  url: string;
  publishedAt?: string | null;
  category?: string | null;
  categorySlug?: string | null;
  parentCategory?: string | null;
  subcategories?: Array<{ title: string; url: string; description?: string }>;
  tags?: string[];
  author?: string | null;
  featuredImage?: string | null;
  navigationPath?: string | null;
  parentPage?: { title: string; url: string } | null;
  childPages?: Array<{ title: string; url: string }>;
  sourcePage?: string | null;
  linkType?: string | null;
  requiresAuth?: boolean;
  sourceKind:
    | 'static_page'
    | 'cms_page'
    | 'landing_page'
    | 'builder_page'
    | 'blog_post'
    | 'help_article'
    | 'faq'
    | 'kb_article'
    | 'legal_document'
    | 'product_category'
    | 'blog_category'
    | 'service_category'
    | 'forum_category'
    | 'forum_topic'
    | 'tag_topic'
    | 'internal_link'
    | 'navigation_menu'
    | 'vendor_store';
  /** Internal full plain-text body used only for summarization/follow-ups; never dumped raw. */
  fullText?: string;
  relevanceScore?: number;
}

export interface RestrictedAccessDenial {
  requestedTarget: string;
  requiredRoles: string[];
  reason: string;
}

export interface WebsiteDiscoveryOptions {
  query: string;
  types?: WebsiteContentType[];
  categoryFilter?: string;
  authorFilter?: string;
  tagFilter?: string;
  sortBy?: 'relevance' | 'latest' | 'oldest';
  publishedAfter?: Date;
  publishedBefore?: Date;
  limit?: number;
  callerRole?: string | null;
  authenticated?: boolean;
  now?: Date;
}

export interface WebsiteDiscoveryResult {
  items: DiscoveredWebsiteItem[];
  restrictedDenial?: RestrictedAccessDenial;
  brokenLinkRejected?: boolean;
  sourcesQueried: string[];
}

export function websiteDiscoveryPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'websiteContentDiscovery.public',
    requestId: undefined,
  };
}

interface StaticPageEntry {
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

interface StaticLinkEntry {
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

interface StaticHelpEntry {
  type: string;
  slug?: string;
  title: string;
  excerpt?: string;
  category?: string;
  categoryId?: string;
  body: string;
  url: string;
  keywords?: string[];
  links?: Array<{ label: string; href: string }>;
}

interface StaticServiceCategory {
  slug: string;
  name: string;
  summary: string;
  subcategories: string[];
  url: string;
  listingsUrl: string;
}

const SNAPSHOT_PAGES: StaticPageEntry[] = ((publicSources as unknown as { pages?: StaticPageEntry[] }).pages ?? []);
const SNAPSHOT_LINKS: StaticLinkEntry[] = ((publicSources as unknown as { links?: StaticLinkEntry[] }).links ?? []);
const SNAPSHOT_HELP: StaticHelpEntry[] = ((publicSources as unknown as { help?: StaticHelpEntry[] }).help ?? []);
const SNAPSHOT_SERVICE_CATS: StaticServiceCategory[] = (
  (publicSources as unknown as { serviceCategories?: StaticServiceCategory[] }).serviceCategories ?? []
);
const SNAPSHOT_MENUS = (publicSources as unknown as {
  menus?: {
    mainMenu?: Array<{ title: string; links: Array<{ label: string; href: string; authOnly?: boolean }> }>;
    footerColumns?: Array<{ title: string; links: Array<{ label: string; href: string; authOnly?: boolean }> }>;
    allPages?: Array<{ title: string; links: Array<{ label: string; href: string; authOnly?: boolean }> }>;
  };
}).menus ?? {};

const STATIC_PAGE_BY_HREF = new Map<string, StaticPageEntry>(SNAPSHOT_PAGES.map((p) => [p.href, p]));

function getEffectiveStaticPages(): StaticPageEntry[] {
  const overlay = getLiveStaticWebsiteOverlay();
  return overlay.extraPages.length > 0 ? [...SNAPSHOT_PAGES, ...overlay.extraPages] : SNAPSHOT_PAGES;
}

function getEffectiveStaticLinks(): StaticLinkEntry[] {
  const overlay = getLiveStaticWebsiteOverlay();
  return overlay.extraLinks.length > 0 ? [...SNAPSHOT_LINKS, ...overlay.extraLinks] : SNAPSHOT_LINKS;
}

function getEffectiveStaticHelp(): StaticHelpEntry[] {
  const overlay = getLiveStaticWebsiteOverlay();
  return overlay.extraHelpArticles.length > 0 ? [...SNAPSHOT_HELP, ...overlay.extraHelpArticles] : SNAPSHOT_HELP;
}

function getStaticPageByHref(href: string): StaticPageEntry | undefined {
  const fromSnap = STATIC_PAGE_BY_HREF.get(href);
  if (fromSnap) return fromSnap;
  return getLiveStaticWebsiteOverlay().extraPages.find((p) => p.href === href);
}

export function normalizeCallerRole(roleName?: string | null, authenticated = false): WebsiteCallerRole {
  if (!authenticated) return 'PUBLIC';
  const upper = String(roleName ?? '').trim().toUpperCase();
  if (upper === 'SUPER_ADMIN') return 'SUPER_ADMIN';
  if (upper === 'CONTROL_ADMIN') return 'CONTROL_ADMIN';
  if (upper === 'ADMIN' || upper === 'MODERATOR' || upper === 'SUPPORT') return 'ADMIN';
  if (upper === 'VENDOR' || upper === 'SELLER' || upper === 'MERCHANT') return 'VENDOR';
  if (upper === 'DELIVERY') return 'DELIVERY';
  if (upper === 'CUSTOMER') return 'CUSTOMER';
  return 'CUSTOMER';
}

export function canCallerAccess(
  visibility: 'PUBLIC' | 'AUTHENTICATED' | 'ROLE_RESTRICTED',
  allowedRoles: readonly string[],
  callerRole: WebsiteCallerRole,
  allowAuthPromptForPublic = true,
): { allowed: boolean; requiresAuth: boolean } {
  if (visibility === 'PUBLIC') {
    return { allowed: true, requiresAuth: false };
  }
  if (visibility === 'AUTHENTICATED') {
    if (callerRole === 'PUBLIC') {
      return { allowed: allowAuthPromptForPublic, requiresAuth: true };
    }
    return { allowed: allowedRoles.includes(callerRole), requiresAuth: false };
  }
  // ROLE_RESTRICTED — strictly withheld unless caller holds one of the required roles
  if (callerRole === 'PUBLIC') {
    return { allowed: false, requiresAuth: true };
  }
  return { allowed: allowedRoles.includes(callerRole), requiresAuth: false };
}

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'could', 'do', 'does',
  'for', 'from', 'get', 'give', 'go', 'have', 'how', 'i', 'in', 'into', 'is', 'it',
  'its', 'let', 'me', 'my', 'of', 'on', 'open', 'or', 'our', 'please', 'read',
  'see', 'send', 'show', 'take', 'tell', 'that', 'the', 'their', 'them', 'there',
  'these', 'this', 'those', 'to', 'under', 'up', 'us', 'view', 'want', 'what',
  'when', 'where', 'which', 'who', 'with', 'would', 'you', 'your', 'wmpc',
  'find', 'search', 'looking', 'look', 'browse', 'all', 'any', 'available',
]);

const CONTENT_NOISE_WORDS = new Set([
  'page', 'pages', 'post', 'posts', 'blog', 'blogs', 'article', 'articles',
  'link', 'links', 'url', 'section', 'menu', 'navigation', 'website', 'site',
  'latest', 'recent', 'newest', 'most', 'about', 'explain', 'summary', 'summarize', 'summarise',
]);

const IRREGULAR_STEMS: Record<string, string> = {
  categories: 'category',
  subcategories: 'subcategory',
  policies: 'policy',
  deliveries: 'delivery',
  technologies: 'technology',
  opportunities: 'opportunity',
  stories: 'story',
  accessories: 'accessory',
  companies: 'company',
  communities: 'community',
  activities: 'activity',
  appliances: 'appliance',
  businesses: 'business',
  addresses: 'address',
  statuses: 'status',
  centre: 'center',
  centres: 'center',
  summarise: 'summarize',
  registration: 'register',
  registering: 'register',
  registered: 'register',
  sellers: 'vendor',
  seller: 'vendor',
  suppliers: 'vendor',
  supplier: 'vendor',
  merchants: 'vendor',
  merchant: 'vendor',
  shipments: 'shipping',
  shipped: 'shipping',
  deliver: 'delivery',
  delivered: 'delivery',
  refunded: 'refund',
  refunds: 'refund',
  returned: 'return',
  returns: 'return',
};

const SYNONYM_MAP: Record<string, string[]> = {
  vendor: ['seller', 'store', 'supplier', 'merchant', 'sell'],
  sell: ['vendor', 'register', 'onboarding', 'store'],
  register: ['registration', 'signup', 'join', 'onboarding', 'create'],
  delivery: ['shipping', 'dispatch', 'courier', 'track', 'fulfillment'],
  shipping: ['delivery', 'dispatch', 'courier', 'fulfillment'],
  return: ['refund', 'dispute', 'exchange', 'returns'],
  refund: ['return', 'dispute', 'returns'],
  account: ['profile', 'settings', 'dashboard', 'details'],
  profile: ['account', 'settings', 'details'],
  help: ['support', 'care', 'faq', 'guide', 'assistance'],
  privacy: ['data', 'consent', 'gdpr', 'protection', 'policy'],
  appliance: ['home', 'kitchen', 'electronics', 'living'],
  electronics: ['tech', 'digital', 'gadgets', 'laptop', 'phone', 'computers'],
  fashion: ['clothing', 'apparel', 'shoes', 'wear', 'style', 'bags'],
  business: ['commerce', 'vendor', 'b2b', 'enterprise', 'opportunities', 'growth'],
  technology: ['tech', 'digital', 'ai', 'innovation', 'electronics', 'software'],
};

export function stemToken(word: string): string {
  const clean = word.toLowerCase().trim();
  if (!clean) return '';
  if (IRREGULAR_STEMS[clean]) return IRREGULAR_STEMS[clean];
  if (clean.length > 5 && clean.endsWith('ies')) {
    const candidate = `${clean.slice(0, -3)}y`;
    return IRREGULAR_STEMS[candidate] ?? candidate;
  }
  if (clean.length > 5 && clean.endsWith('ing')) {
    return clean.slice(0, -3);
  }
  if (clean.length > 4 && clean.endsWith('es') && !clean.endsWith('ses') && !clean.endsWith('xes')) {
    // Keep words like 'pages' -> 'page', 'shoes' -> 'shoe', 'guides' -> 'guide'
    if (clean.endsWith('ches') || clean.endsWith('shes') || clean.endsWith('zes')) {
      return clean.slice(0, -2);
    }
    return clean.slice(0, -1);
  }
  if (clean.length > 3 && clean.endsWith('s') && !clean.endsWith('ss') && !clean.endsWith('us')) {
    return clean.slice(0, -1);
  }
  return clean;
}

export function tokenizeForDiscovery(text: string, options: { keepContentTypeWords?: boolean } = {}): string[] {
  const raw = text
    .toLowerCase()
    .replace(/[^a-z0-9₦\s-]/g, ' ')
    .split(/[\s-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);

  const tokens: string[] = [];
  for (const word of raw) {
    if (STOP_WORDS.has(word)) continue;
    if (!options.keepContentTypeWords && CONTENT_NOISE_WORDS.has(word)) continue;
    const stemmed = stemToken(word);
    if (stemmed.length >= 2 && !STOP_WORDS.has(stemmed)) {
      if (!tokens.includes(stemmed)) tokens.push(stemmed);
    }
  }
  return tokens;
}

export function boundedEditDistance(a: string, b: string, maxDist = 2): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  const prev = new Array<number>(lb + 1);
  const curr = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j += 1) prev[j] = j;
  for (let i = 1; i <= la; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lb; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, prev[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= lb; j += 1) prev[j] = curr[j];
  }
  return prev[lb];
}

function splitWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((w) => w.length >= 2);
}

interface TextScoreDetail {
  score: number;
  matchedTokens: number;
  exactPhraseMatch: boolean;
  fuzzyMatched: boolean;
}

export function scoreCandidateAgainstQuery(
  candidate: {
    title: string;
    description?: string;
    body?: string;
    url?: string;
    category?: string | null;
    tags?: string[];
    author?: string | null;
    keywords?: string[];
  },
  rawQuery: string,
  queryTokens: string[],
): TextScoreDetail {
  if (queryTokens.length === 0) {
    return { score: 1, matchedTokens: 0, exactPhraseMatch: false, fuzzyMatched: false };
  }

  const lowerQuery = (rawQuery ?? '').toLowerCase().trim();
  const titleLower = (candidate.title ?? '').toLowerCase();
  const descLower = (candidate.description ?? '').toLowerCase();
  const bodyLower = (candidate.body ?? '').toLowerCase();
  const urlLower = (candidate.url ?? '').toLowerCase();
  const catLower = (candidate.category ?? '').toLowerCase();
  const authorLower = (candidate.author ?? '').toLowerCase();

  const titleStems = new Set(splitWords(titleLower).map(stemToken));
  const metaStems = new Set(
    [
      ...splitWords(catLower),
      ...splitWords(authorLower),
      ...(candidate.tags ?? []).flatMap(splitWords),
      ...(candidate.keywords ?? []).flatMap(splitWords),
      ...splitWords(urlLower.replace(/\//g, ' ')),
    ].map(stemToken),
  );
  const descStems = new Set(splitWords(descLower).map(stemToken));
  const bodyWords = splitWords(bodyLower).slice(0, 600);
  const bodyStems = new Set(bodyWords.map(stemToken));

  let score = 0;
  let matchedTokens = 0;
  let fuzzyMatched = false;

  const cleanTopicPhrase = queryTokens.join(' ');
  const exactPhraseMatch =
    (cleanTopicPhrase.length >= 4 && titleLower.includes(cleanTopicPhrase)) ||
    (lowerQuery.length >= 4 && titleLower === lowerQuery);

  if (titleLower === lowerQuery || titleLower === cleanTopicPhrase) {
    score += 45;
  } else if (exactPhraseMatch) {
    score += 26;
  } else if (cleanTopicPhrase.length >= 5 && (descLower.includes(cleanTopicPhrase) || bodyLower.includes(cleanTopicPhrase))) {
    score += 16;
  }

  for (const qToken of queryTokens) {
    let tokenPoints = 0;
    const synonyms = (SYNONYM_MAP[qToken] ?? []).map(stemToken);

    if (titleStems.has(qToken)) {
      tokenPoints = 14;
    } else if (metaStems.has(qToken)) {
      tokenPoints = 10;
    } else if (descStems.has(qToken)) {
      tokenPoints = 7;
    } else if (bodyStems.has(qToken)) {
      tokenPoints = 6;
    } else if (synonyms.some((syn) => titleStems.has(syn))) {
      tokenPoints = 9;
    } else if (synonyms.some((syn) => metaStems.has(syn) || descStems.has(syn))) {
      tokenPoints = 5;
    } else if (qToken.length >= 4) {
      const maxEdit = qToken.length >= 7 ? 2 : 1;
      for (const ts of titleStems) {
        if (ts.length >= 4 && boundedEditDistance(qToken, ts, maxEdit) <= maxEdit) {
          tokenPoints = 9;
          fuzzyMatched = true;
          break;
        }
      }
      if (tokenPoints === 0) {
        for (const ms of metaStems) {
          if (ms.length >= 4 && boundedEditDistance(qToken, ms, maxEdit) <= maxEdit) {
            tokenPoints = 6;
            fuzzyMatched = true;
            break;
          }
        }
      }
      if (tokenPoints === 0) {
        for (const bs of descStems) {
          if (bs.length >= 4 && boundedEditDistance(qToken, bs, maxEdit) <= maxEdit) {
            tokenPoints = 4;
            fuzzyMatched = true;
            break;
          }
        }
      }
      if (tokenPoints === 0) {
        for (const bs of bodyStems) {
          if (bs.length >= 5 && boundedEditDistance(qToken, bs, maxEdit) <= maxEdit) {
            tokenPoints = 4;
            fuzzyMatched = true;
            break;
          }
        }
      }
    }

    if (tokenPoints > 0) {
      matchedTokens += 1;
      score += tokenPoints;
    }
  }

  if (queryTokens.length > 1 && matchedTokens === queryTokens.length) {
    score += 12;
  }

  return { score, matchedTokens, exactPhraseMatch, fuzzyMatched };
}

export function stripCleanPlainText(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`{1,3}[^`]*`{1,3}/g, ' ')
    .replace(/^[#>*-]+\s+/gm, '')
    .replace(/[*~#]+/g, '')
    .replace(/(^|\s)_+|_+(\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildRelevantExcerpt(fullBody: string, queryTokens: string[], fallbackDesc = '', maxChars = 220): string {
  const cleanBody = stripCleanPlainText(fullBody);
  const cleanFallback = stripCleanPlainText(fallbackDesc);
  if (!cleanBody) return cleanFallback.slice(0, maxChars);

  if (queryTokens.length > 0) {
    const sentences = cleanBody.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [cleanBody];
    let bestSentence = '';
    let bestHits = 0;
    for (const sentence of sentences) {
      const stems = new Set(splitWords(sentence).map(stemToken));
      let hits = 0;
      for (const qt of queryTokens) {
        if (stems.has(qt)) hits += 2;
        else if ((SYNONYM_MAP[qt] ?? []).some((syn) => stems.has(stemToken(syn)))) hits += 1;
      }
      if (hits > bestHits) {
        bestHits = hits;
        bestSentence = sentence;
      }
    }
    if (bestHits > 0 && bestSentence) {
      if (bestSentence.length <= maxChars) return bestSentence;
      const cut = bestSentence.slice(0, maxChars);
      return `${cut.slice(0, Math.max(60, cut.lastIndexOf(' '))).trim()}…`;
    }
  }

  const base = cleanFallback || cleanBody;
  if (base.length <= maxChars) return base;
  const cut = base.slice(0, maxChars);
  const lastDot = cut.lastIndexOf('. ');
  if (lastDot >= 80) return cut.slice(0, lastDot + 1).trim();
  return `${cut.slice(0, Math.max(60, cut.lastIndexOf(' '))).trim()}…`;
}

/**
 * Extractive, grounded summarization of a retrieved page, post, or article.
 * Never fabricates claims or reveals raw IDs / internal endpoints.
 */
export function summarizeDiscoveredItem(item: DiscoveredWebsiteItem, focusQuery = ''): string {
  const sourceText = stripCleanPlainText(item.fullText || item.description || '');
  const focusTokens = tokenizeForDiscovery(focusQuery);
  const sentences = sourceText
    .match(/[^.!?]+[.!?]+|[^.!?]+$/g)
    ?.map((s) => s.trim())
    .filter((s) => s.length >= 12) ?? [];

  let chosen: string[];
  if (sentences.length <= 3) {
    chosen = sentences;
  } else if (focusTokens.length > 0) {
    const ranked = sentences
      .map((s, idx) => {
        const stems = new Set(splitWords(s).map(stemToken));
        const hits = focusTokens.reduce((acc, qt) => acc + (stems.has(qt) ? 3 : 0), 0);
        return { s, idx, score: hits + (idx === 0 ? 2 : 0) };
      })
      .sort((a, b) => b.score - a.score || a.idx - b.idx)
      .slice(0, 3)
      .sort((a, b) => a.idx - b.idx);
    chosen = ranked.map((r) => r.s);
  } else {
    chosen = sentences.slice(0, 3);
  }

  let summaryBody = chosen.join(' ').trim() || stripCleanPlainText(item.description);
  const truncated = summaryBody.length < sourceText.length || summaryBody.length > 420;
  if (summaryBody.length > 420) {
    const cut = summaryBody.slice(0, 420);
    summaryBody = `${cut.slice(0, Math.max(100, cut.lastIndexOf(' '))).trim()}…`;
  }

  const metaParts: string[] = [];
  if (item.category) metaParts.push(`Category: ${item.category}`);
  if (item.author) metaParts.push(`Author: ${item.author}`);
  if (item.publishedAt) metaParts.push(`Published: ${item.publishedAt.slice(0, 10)}`);
  const metaLine = metaParts.length > 0 ? ` (${metaParts.join(' · ')})` : '';
  const prefix =
    item.contentType === 'forum_discussion'
      ? `Community discussion "${item.title}"${metaLine} — community post, not an official WMPC policy: `
      : `${item.title}${metaLine}: `;
  const readMore = truncated ? ` Read more: ${item.url}` : ` Open: ${item.url}`;
  return `${prefix}${summaryBody}${readMore}`;
}

const SPECIAL_PAGE_ALIASES: Array<{ pattern: RegExp; href: string }> = [
  { pattern: /\babout\s+us\b|\babout\s+wmpc\b|\bwho\s+we\s+are\b/i, href: '/about' },
  { pattern: /\bgift\s*cards?\b|\bgift\s*kards?\b/i, href: '/gift-cards' },
  { pattern: /\bhelp\s+cent(?:re|er)\b|\bhelpp?\s+cent(?:re|er)\b|\bcustomer\s+support\s+page\b/i, href: '/help' },
  { pattern: /\bprivacy\s+polic(?:y|ies)\b|\bprivasy\s+polis(?:y|ies)\b/i, href: '/privacy' },
  { pattern: /\bterms?\s+(?:of\s+service|and\s+conditions)\b/i, href: '/terms' },
  { pattern: /\breturns?\s*(?:&|and)?\s*refunds?\s+page\b|\breturn\s+polic(?:y|ies)\b/i, href: '/returns' },
  { pattern: /\b(?:delivery|delivry|shipping)\s*(?:page|info|information|rates|say|says)?\b/i, href: '/shipping' },
  { pattern: /\bvendor\s+reg(?:istration|ister)\b|\bvendr\s+reg(?:istration|ister)\b|\bbecome\s+a\s+(?:vendor|seller)\b|\bseller\s+reg(?:istration|ister)\b/i, href: '/vendor/register' },
  { pattern: /\bsell\s+on\s+wmpc\b|\bstart\s+selling\b|\bopen\s+a\s+store\b/i, href: '/sell' },
  { pattern: /\bmanage\s+(?:my\s+)?account\b|\baccount\s+(?:details|settings|page)\b|\bmy\s+profile\b/i, href: '/profile' },
  { pattern: /\bmy\s+wallet\b|\bwallet\s+page\b/i, href: '/wallet' },
  { pattern: /\bmy\s+orders?\b|\border\s+history\b/i, href: '/orders' },
  { pattern: /\btrack\s+(?:an?\s+)?order\b/i, href: '/track-order' },
  { pattern: /\bcontact\s+us\b|\bcontact\s+page\b/i, href: '/contact' },
  { pattern: /\bfaq\s+page\b|\bfrequently\s+asked\s+questions\b/i, href: '/faq' },
  { pattern: /\bblog\s+page\b|\bwmpc\s+journal\b/i, href: '/blog' },
  { pattern: /\bforum\s+page\b|\bcommunity\s+forum\b/i, href: '/forum' },
  { pattern: /\bcategories\s+page\b|\ball\s+categories\b|\bshop\s+by\s+category\b/i, href: '/categories' },
];

function resolveParentAndChildren(
  entry: StaticPageEntry,
  callerRole: WebsiteCallerRole,
): {
  parentPage: { title: string; url: string } | null;
  childPages: Array<{ title: string; url: string }>;
} {
  let parentPage: { title: string; url: string } | null = null;
  if (entry.parentHref) {
    const parent = getStaticPageByHref(entry.parentHref);
    if (parent && canCallerAccess(parent.visibility, parent.allowedRoles, callerRole).allowed) {
      parentPage = { title: parent.title, url: parent.href };
    }
  }
  const childPages: Array<{ title: string; url: string }> = [];
  for (const ch of entry.childHrefs ?? []) {
    const child = getStaticPageByHref(ch);
    if (child && canCallerAccess(child.visibility, child.allowedRoles, callerRole).allowed) {
      childPages.push({ title: child.title, url: child.href });
    }
  }
  return { parentPage, childPages: childPages.slice(0, 6) };
}

/**
 * Check if the user explicitly asked for a restricted role-gated route
 * (e.g. Admin moderation queue page, Super Admin configuration page, Vendor dashboard)
 * that their authenticated role is NOT permitted to access.
 */
function checkRestrictedPageDenial(
  rawQuery: string,
  queryTokens: string[],
  callerRole: WebsiteCallerRole,
): RestrictedAccessDenial | undefined {
  if (callerRole === 'SUPER_ADMIN') return undefined;

  const restrictedMatches: Array<{ page: StaticPageEntry; score: number }> = [];
  for (const page of getEffectiveStaticPages()) {
    if (page.visibility !== 'ROLE_RESTRICTED') continue;
    const access = canCallerAccess(page.visibility, page.allowedRoles, callerRole, false);
    if (access.allowed) continue;

    const scored = scoreCandidateAgainstQuery(
      {
        title: page.title,
        description: page.description,
        url: page.href,
        keywords: page.keywords,
      },
      rawQuery,
      queryTokens,
    );
    const mentionsRolePrefix =
      (/\bsuper[\s-]?admin\b/i.test(rawQuery) && page.allowedRoles.includes('SUPER_ADMIN') && page.allowedRoles.length === 1) ||
      (/\badmin\b|\bmoderation\b|\bsearch[\s-]?quality\b|\blaunch[\s-]?readiness\b/i.test(rawQuery) &&
        page.href.startsWith('/dashboard/admin')) ||
      (/\bvendor\s+(?:dashboard|invoices?|payouts?|analytics|bulk[\s-]?upload|fulfillment|settlements?)\b|\bstore[\s-]?builder\b/i.test(rawQuery) &&
        (page.href.startsWith('/dashboard/vendor') || page.href.startsWith('/vendor/') || page.href.startsWith('/dashboard/store-builder'))) ||
      (/\bdelivery\s+dashboard\b/i.test(rawQuery) && page.href === '/dashboard/delivery');

    if (mentionsRolePrefix && scored.score >= 10) {
      restrictedMatches.push({ page, score: scored.score + 20 });
    }
  }

  restrictedMatches.sort((a, b) => b.score - a.score);
  const top = restrictedMatches[0];
  if (!top) return undefined;

  const roleLabel = top.page.allowedRoles.includes('SUPER_ADMIN') && top.page.allowedRoles.length === 1
    ? 'Super Admin'
    : top.page.allowedRoles.includes('VENDOR')
      ? 'Vendor'
      : top.page.allowedRoles.includes('DELIVERY')
        ? 'Delivery Partner'
        : 'Admin';

  return {
    requestedTarget: top.page.title,
    requiredRoles: top.page.allowedRoles,
    reason:
      callerRole === 'PUBLIC'
        ? `That ${roleLabel} workspace requires signing in with an authorized ${roleLabel} account.`
        : `Your current ${callerRole} role does not have permission to access ${roleLabel} pages.`,
  };
}

/**
 * Unified Website Content Discovery across all authoritative WMPC sources.
 */
export async function discoverWebsiteContent(options: WebsiteDiscoveryOptions): Promise<WebsiteDiscoveryResult> {
  const now = options.now ?? new Date();
  const limit = Math.min(Math.max(options.limit ?? 8, 1), 25);
  const callerRole = normalizeCallerRole(options.callerRole, Boolean(options.authenticated));
  const wantedTypes = options.types && options.types.length > 0 ? new Set(options.types) : null;
  const wants = (type: WebsiteContentType) => !wantedTypes || wantedTypes.has(type);

  const rawQuery = options.query.trim();
  const queryTokens = tokenizeForDiscovery(rawQuery);
  const keepTypeTokens = tokenizeForDiscovery(rawQuery, { keepContentTypeWords: true });
  const effectiveTokens = queryTokens.length > 0 ? queryTokens : keepTypeTokens;

  const sourcesQueried: string[] = [];
  const candidates: DiscoveredWebsiteItem[] = [];

  // Detect explicit URL / slug references that point to broken/non-existent internal paths
  let brokenLinkRejected = false;
  const explicitPathMatch = rawQuery.match(/(?:^|\s)(\/[a-zA-Z0-9/_-]+)(?:\s|$|\?)/);
  if (explicitPathMatch) {
    const candidatePath = explicitPathMatch[1];
    if (!isValidCanonicalWebsiteUrl(candidatePath)) {
      brokenLinkRejected = true;
    }
  }

  const restrictedDenial = checkRestrictedPageDenial(rawQuery, effectiveTokens, callerRole);

  // ---- 1. Static Pages (`assistantPublicSources.json`) ----
  if (wants('page') || wants('navigation')) {
    sourcesQueried.push('siteCatalog.pages');
    const aliasBoostHref = SPECIAL_PAGE_ALIASES.find((a) => a.pattern.test(rawQuery))?.href;

    for (const sp of getEffectiveStaticPages()) {
      if (!isValidCanonicalWebsiteUrl(sp.href)) continue;
      const access = canCallerAccess(sp.visibility, sp.allowedRoles, callerRole, true);
      if (!access.allowed) continue;

      const scored = scoreCandidateAgainstQuery(
        {
          title: sp.title,
          description: `${sp.pageTitle ?? ''} ${sp.description}`,
          body: sp.content,
          url: sp.href,
          category: sp.group,
          keywords: sp.keywords,
        },
        rawQuery,
        effectiveTokens,
      );

      let totalScore = scored.score;
      if (aliasBoostHref === sp.href) totalScore += 55;
      if (explicitPathMatch?.[1] === sp.href) totalScore += 60;

      if (totalScore >= 8) {
        const { parentPage, childPages } = resolveParentAndChildren(sp, callerRole);
        candidates.push({
          title: sp.title,
          contentType: wants('navigation') && !wants('page') ? 'navigation' : 'page',
          description: buildRelevantExcerpt(sp.content, effectiveTokens, sp.description),
          url: sp.href,
          category: sp.group,
          navigationPath: sp.navigationLocations?.[0] ?? `All Pages Directory → ${sp.group} → ${sp.title}`,
          parentPage,
          childPages,
          requiresAuth: access.requiresAuth,
          sourceKind: 'static_page',
          fullText: sp.content || sp.description,
          relevanceScore: totalScore,
        });
      }
    }
  }

  // ---- 2. Static Help Center Articles (`assistantPublicSources.json` + live overlay) ----
  if (wants('article') || wants('page')) {
    sourcesQueried.push('helpCenter.articles');
    for (const h of getEffectiveStaticHelp()) {
      if (!isValidCanonicalWebsiteUrl(h.url)) continue;
      if (
        options.categoryFilter &&
        !String(h.category ?? '').toLowerCase().includes(options.categoryFilter.toLowerCase())
      ) {
        continue;
      }
      const scored = scoreCandidateAgainstQuery(
        {
          title: h.title,
          description: h.excerpt ?? '',
          body: h.body,
          url: h.url,
          category: h.category ?? 'Help Center',
          keywords: h.keywords,
        },
        rawQuery,
        effectiveTokens,
      );
      const explicitMatch = explicitPathMatch?.[1] === h.url ? 60 : 0;
      const totalScore = scored.score + explicitMatch;
      if (totalScore >= 8 || (effectiveTokens.length === 0 && wants('article'))) {
        candidates.push({
          title: h.title,
          contentType: 'article',
          description: buildRelevantExcerpt(h.body, effectiveTokens, h.excerpt ?? ''),
          url: h.url,
          category: h.category ?? 'Help Center',
          tags: h.keywords ?? [],
          navigationPath: `Help Center → ${h.category ?? 'Support'} → ${h.title}`,
          sourceKind: 'help_article',
          fullText: h.body,
          relevanceScore: totalScore,
        });
      }
    }
  }

  // ---- 3. Static Service Categories & Subcategories ----
  if (wants('category') || wants('subcategory')) {
    sourcesQueried.push('serviceCategories');
    for (const sc of SNAPSHOT_SERVICE_CATS) {
      if (!isValidCanonicalWebsiteUrl(sc.url)) continue;
      const scored = scoreCandidateAgainstQuery(
        {
          title: sc.name,
          description: sc.summary,
          body: sc.subcategories.join(' '),
          url: sc.url,
          category: 'Professional Services',
          tags: sc.subcategories,
        },
        rawQuery,
        effectiveTokens,
      );
      const browseAll = effectiveTokens.length === 0;
      if (scored.score >= 7 || browseAll) {
        if (wants('subcategory') && !wants('category')) {
          for (const sub of sc.subcategories) {
            const subUrl = `/services/listings?serviceCategory=${encodeURIComponent(sc.slug)}&q=${encodeURIComponent(sub)}`;
            candidates.push({
              title: sub,
              contentType: 'subcategory',
              description: `${sub} under ${sc.name} professional services on WMPC.`,
              url: subUrl,
              category: sc.name,
              parentCategory: sc.name,
              navigationPath: `Services → ${sc.name} → ${sub}`,
              sourceKind: 'service_category',
              relevanceScore: scored.score + 4,
            });
          }
        } else {
          candidates.push({
            title: sc.name,
            contentType: 'category',
            description: `${sc.summary} Subcategories: ${sc.subcategories.join(', ')}.`,
            url: sc.url,
            category: 'Service Categories',
            subcategories: sc.subcategories.map((sub) => ({
              title: sub,
              url: `/services/listings?serviceCategory=${encodeURIComponent(sc.slug)}&q=${encodeURIComponent(sub)}`,
            })),
            navigationPath: `Main Menu → Services → ${sc.name}`,
            sourceKind: 'service_category',
            relevanceScore: browseAll ? 12 : scored.score,
          });
        }
      }
    }
  }

  // ---- 4. Validated Internal Links Graph ----
  if (wants('link') || wants('navigation')) {
    sourcesQueried.push('siteLinks.graph');
    const aliasBoostHref = SPECIAL_PAGE_ALIASES.find((a) => a.pattern.test(rawQuery))?.href;
    for (const lnk of getEffectiveStaticLinks()) {
      if (!isValidCanonicalWebsiteUrl(lnk.url)) continue;
      const access = canCallerAccess(lnk.visibility, lnk.allowedRoles, callerRole, true);
      if (!access.allowed) continue;

      const scored = scoreCandidateAgainstQuery(
        {
          title: lnk.title,
          description: lnk.destinationTitle,
          body: `${lnk.sourcePage ?? ''} ${lnk.navigationPath ?? ''}`,
          url: lnk.url,
          category: lnk.linkType,
        },
        rawQuery,
        effectiveTokens,
      );
      let totalScore = scored.score;
      if (aliasBoostHref && lnk.destinationPath === aliasBoostHref) totalScore += 50;
      if (lnk.linkType === 'navigation' || lnk.linkType === 'footer') totalScore += 3;

      if (totalScore >= 9) {
        const destPage = getStaticPageByHref(lnk.destinationPath);
        candidates.push({
          title: lnk.title,
          contentType: wants('navigation') && !wants('link') ? 'navigation' : 'link',
          description:
            destPage?.description ??
            `Direct WMPC link to ${lnk.destinationTitle}${lnk.sourcePage ? ` (referenced from ${lnk.sourcePage})` : ''}.`,
          url: lnk.url,
          category: lnk.linkType,
          navigationPath: lnk.navigationPath ?? destPage?.navigationLocations?.[0] ?? null,
          sourcePage: lnk.sourcePage ?? null,
          linkType: lnk.linkType,
          requiresAuth: access.requiresAuth,
          sourceKind: 'internal_link',
          relevanceScore: totalScore,
        });
      }
    }
  }

  // ---- 5. Live Authoritative Database & CMS Sources ----
  await withFreshTenantContext(websiteDiscoveryPlatformContext(), async (db: Prisma.TransactionClient) => {
    const dbTasks: Array<Promise<void>> = [];

    // 5a. CMS Pages, Landing Pages, Builder Pages & Legal Documents
    if (wants('page') || wants('link')) {
      sourcesQueried.push('cms.pages');
      dbTasks.push(
        (async () => {
          const [cmsPages, landingPages, builderDocs, legalDocs] = await Promise.all([
            db.page?.findMany?.({
              where: { status: 'PUBLISHED' },
              include: { blocks: { orderBy: { position: 'asc' } } },
              orderBy: { updated_at: 'desc' },
              take: 40,
            }) ?? [],
            db.landingPage?.findMany?.({
              where: { status: 'PUBLISHED' },
              orderBy: { updated_at: 'desc' },
              take: 30,
            }) ?? [],
            db.builderDocument?.findMany?.({
              where: { status: 'PUBLISHED', kind: 'PAGE', is_template: false },
              orderBy: { published_at: 'desc' },
              take: 30,
            }) ?? [],
            db.legalDocument?.findMany?.({
              where: { is_active: true, effective_at: { lte: now } },
              orderBy: { effective_at: 'desc' },
              take: 15,
            }) ?? [],
          ]);

          for (const page of cmsPages) {
            if (page.status !== 'PUBLISHED' || !page.slug) continue;
            const url = `/pages/${encodeURIComponent(page.slug)}`;
            if (!isValidCanonicalWebsiteUrl(url)) continue;
            const bodyText = (page.blocks ?? []).map((b) => extractVisibleJsonText(b.config)).filter(Boolean).join(' ');

            if (wants('page')) {
              const scored = scoreCandidateAgainstQuery(
                { title: page.title, body: bodyText, url },
                rawQuery,
                effectiveTokens,
              );
              const slugHit = explicitPathMatch?.[1] === url ? 65 : 0;
              if (scored.score + slugHit >= 6 || effectiveTokens.length === 0) {
                candidates.push({
                  title: page.title,
                  contentType: 'page',
                  description: buildRelevantExcerpt(bodyText, effectiveTokens, page.title),
                  url,
                  publishedAt: page.updated_at?.toISOString?.() ?? page.created_at?.toISOString?.() ?? null,
                  category: 'CMS Pages',
                  navigationPath: `Published Pages → ${page.title}`,
                  sourceKind: 'cms_page',
                  fullText: bodyText || page.title,
                  relevanceScore: scored.score + slugHit + 4,
                });
              }
            }

            if (wants('link')) {
              const blockLinks = extractInternalLinksFromJson(page.blocks, url);
              for (const bl of blockLinks) {
                if (!isValidCanonicalWebsiteUrl(bl.url)) continue;
                const destStatic = getStaticPageByHref(bl.url.split('?')[0]);
                if (destStatic && !canCallerAccess(destStatic.visibility, destStatic.allowedRoles, callerRole).allowed) {
                  continue;
                }
                const scored = scoreCandidateAgainstQuery(
                  { title: bl.title, description: page.title, url: bl.url },
                  rawQuery,
                  effectiveTokens,
                );
                if (scored.score >= 7) {
                  candidates.push({
                    title: bl.title,
                    contentType: 'link',
                    description: `Link on "${page.title}" (${url}) pointing to ${bl.url}.`,
                    url: bl.url,
                    sourcePage: url,
                    linkType: 'contextual',
                    sourceKind: 'internal_link',
                    relevanceScore: scored.score + 3,
                  });
                }
              }
            }
          }

          for (const lp of landingPages) {
            if (lp.status !== 'PUBLISHED' || !lp.slug || !wants('page')) continue;
            const url = `/pages/${encodeURIComponent(lp.slug)}`;
            if (!isValidCanonicalWebsiteUrl(url)) continue;
            const bodyText = extractVisibleJsonText(lp.blocks);
            const seoDesc =
              typeof (lp.seo as { description?: unknown } | null)?.description === 'string'
                ? String((lp.seo as { description: string }).description)
                : '';
            const scored = scoreCandidateAgainstQuery(
              { title: lp.title, description: seoDesc, body: bodyText, url },
              rawQuery,
              effectiveTokens,
            );
            if (scored.score >= 6) {
              candidates.push({
                title: lp.title,
                contentType: 'page',
                description: buildRelevantExcerpt(bodyText, effectiveTokens, seoDesc || lp.title),
                url,
                publishedAt: lp.updated_at?.toISOString?.() ?? null,
                category: 'Landing Pages',
                sourceKind: 'landing_page',
                fullText: `${seoDesc} ${bodyText}`.trim(),
                relevanceScore: scored.score + 3,
              });
            }
          }

          for (const doc of builderDocs) {
            if (
              doc.status !== 'PUBLISHED' ||
              !doc.published_tree ||
              (doc.published_at && doc.published_at > now) ||
              !wants('page')
            ) {
              continue;
            }
            const seo = (doc.seo ?? {}) as { metaDescription?: string; noindex?: boolean };
            if (seo.noindex) continue;
            const url = `/pages/${encodeURIComponent(doc.slug)}`;
            if (!isValidCanonicalWebsiteUrl(url)) continue;
            const bodyText = extractVisibleJsonText(doc.published_tree);
            const scored = scoreCandidateAgainstQuery(
              { title: doc.title, description: seo.metaDescription ?? '', body: bodyText, url },
              rawQuery,
              effectiveTokens,
            );
            if (scored.score >= 6) {
              candidates.push({
                title: doc.title,
                contentType: 'page',
                description: buildRelevantExcerpt(bodyText, effectiveTokens, seo.metaDescription || doc.title),
                url,
                publishedAt: doc.published_at?.toISOString?.() ?? null,
                category: 'Store & Experience Pages',
                sourceKind: 'builder_page',
                fullText: bodyText,
                relevanceScore: scored.score + 3,
              });
            }
          }

          for (const ld of legalDocs) {
            if (!ld.is_active || (ld.effective_at && ld.effective_at > now) || !wants('page')) continue;
            const upper = String(ld.type).toUpperCase();
            const url = upper.includes('PRIVACY')
              ? '/privacy'
              : upper.includes('RETURN') || upper.includes('REFUND')
                ? '/returns'
                : upper.includes('SHIPPING')
                  ? '/shipping'
                  : upper.includes('TERM')
                    ? '/terms'
                    : '/policies';
            const cleanBody = stripCleanPlainText(ld.body ?? '');
            const scored = scoreCandidateAgainstQuery(
              { title: ld.title, body: cleanBody, url, category: 'Legal & Policies' },
              rawQuery,
              effectiveTokens,
            );
            if (scored.score >= 8) {
              candidates.push({
                title: ld.title,
                contentType: 'page',
                description: buildRelevantExcerpt(cleanBody, effectiveTokens, ld.title),
                url,
                publishedAt: ld.effective_at?.toISOString?.() ?? null,
                category: 'Legal & Policies',
                navigationPath: `Policies & Legal → ${ld.title}`,
                sourceKind: 'legal_document',
                fullText: cleanBody,
                relevanceScore: scored.score + 2,
              });
            }
          }
        })(),
      );
    }

    // 5b. Blog Posts & Journal Articles (with category, author, tag, date & body search)
    if (wants('post') || wants('article') || wants('tag')) {
      sourcesQueried.push('blog.posts');
      dbTasks.push(
        (async () => {
          const posts =
            (await db.blogPost?.findMany?.({
              where: {
                status: 'PUBLISHED',
                OR: [{ published_at: null }, { published_at: { lte: now } }],
              },
              include: {
                category: { select: { id: true, name: true, slug: true } },
                author: { select: { first_name: true, last_name: true } },
              },
              orderBy: [{ published_at: 'desc' }, { created_at: 'desc' }],
              take: 60,
            })) ?? [];

          const cleanedCatFilter = (options.categoryFilter ?? '')
            .replace(/\s*\((?:blog|forum|help|service|product)\s+categor(?:y|ies)\)\s*$/i, '')
            .trim();
          const catFilterStem = cleanedCatFilter ? stemToken(cleanedCatFilter) : '';
          const catFilterRaw = cleanedCatFilter.toLowerCase();
          const authorFilterRaw = options.authorFilter?.toLowerCase().trim() ?? '';
          const tagFilterRaw = options.tagFilter?.toLowerCase().trim() ?? '';

          for (const post of posts) {
            // Double-verify live publication & schedule constraints (defense-in-depth for test mocks)
            if (post.status && post.status !== 'PUBLISHED') continue;
            if (post.published_at && new Date(post.published_at) > now) continue;
            if (!post.slug) continue;

            const url = `/blog/${encodeURIComponent(post.slug)}`;
            if (!isValidCanonicalWebsiteUrl(url)) continue;

            const catName = post.category?.name ?? null;
            const catSlug = post.category?.slug ?? null;
            const authorName =
              [post.author?.first_name, post.author?.last_name].filter(Boolean).join(' ').trim() || null;
            const tags = Array.isArray(post.tags) ? post.tags : [];
            const pubDate = post.published_at ? new Date(post.published_at) : post.created_at ? new Date(post.created_at) : null;

            if (options.publishedAfter && pubDate && pubDate < options.publishedAfter) continue;
            if (options.publishedBefore && pubDate && pubDate > options.publishedBefore) continue;

            if (catFilterRaw) {
              const catText = `${catName ?? ''} ${catSlug ?? ''} ${tags.join(' ')}`.toLowerCase();
              const catStems = new Set(splitWords(catText).map(stemToken));
              const matchesCat =
                catText.includes(catFilterRaw) ||
                (catFilterStem && catStems.has(catFilterStem)) ||
                (SYNONYM_MAP[catFilterStem] ?? []).some((syn) => catStems.has(stemToken(syn)));
              if (!matchesCat) continue;
            }

            if (authorFilterRaw && (!authorName || !authorName.toLowerCase().includes(authorFilterRaw))) {
              continue;
            }

            if (tagFilterRaw && !tags.some((t) => t.toLowerCase().includes(tagFilterRaw))) {
              continue;
            }

            const cleanBody = stripCleanPlainText(post.body ?? '');
            const cleanExcerpt = post.excerpt ? stripCleanPlainText(post.excerpt) : '';

            if (wants('tag') && !wants('post') && !wants('article')) {
              for (const tag of tags) {
                const tagScore = scoreCandidateAgainstQuery({ title: tag, category: catName }, rawQuery, effectiveTokens);
                if (tagScore.score >= 6 || effectiveTokens.length === 0) {
                  candidates.push({
                    title: `#${tag}`,
                    contentType: 'tag',
                    description: `Blog topic tag covering "${post.title}" and related WMPC articles.`,
                    url: `/blog?q=${encodeURIComponent(tag)}`,
                    category: catName ?? 'Blog Tags',
                    sourceKind: 'tag_topic',
                    relevanceScore: tagScore.score,
                  });
                }
              }
              continue;
            }

            const scored = scoreCandidateAgainstQuery(
              {
                title: post.title,
                description: cleanExcerpt,
                body: cleanBody,
                url,
                category: catName,
                tags,
                author: authorName,
              },
              rawQuery,
              effectiveTokens,
            );

            const slugHit = explicitPathMatch?.[1] === url ? 75 : 0;
            const isBrowseLatest =
              effectiveTokens.length === 0 &&
              (options.sortBy === 'latest' ||
                options.sortBy === 'oldest' ||
                Boolean(catFilterRaw) ||
                Boolean(authorFilterRaw) ||
                wants('post'));

            const totalScore = scored.score + slugHit + (isBrowseLatest ? 15 : 0);
            if (totalScore >= 5 || isBrowseLatest) {
              candidates.push({
                title: post.title,
                contentType: wants('article') && !wants('post') ? 'article' : 'post',
                description: buildRelevantExcerpt(cleanBody, effectiveTokens, cleanExcerpt || post.title),
                url,
                publishedAt: pubDate ? pubDate.toISOString() : null,
                category: catName,
                categorySlug: catSlug,
                tags,
                author: authorName,
                featuredImage: post.cover_image_url ?? null,
                navigationPath: catName ? `WMPC Blog → ${catName} → ${post.title}` : `WMPC Blog → ${post.title}`,
                sourceKind: 'blog_post',
                fullText: cleanBody,
                relevanceScore: totalScore,
              });
            }
          }
        })(),
      );
    }

    // 5c. DB Help Articles, FAQ Items & Knowledge Base Articles
    if (wants('article')) {
      sourcesQueried.push('cms.help_faq_kb');
      dbTasks.push(
        (async () => {
          const [dbHelp, dbFaq, dbKb] = await Promise.all([
            db.helpArticle?.findMany?.({ where: { is_published: true }, orderBy: { order: 'asc' }, take: 40 }) ?? [],
            db.faqItem?.findMany?.({ where: { is_published: true }, orderBy: { order: 'asc' }, take: 40 }) ?? [],
            db.knowledgeBaseArticle?.findMany?.({ orderBy: { created_at: 'desc' }, take: 30 }) ?? [],
          ]);

          for (const h of dbHelp) {
            if (h.is_published === false) continue;
            const url = h.slug && hasValidStaticHelpSlug(h.slug) ? `/help/${h.slug}` : '/help';
            const cleanBody = stripCleanPlainText(h.body ?? '');
            const scored = scoreCandidateAgainstQuery(
              { title: h.title, body: cleanBody, url, category: h.category ?? 'Help Center' },
              rawQuery,
              effectiveTokens,
            );
            if (scored.score >= 5) {
              candidates.push({
                title: h.title,
                contentType: 'article',
                description: buildRelevantExcerpt(cleanBody, effectiveTokens, h.title),
                url,
                publishedAt: h.created_at?.toISOString?.() ?? null,
                category: h.category ?? 'Help Center',
                navigationPath: `Help Center → ${h.title}`,
                sourceKind: 'help_article',
                fullText: cleanBody,
                relevanceScore: scored.score + 3,
              });
            }
          }

          for (const f of dbFaq) {
            if (f.is_published === false) continue;
            const cleanAnswer = stripCleanPlainText(f.answer ?? '');
            const scored = scoreCandidateAgainstQuery(
              { title: f.question, body: cleanAnswer, url: '/faq', category: f.category ?? 'FAQ' },
              rawQuery,
              effectiveTokens,
            );
            if (scored.score >= 5) {
              candidates.push({
                title: f.question,
                contentType: 'article',
                description: buildRelevantExcerpt(cleanAnswer, effectiveTokens, f.question),
                url: '/faq',
                publishedAt: f.created_at?.toISOString?.() ?? null,
                category: f.category ?? 'FAQ',
                navigationPath: 'Help Center → Frequently Asked Questions',
                sourceKind: 'faq',
                fullText: cleanAnswer,
                relevanceScore: scored.score + 2,
              });
            }
          }

          for (const kb of dbKb) {
            const cleanBody = stripCleanPlainText(kb.body ?? '');
            const scored = scoreCandidateAgainstQuery(
              { title: kb.title, body: cleanBody, url: '/learning-kb', tags: kb.tags ?? [] },
              rawQuery,
              effectiveTokens,
            );
            if (scored.score >= 6) {
              candidates.push({
                title: kb.title,
                contentType: 'article',
                description: buildRelevantExcerpt(cleanBody, effectiveTokens, kb.title),
                url: '/learning-kb',
                publishedAt: kb.created_at?.toISOString?.() ?? null,
                category: 'Knowledge Base',
                tags: kb.tags ?? [],
                navigationPath: `Knowledge Base → ${kb.title}`,
                sourceKind: 'kb_article',
                fullText: cleanBody,
                relevanceScore: scored.score + 2,
              });
            }
          }
        })(),
      );
    }

    // 5d. Product Categories (with full parent/subcategory hierarchy) & Blog Categories
    if (wants('category') || wants('subcategory')) {
      sourcesQueried.push('catalog.categories', 'blog.categories');
      dbTasks.push(
        (async () => {
          const [prodCats, blogCats] = await Promise.all([
            db.productCategory?.findMany?.({
              where: { is_active: true, OR: [{ parent_id: null }, { parent: { is_active: true } }] },
              include: {
                parent: { select: { id: true, name: true, slug: true, is_active: true } },
                children: { where: { is_active: true }, select: { id: true, name: true, slug: true } },
                _count: { select: { products: { where: { status: 'ACTIVE' } } } },
              },
              orderBy: { name: 'asc' },
            }) ?? [],
            db.blogCategory?.findMany?.({
              include: {
                _count: {
                  select: {
                    posts: {
                      where: {
                        status: 'PUBLISHED',
                        OR: [{ published_at: null }, { published_at: { lte: now } }],
                      },
                    },
                  },
                },
              },
              orderBy: { name: 'asc' },
              take: 40,
            }) ?? [],
          ]);

          const browseAll = effectiveTokens.length === 0;
          const subcategoriesOnly = wants('subcategory') && !wants('category');

          for (const cat of prodCats) {
            if (cat.is_active === false || (cat.parent && cat.parent.is_active === false)) continue;
            const children = (cat.children ?? []).map((ch) => ({
              title: ch.name,
              url: `/products?categoryId=${ch.id}`,
            }));
            const isSub = Boolean(cat.parent_id);
            const productCount = (cat as { _count?: { products?: number } })._count?.products ?? 0;

            if (subcategoriesOnly) {
              // User asked specifically for subcategories (e.g. "Find the subcategories under fashion")
              if (isSub && cat.parent) {
                const parentScored = scoreCandidateAgainstQuery(
                  { title: cat.parent.name, description: cat.name, tags: [cat.parent.slug] },
                  rawQuery,
                  effectiveTokens,
                );
                const selfScored = scoreCandidateAgainstQuery(
                  { title: cat.name, category: cat.parent.name, tags: [cat.slug] },
                  rawQuery,
                  effectiveTokens,
                );
                const combined = Math.max(parentScored.score, selfScored.score);
                if (combined >= 6 || browseAll) {
                  candidates.push({
                    title: cat.name,
                    contentType: 'subcategory',
                    description: `${cat.name} subcategory under ${cat.parent.name} on WMPC${productCount > 0 ? ` (${productCount} active product${productCount === 1 ? '' : 's'})` : ''}.`,
                    url: `/products?categoryId=${cat.id}`,
                    category: cat.parent.name,
                    parentCategory: cat.parent.name,
                    navigationPath: `Categories → ${cat.parent.name} → ${cat.name}`,
                    sourceKind: 'product_category',
                    relevanceScore: combined + 15,
                  });
                }
              } else if (!isSub && children.length > 0) {
                const parentScored = scoreCandidateAgainstQuery(
                  { title: cat.name, body: children.map((c) => c.title).join(' '), tags: [cat.slug] },
                  rawQuery,
                  effectiveTokens,
                );
                if (parentScored.score >= 6 || browseAll) {
                  for (const ch of children) {
                    candidates.push({
                      title: ch.title,
                      contentType: 'subcategory',
                      description: `${ch.title} subcategory under ${cat.name} on WMPC.`,
                      url: ch.url,
                      category: cat.name,
                      parentCategory: cat.name,
                      navigationPath: `Categories → ${cat.name} → ${ch.title}`,
                      sourceKind: 'product_category',
                      relevanceScore: parentScored.score + 14,
                    });
                  }
                }
              }
              continue;
            }

            const scored = scoreCandidateAgainstQuery(
              {
                title: cat.name,
                description: cat.parent?.name ?? '',
                body: children.map((c) => c.title).join(' '),
                tags: [cat.slug],
              },
              rawQuery,
              effectiveTokens,
            );
            if (scored.score >= 6 || browseAll) {
              const descParts = [
                isSub
                  ? `${cat.name} subcategory under ${cat.parent?.name ?? 'Marketplace Categories'}`
                  : `${cat.name} marketplace category`,
              ];
              if (children.length > 0) {
                descParts.push(`Subcategories: ${children.map((c) => c.title).join(', ')}`);
              }
              if (productCount > 0) {
                descParts.push(`${productCount} active product${productCount === 1 ? '' : 's'}`);
              }
              candidates.push({
                title: cat.name,
                contentType: isSub ? 'subcategory' : 'category',
                description: `${descParts.join(' · ')}.`,
                url: `/products?categoryId=${cat.id}`,
                category: isSub ? cat.parent?.name ?? 'Product Categories' : 'Product Categories',
                categorySlug: cat.slug,
                parentCategory: cat.parent?.name ?? null,
                subcategories: children,
                navigationPath: isSub
                  ? `Categories → ${cat.parent?.name} → ${cat.name}`
                  : `Main Menu → Marketplace → Categories → ${cat.name}`,
                sourceKind: 'product_category',
                relevanceScore: browseAll ? (isSub ? 14 : 20) : scored.score + 10,
              });
            }
          }

          if (!subcategoriesOnly) {
            for (const bc of blogCats) {
              const postCount = (bc as { _count?: { posts?: number } })._count?.posts ?? 0;
              const scored = scoreCandidateAgainstQuery(
                { title: bc.name, tags: [bc.slug], category: 'Blog Categories' },
                rawQuery,
                effectiveTokens,
              );
              if (scored.score >= 6 || browseAll) {
                candidates.push({
                  title: `${bc.name} (Blog Category)`,
                  contentType: 'category',
                  description: `Published WMPC blog articles in ${bc.name}${postCount > 0 ? ` (${postCount} published article${postCount === 1 ? '' : 's'})` : ''}.`,
                  url: `/blog?category=${encodeURIComponent(bc.slug)}`,
                  category: 'Blog Categories',
                  categorySlug: bc.slug,
                  navigationPath: `WMPC Blog → ${bc.name}`,
                  sourceKind: 'blog_category',
                  relevanceScore: browseAll ? 15 : scored.score + 6,
                });
              }
            }
          }
        })(),
      );
    }

    // 5e. Forum Categories & Community Discussions (strictly public/FREE communities)
    if (wants('forum_discussion') || wants('category')) {
      sourcesQueried.push('forum.discussions');
      dbTasks.push(
        (async () => {
          const [forumCats, forumTopics, forumReplies, communityPosts] = await Promise.all([
            wants('category') ? db.forumCategory?.findMany?.({ orderBy: { sort_order: 'asc' }, take: 20 }) ?? [] : [],
            wants('forum_discussion')
              ? db.forumTopic?.findMany?.({
                  include: {
                    category: { select: { name: true, slug: true } },
                    author: { select: { first_name: true, last_name: true } },
                  },
                  orderBy: [{ is_pinned: 'desc' }, { updated_at: 'desc' }],
                  take: 30,
                }) ?? []
              : [],
            wants('forum_discussion') && effectiveTokens.length > 0
              ? db.forumPost?.findMany?.({
                  include: { topic: { select: { id: true, title: true } } },
                  orderBy: { created_at: 'desc' },
                  take: 25,
                }) ?? []
              : [],
            wants('forum_discussion') && effectiveTokens.length > 0
              ? db.communityPost?.findMany?.({
                  where: {
                    product: {
                      status: 'ACTIVE',
                      community_extension: { is: { access_type: 'FREE' } },
                    },
                  },
                  include: {
                    product: {
                      select: {
                        id: true,
                        name: true,
                        community_extension: { select: { access_type: true } },
                      },
                    },
                  },
                  orderBy: { created_at: 'desc' },
                  take: 20,
                }) ?? []
              : [],
          ]);

          for (const fc of forumCats) {
            const scored = scoreCandidateAgainstQuery(
              { title: fc.name, description: fc.description ?? '', category: 'Community Forum' },
              rawQuery,
              effectiveTokens,
            );
            if (scored.score >= 7) {
              candidates.push({
                title: `${fc.name} (Forum)`,
                contentType: 'category',
                description: stripCleanPlainText(fc.description || `Community discussions in ${fc.name}.`),
                url: '/forum',
                category: 'Community Forum',
                navigationPath: `Community Forum → ${fc.name}`,
                sourceKind: 'forum_category',
                relevanceScore: scored.score + 4,
              });
            }
          }

          for (const topic of forumTopics) {
            const url = `/forum/${topic.id}`;
            if (!isValidCanonicalWebsiteUrl(url)) continue;
            const cleanBody = stripCleanPlainText(topic.body ?? '');
            const author = [topic.author?.first_name, topic.author?.last_name].filter(Boolean).join(' ') || null;
            const scored = scoreCandidateAgainstQuery(
              { title: topic.title, body: cleanBody, category: topic.category?.name ?? 'Forum', author },
              rawQuery,
              effectiveTokens,
            );
            if (scored.score >= 5 || (effectiveTokens.length === 0 && wants('forum_discussion'))) {
              candidates.push({
                title: topic.title,
                contentType: 'forum_discussion',
                description: buildRelevantExcerpt(cleanBody, effectiveTokens, topic.title),
                url,
                publishedAt: topic.created_at?.toISOString?.() ?? null,
                category: topic.category?.name ?? 'Community Forum',
                author,
                navigationPath: `Community Forum → ${topic.category?.name ?? 'Discussions'} → ${topic.title}`,
                sourceKind: 'forum_topic',
                fullText: cleanBody,
                relevanceScore: scored.score + 3,
              });
            }
          }

          for (const reply of forumReplies) {
            const url = `/forum/${reply.topic_id}`;
            if (!isValidCanonicalWebsiteUrl(url)) continue;
            const cleanBody = stripCleanPlainText(reply.body ?? '');
            const topicTitle = (reply as { topic?: { title?: string } }).topic?.title ?? 'Forum discussion';
            const scored = scoreCandidateAgainstQuery(
              { title: topicTitle, body: cleanBody, category: 'Forum Reply' },
              rawQuery,
              effectiveTokens,
            );
            if (scored.score >= 6) {
              candidates.push({
                title: `${topicTitle} (Reply)`,
                contentType: 'forum_discussion',
                description: buildRelevantExcerpt(cleanBody, effectiveTokens),
                url,
                publishedAt: reply.created_at?.toISOString?.() ?? null,
                category: 'Community Forum',
                sourceKind: 'forum_topic',
                fullText: cleanBody,
                relevanceScore: scored.score,
              });
            }
          }

          for (const cp of communityPosts) {
            const prod = (
              cp as {
                product_id: number;
                title?: string | null;
                product?: { id?: number; name?: string; community_extension?: { access_type?: string } | null };
              }
            ).product;
            if (prod?.community_extension?.access_type && prod.community_extension.access_type !== 'FREE') continue;
            const url = `/products/${cp.product_id}`;
            if (!isValidCanonicalWebsiteUrl(url)) continue;
            const cleanBody = stripCleanPlainText(cp.body ?? '');
            const title = cp.title || (prod?.name ? `${prod.name} Community Post` : 'Community Post');
            const scored = scoreCandidateAgainstQuery({ title, body: cleanBody }, rawQuery, effectiveTokens);
            if (scored.score >= 6) {
              candidates.push({
                title,
                contentType: 'forum_discussion',
                description: buildRelevantExcerpt(cleanBody, effectiveTokens),
                url,
                publishedAt: cp.created_at?.toISOString?.() ?? null,
                category: prod?.name ?? 'Communities',
                sourceKind: 'forum_topic',
                fullText: cleanBody,
                relevanceScore: scored.score,
              });
            }
          }
        })(),
      );
    }

    // 5f. Vendor Storefronts
    if (wants('vendor_store')) {
      sourcesQueried.push('vendors.storefronts');
      dbTasks.push(
        (async () => {
          const stores =
            (await db.vendorProfile?.findMany?.({
              orderBy: [{ is_verified: 'desc' }, { updated_at: 'desc' }],
              take: 30,
            })) ?? [];
          for (const st of stores) {
            const url = `/stores/${st.user_id}`;
            if (!isValidCanonicalWebsiteUrl(url)) continue;
            const desc = stripCleanPlainText(st.business_description || st.what_are_you_selling || '');
            const scored = scoreCandidateAgainstQuery(
              { title: st.business_name, description: st.what_are_you_selling, body: desc },
              rawQuery,
              effectiveTokens,
            );
            if (scored.score >= 6 || effectiveTokens.length === 0) {
              candidates.push({
                title: st.business_name,
                contentType: 'vendor_store',
                description: buildRelevantExcerpt(desc, effectiveTokens, `${st.business_name} storefront on WMPC.`),
                url,
                category: st.what_are_you_selling || 'Vendor Storefront',
                featuredImage: st.logo_url ?? null,
                publishedAt: st.created_at?.toISOString?.() ?? null,
                navigationPath: `Supplier Stores → ${st.business_name}`,
                sourceKind: 'vendor_store',
                relevanceScore: scored.score + (st.is_verified ? 3 : 0),
              });
            }
          }
        })(),
      );
    }

    await Promise.all(dbTasks);
  }).catch(() => {
    sourcesQueried.push('db.unavailable');
  });

  // ---- 6. Deduplicate by `(contentType, url)` keeping highest-scoring authoritative item ----
  const deduped = new Map<string, DiscoveredWebsiteItem>();
  for (const item of candidates) {
    if (!isValidCanonicalWebsiteUrl(item.url)) continue;
    const key = `${item.contentType === 'link' ? 'link' : 'item'}::${item.url}::${item.contentType === 'subcategory' ? item.title.toLowerCase() : ''}`;
    const existing = deduped.get(key);
    if (!existing || (item.relevanceScore ?? 0) > (existing.relevanceScore ?? 0)) {
      deduped.set(key, item);
    }
  }

  let sorted = [...deduped.values()];
  if (options.sortBy === 'latest') {
    sorted.sort((a, b) => {
      const da = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const dbTime = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      if (dbTime !== da) return dbTime - da;
      return (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0);
    });
  } else if (options.sortBy === 'oldest') {
    sorted.sort((a, b) => {
      const da = a.publishedAt ? new Date(a.publishedAt).getTime() : Number.MAX_SAFE_INTEGER;
      const dbTime = b.publishedAt ? new Date(b.publishedAt).getTime() : Number.MAX_SAFE_INTEGER;
      if (da !== dbTime) return da - dbTime;
      return (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0);
    });
  } else {
    sorted.sort((a, b) => {
      const diff = (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0);
      if (diff !== 0) return diff;
      const da = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const dbTime = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return dbTime - da;
    });
  }

  sorted = sorted.slice(0, limit);
  return {
    items: sorted,
    ...(restrictedDenial ? { restrictedDenial } : {}),
    ...(brokenLinkRejected ? { brokenLinkRejected: true } : {}),
    sourcesQueried: [...new Set(sourcesQueried)],
  };
}

/**
 * Explain where a page or section lives inside WMPC's real navigation structure
 * (Main Menu, Global Footer, All Pages Directory, and parent/child hierarchy).
 */
export function explainWebsiteNavigation(
  query: string,
  options: { callerRole?: string | null; authenticated?: boolean } = {},
): {
  explanation: string;
  destination: DiscoveredWebsiteItem | null;
  relatedItems: DiscoveredWebsiteItem[];
  restrictedDenial?: RestrictedAccessDenial;
} {
  const callerRole = normalizeCallerRole(options.callerRole, Boolean(options.authenticated));
  const tokens = tokenizeForDiscovery(query);
  const effectiveTokens = tokens.length > 0 ? tokens : tokenizeForDiscovery(query, { keepContentTypeWords: true });

  const restrictedDenial = checkRestrictedPageDenial(query, effectiveTokens, callerRole);
  if (restrictedDenial) {
    return {
      explanation: restrictedDenial.reason,
      destination: null,
      relatedItems: [],
      restrictedDenial,
    };
  }

  // If user asks broadly about the website menu / navigation structure itself
  if (effectiveTokens.length === 0 || /^\s*(?:what\s+is\s+in\s+the\s+menu|show\s+(?:me\s+)?(?:the\s+)?(?:main\s+)?menu|website\s+navigation|site\s+map)\s*\??$/i.test(query)) {
    const sections = (SNAPSHOT_MENUS.mainMenu ?? []).map((s) => `${s.title} (${s.links.map((l) => l.label).slice(0, 4).join(', ')})`);
    return {
      explanation: `WMPC’s main navigation is organised into ${sections.join('; ')}, plus the All Pages Directory at /all-pages.`,
      destination: {
        title: 'All Pages Directory',
        contentType: 'navigation',
        description: 'Browse every public section and page across Windels Marketplace Community.',
        url: '/all-pages',
        navigationPath: 'Header → All Pages Directory',
        sourceKind: 'navigation_menu',
      },
      relatedItems: [],
    };
  }

  const aliasHref = SPECIAL_PAGE_ALIASES.find((a) => a.pattern.test(query))?.href;
  const scoredPages: Array<{ page: StaticPageEntry; score: number; requiresAuth: boolean }> = [];

  for (const page of getEffectiveStaticPages()) {
    if (!isValidCanonicalWebsiteUrl(page.href)) continue;
    const access = canCallerAccess(page.visibility, page.allowedRoles, callerRole, true);
    if (!access.allowed) continue;

    const s = scoreCandidateAgainstQuery(
      {
        title: page.title,
        description: page.description,
        body: (page.navigationLocations ?? []).join(' '),
        url: page.href,
        keywords: page.keywords,
      },
      query,
      effectiveTokens,
    );
    const boost = aliasHref === page.href ? 55 : 0;
    const navBoost = (page.navigationLocations?.length ?? 0) > 0 ? 4 : 0;
    if (s.score + boost >= 8) {
      scoredPages.push({ page, score: s.score + boost + navBoost, requiresAuth: access.requiresAuth });
    }
  }

  scoredPages.sort((a, b) => b.score - a.score);
  const top = scoredPages[0];
  if (!top) {
    return {
      explanation: '',
      destination: null,
      relatedItems: [],
    };
  }

  const { parentPage, childPages } = resolveParentAndChildren(top.page, callerRole);
  const locations = top.page.navigationLocations ?? [];
  const navWhere =
    locations.length > 0
      ? `You can reach "${top.page.title}" from ${locations.slice(0, 2).join(' or ')}, or open ${top.page.href} directly.`
      : `"${top.page.title}" is located under the ${top.page.group} section (All Pages Directory → ${top.page.group} → ${top.page.title}) at ${top.page.href}.`;
  const authNote = top.requiresAuth ? ' Sign in first to access this account area.' : '';
  const hierarchyNote =
    childPages.length > 0
      ? ` Related sub-pages include ${childPages.slice(0, 3).map((c) => `${c.title} (${c.url})`).join(', ')}.`
      : parentPage && parentPage.url !== '/'
        ? ` It sits under ${parentPage.title} (${parentPage.url}).`
        : '';

  const destination: DiscoveredWebsiteItem = {
    title: top.page.title,
    contentType: 'navigation',
    description: top.page.description,
    url: top.page.href,
    category: top.page.group,
    navigationPath: locations[0] ?? `All Pages Directory → ${top.page.group} → ${top.page.title}`,
    parentPage,
    childPages,
    requiresAuth: top.requiresAuth,
    sourceKind: 'navigation_menu',
    relevanceScore: top.score,
  };

  const relatedItems: DiscoveredWebsiteItem[] = scoredPages.slice(1, 4).map((r) => ({
    title: r.page.title,
    contentType: 'navigation',
    description: r.page.description,
    url: r.page.href,
    category: r.page.group,
    navigationPath: r.page.navigationLocations?.[0] ?? `All Pages Directory → ${r.page.group} → ${r.page.title}`,
    requiresAuth: r.requiresAuth,
    sourceKind: 'navigation_menu',
    relevanceScore: r.score,
  }));

  return {
    explanation: `${navWhere} ${top.page.description}${hierarchyNote}${authNote}`.replace(/\s+/g, ' ').trim(),
    destination,
    relatedItems,
  };
}
