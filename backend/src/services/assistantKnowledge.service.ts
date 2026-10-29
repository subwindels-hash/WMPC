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
    return results.map(source => ({ ...source, body: plainText(source.body) })).filter(source => source.body.length > 0)
      .sort((a, b) => tokens.filter(token => b.title.toLowerCase().includes(token)).length - tokens.filter(token => a.title.toLowerCase().includes(token)).length).slice(0, 6);
  });
}

/** Extractive summary: every sentence is copied from retrieved content. */
export function summarizeSource(source: KnowledgeSource, query: string): string {
  const sentences = source.body.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [source.body];
  const tokens = meaningfulTokens(query);
  const ranked = sentences.map((text, index) => ({ text: text.trim(), index, score: tokens.filter(token => text.toLowerCase().includes(token)).length }));
  const selected = ranked.sort((a, b) => b.score - a.score || a.index - b.index).slice(0, 3).sort((a, b) => a.index - b.index);
  const excerpt = selected.map(sentence => sentence.text).join(' ');
  return `${['forum', 'reply', 'community'].includes(source.type) ? 'Community discussion (not an official WMPC policy) — ' : ''}${source.title}: ${excerpt.slice(0, 1400)}${excerpt.length > 1400 ? '… (excerpt; open the source for full text)' : ''}`;
}

export function searchWebsiteHelp(query: string): KnowledgeSource[] {
  const tokens = meaningfulTokens(query).filter(token => !['how', 'what', 'where', 'tell', 'about', 'policy'].includes(token));
  return publicSources.help.map((row, index) => ({ ...row, id: index + 1, score: tokens.reduce((sum, token) => sum + (row.title.toLowerCase().includes(token) || row.keywords.some(word => word.includes(token)) ? 5 : row.body.toLowerCase().includes(token) ? 1 : 0), 0) }))
    .filter(row => row.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);
}

export function retrieveNavigation(message: string) {
  const target = /wallet/i.test(message) ? '/wallet' : /profile|account details|personal details/i.test(message) ? '/profile' : /password|preferences|settings/i.test(message) ? '/settings' : /track|orders?/i.test(message) ? '/orders' : /vendor|seller|sell/i.test(message) ? '/vendor/register' : undefined;
  return publicSources.navigation.find(row => row.route === target);
}
