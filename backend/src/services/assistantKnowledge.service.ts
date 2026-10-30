import publicSources from '../data/assistantPublicSources.json';
import { Prisma } from '@prisma/client';
import { withFreshTenantContext } from '../config/database.js';
import { pageBuilderPlatformContext } from './pageBuilder.service.js';
import { meaningfulTokens } from './discoveryIntent.js';

export interface KnowledgeSource { type: string; id: number; title: string; body: string; url: string }
export interface ContentReference { type: 'page' | 'blog' | 'forum' | 'reply' | 'community' | 'product' | 'service'; key: string; parentKey?: string }

/** Only local, recognized WMPC paths. No arbitrary URL fetching / SSRF. */
export function contentReference(message: string): ContentReference | undefined {
  const named = message.match(/\b(community|forum) (?:post|reply)\s*#?\s*(\d+)\b/i);
  if (named) return { type: named[1].toLowerCase() === 'community' ? 'community' : 'reply', key: named[2] };
  const match = message.match(/(?:https?:\/\/[^\s/]+)?\/(pages|blog|forum|products|services\/listings|community)\/([a-z0-9_-]+)(?:[^\s#]*#(?:post|reply)-(\d+))?/i);
  if (!match) return;
  const full = match[0];
  if (/^https?:/.test(full)) {
    const url = new URL(full);
    if (!['windelslife.com', 'www.windelslife.com'].includes(url.hostname)) return;
  }
  const types: Record<string, ContentReference['type']> = { pages: 'page', blog: 'blog', forum: 'forum', products: 'product', 'services/listings': 'service', community: 'community' };
  if (match[3] && ['forum', 'products'].includes(match[1])) return { type: match[1] === 'forum' ? 'reply' : 'community', key: match[3], parentKey: match[2] };
  return { type: types[match[1].toLowerCase()], key: match[2] };
}

export function plainText(body: string): string {
  return body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

/** Extract only fields actually rendered by the CMS, never raw JSON metadata. */
export function blockText(config: Prisma.JsonValue): string {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return '';
  const keys = ['heading', 'subheading', 'body', 'text', 'title', 'quote', 'author', 'question', 'answer', 'q', 'a', 'ctaLabel', 'alt'];
  return [...keys.map(key => typeof config[key] === 'string' ? config[key] : ''),
    ...(Array.isArray(config.items) ? config.items.map(item => blockText(item)) : [])].filter(Boolean).join(' ');
}

/** Whole-word containment. Substring matching is what let "ok" match
 * "book"/"look" and surface wholly unrelated articles. */
export function containsToken(text: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Whole word, tolerant of ordinary inflection (return/returns/returning)
  // but never of substring embedding (ok in book/look still cannot match).
  return new RegExp(`\\b${escaped}(?:s|es|ed|ing)?\\b`, 'i').test(text);
}

/** Minimum relevance for a retrieved source to be shown at all. A title hit
 * (3) or two distinct body hits (2×1) pass; a single incidental body mention
 * of one token does not. Explicit references (exact slug/id) bypass this. */
export const MIN_KNOWLEDGE_RELEVANCE = 2;
export function knowledgeRelevance(source: Pick<KnowledgeSource, 'title' | 'body'>, query: string): number {
  const tokens = [...new Set(meaningfulTokens(query).filter(token => !['post', 'page', 'article', 'policy', 'summarize', 'summarise', 'about', 'tell', 'what'].includes(token)))];
  let score = 0;
  for (const token of tokens) {
    if (containsToken(source.title, token)) score += 3;
    else if (containsToken(source.body, token)) score += 1;
  }
  return score;
}

export function stripMarkdown(body: string): string {
  return plainText(body)
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Read-only public-content scope mirrors existing public CMS/forum APIs.
 * Publication and community-access predicates are mandatory even in this scope.
 * Never use this scope for users, memberships, messages, orders or balances.
 */
export async function retrieveKnowledge(query: string, reference?: ContentReference, officialOnly = false): Promise<KnowledgeSource[]> {
  const tokens = meaningfulTokens(query).filter(token => !['post', 'page', 'article', 'policy', 'summarize', 'summarise', 'about', 'tell', 'what'].includes(token)).slice(0, 8);
  if (!reference && !tokens.length) return [];
  return withFreshTenantContext(pageBuilderPlatformContext(), async db => {
    const results: KnowledgeSource[] = reference ? [] : searchWebsiteHelp(query);
    const stringMatch = (field: string) => tokens.map(token => ({ [field]: { contains: token, mode: 'insensitive' as const } }));
    if (!reference && /\b(categor(?:y|ies)|departments?)\b/i.test(query)) {
      const categories = await db.productCategory.findMany({ where: { is_active: true, products: { some: { status: 'ACTIVE' } } }, select: { id: true, name: true, slug: true, parent_id: true }, take: 20 });
      results.push(...categories.map(row => ({ type: 'category', id: row.id, title: row.name, body: `Marketplace category: ${row.name}. Browse its currently published listings.`, url: `/search?categoryId=${row.id}` })));
    }
    if (reference?.type === 'product' || reference?.type === 'service') {
      const row = await db.product.findFirst({ where: { id: Number(reference.key) || -1, status: 'ACTIVE', ...(reference.type === 'service' ? { product_type: 'SERVICE' } : {}) }, select: { id: true, name: true, description: true, price: true, currency: true, stock: true, product_type: true, category: { select: { name: true } }, vendor: { select: { vendor_profile: { select: { business_name: true } } } } } });
      if (row) results.push({ type: reference.type, id: row.id, title: row.name, body: `${row.description ?? ''} Price: ${row.currency} ${row.price}. ${row.product_type === 'SERVICE' ? 'Enquire with the provider about availability.' : `Stock: ${row.stock}.`} Category: ${row.category?.name ?? 'Not specified'}. Vendor: ${row.vendor.vendor_profile?.business_name ?? 'Not specified'}.`, url: row.product_type === 'SERVICE' ? `/services/listings/${row.id}` : `/products/${row.id}` });
    }
    if (!reference || reference.type === 'page') {
      const pages = await db.page.findMany({ where: { status: 'PUBLISHED', ...(reference ? { slug: reference.key } : { OR: [...stringMatch('title'), ...stringMatch('slug'), ...tokens.flatMap(token => ['body', 'heading', 'subheading', 'text', 'quote'].map(field => ({ blocks: { some: { config: { path: [field], string_contains: token } } } })))] }) }, include: { blocks: { orderBy: { position: 'asc' } } }, take: 5 });
      for (const page of pages) results.push({ type: 'page', id: page.id, title: page.title, body: page.blocks.map(block => blockText(block.config)).join('\n'), url: `/pages/${page.slug}` });
    }
    if (!reference || reference.type === 'blog') {
      const posts = await db.blogPost.findMany({ where: { status: 'PUBLISHED', AND: [{ OR: [{ published_at: null }, { published_at: { lte: new Date() } }] }], ...(reference ? { slug: reference.key } : { OR: [...stringMatch('title'), ...stringMatch('body')] }) }, take: 5 });
      for (const post of posts) results.push({ type: 'blog', id: post.id, title: post.title, body: post.body, url: `/blog/${post.slug}` });
    }
    if (!reference) {
      const help = await db.helpArticle.findMany({ where: { is_published: true, OR: [...stringMatch('title'), ...stringMatch('body')] }, take: 3 });
      const faq = await db.faqItem.findMany({ where: { is_published: true, OR: [...stringMatch('question'), ...stringMatch('answer')] }, take: 3 });
      results.push(...help.map(row => ({ type: 'help', id: row.id, title: row.title, body: row.body, url: '/help' })), ...faq.map(row => ({ type: 'faq', id: row.id, title: row.question, body: row.answer, url: '/help' })));
    }
    if ((!reference && !officialOnly) || reference?.type === 'forum') {
      const topics = await db.forumTopic.findMany({ where: reference ? { id: Number(reference.key) || -1 } : { OR: [...stringMatch('title'), ...stringMatch('body')] }, select: { id: true, title: true, body: true }, take: 5 });
      results.push(...topics.map(row => ({ type: 'forum', ...row, url: `/forum/${row.id}` })));
    }
    if ((!reference && !officialOnly) || reference?.type === 'reply') {
      const replies = await db.forumPost.findMany({ where: reference ? { id: Number(reference.key) || -1, ...(reference.parentKey ? { topic_id: Number(reference.parentKey) || -1 } : {}) } : { OR: stringMatch('body') }, select: { id: true, body: true, topic_id: true, topic: { select: { title: true } } }, take: 3 });
      results.push(...replies.map(row => ({ type: 'reply', id: row.id, title: `Reply: ${row.topic.title}`, body: row.body, url: `/forum/${row.topic_id}#post-${row.id}` })));
    }
    if ((!reference && !officialOnly) || reference?.type === 'community') {
      // Fail closed for PAID / INVITE / missing access configuration. Never
      // infer membership from caller-supplied context or public API behavior.
      const posts = await db.communityPost.findMany({ where: { product: { status: 'ACTIVE', community_extension: { is: { access_type: 'FREE' } } }, ...(reference ? { id: Number(reference.key) || -1, ...(reference.parentKey ? { product_id: Number(reference.parentKey) || -1 } : {}) } : { OR: [...stringMatch('title'), ...stringMatch('body')] }) }, select: { id: true, title: true, body: true, product_id: true }, take: 5 });
      results.push(...posts.map(row => ({ type: 'community', id: row.id, title: row.title ?? 'Community discussion', body: row.body, url: `/products/${row.product_id}` })));
    }
    // Relevance gate: without an explicit reference, a source is only shown
    // when it genuinely matches the query (whole-word). This stops fallback
    // dumps of unrelated Help/blog/forum content for weak or empty queries.
    return results.map(source => ({ ...source, body: plainText(source.body) })).filter(source => source.body.length > 0)
      .map(source => ({ source, score: knowledgeRelevance(source, query) }))
      .filter(row => reference ? true : row.score >= MIN_KNOWLEDGE_RELEVANCE)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map(row => row.source);
  });
}

/**
 * Extractive summary: every sentence is copied from retrieved content, but
 * only sentences relevant to the question (or, for an explicit summary
 * request, the opening ones). Markdown is stripped, the excerpt is short,
 * whole sentences are kept, and a truncated excerpt always says so and
 * points to the source instead of masquerading as the complete article.
 */
export function summarizeSource(source: KnowledgeSource, query: string): string {
  const clean = stripMarkdown(source.body);
  const sentences = (clean.match(/[^.!?]+[.!?]+/g) ?? [clean]).map(text => text.trim()).filter(Boolean);
  const tokens = [...new Set(meaningfulTokens(query))];
  const ranked = sentences.map((text, index) => ({ text, index, score: tokens.filter(token => containsToken(text, token)).length }));
  const relevant = ranked.filter(row => row.score > 0).sort((a, b) => b.score - a.score || a.index - b.index).slice(0, 2).sort((a, b) => a.index - b.index);
  const selected = (relevant.length ? relevant : ranked.slice(0, 2)).map(row => row.text);
  let excerpt = selected.join(' ');
  const truncated = excerpt.length < clean.length;
  if (excerpt.length > 420) {
    const cut = excerpt.slice(0, 420);
    const boundary = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(' '));
    excerpt = `${cut.slice(0, boundary > 120 ? boundary : cut.length).trim()}…`;
  }
  const prefix = ['forum', 'reply', 'community'].includes(source.type) ? 'Community discussion (not an official WMPC policy) — ' : '';
  return `${prefix}${source.title}: ${excerpt}${truncated || excerpt.endsWith('…') ? ` Read more: ${source.url}` : ''}`;
}

/**
 * The marketplace's own category tree — the departments that currently have
 * published listings. Used by the website-comprehension answers so a question
 * about "categories" names the real departments instead of only the site's
 * menu groups.
 */
export async function retrieveMarketplaceCategories(limit = 12): Promise<Array<{ id: number; name: string; url: string }>> {
  return withFreshTenantContext(pageBuilderPlatformContext(), async db => {
    const rows = await db.productCategory.findMany({
      where: { is_active: true, products: { some: { status: 'ACTIVE' } } },
      select: { id: true, name: true, slug: true, parent_id: true },
      orderBy: { name: 'asc' },
      take: limit,
    });
    return rows.map(row => ({ id: row.id, name: row.name, url: `/search?categoryId=${row.id}` }));
  });
}

export function searchWebsiteHelp(query: string): KnowledgeSource[] {
  const tokens = meaningfulTokens(query).filter(token => !['how', 'what', 'where', 'tell', 'about', 'policy'].includes(token));
  return publicSources.help.map((row, index) => ({ ...row, id: index + 1, score: tokens.reduce((sum, token) => sum + (containsToken(row.title, token) || row.keywords.some(word => containsToken(word, token) || containsToken(token, word) && word.length > 2) ? 5 : containsToken(row.body, token) ? 1 : 0), 0) }))
    .filter(row => row.score >= 5).sort((a, b) => b.score - a.score).slice(0, 3);
}

export function retrieveNavigation(message: string) {
  const target = /wallet/i.test(message) ? '/wallet' : /profile|account details|personal details/i.test(message) ? '/profile' : /password|preferences|settings/i.test(message) ? '/settings' : /track|orders?/i.test(message) ? '/orders' : /vendor|seller|sell/i.test(message) ? '/vendor/register' : undefined;
  return publicSources.navigation.find(row => row.route === target);
}
