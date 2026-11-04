import publicSources from '../data/assistantPublicSources.json';
import { embeddingBackendInfo, semanticKnowledgeSearch } from './knowledgeEmbedding.service.js';
import { Prisma } from '@prisma/client';
import { withFreshTenantContext } from '../config/database.js';
import { pageBuilderPlatformContext } from './pageBuilder.service.js';
import { meaningfulTokens } from './discoveryIntent.js';
import { resolveCategoryNames } from './categoryNaming.service.js';
import { explainWebsiteNavigation } from './websiteContentDiscovery.service.js';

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

function normalizedInflectionStems(token: string): string[] {
  const lower = token.toLowerCase().trim();
  const candidates = new Set<string>([lower]);
  if (lower.length >= 5 && lower.endsWith('ies')) {
    candidates.add(`${lower.slice(0, -3)}y`);
  } else if (lower.length >= 4 && lower.endsWith('y') && !/[aeiou]y$/.test(lower)) {
    candidates.add(`${lower.slice(0, -1)}ies`);
  }
  if (lower.length >= 5 && lower.endsWith('es')) {
    candidates.add(lower.slice(0, -2));
    candidates.add(lower.slice(0, -1));
  } else if (lower.length >= 4 && lower.endsWith('s') && !lower.endsWith('ss') && !lower.endsWith('us')) {
    candidates.add(lower.slice(0, -1));
  }
  return [...candidates].filter(item => item.length >= 2);
}

/** Whole-word containment. Substring matching is what let "ok" match
 * "book"/"look" and surface wholly unrelated articles. */
export function containsToken(text: string, token: string): boolean {
  if (token.trim().length < 2) return false;
  if (token.trim().length <= 3) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}(?:s|es)?\\b`, 'i').test(text);
  }
  for (const variant of normalizedInflectionStems(token)) {
    const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}(?:s|es|ed|ing)?\\b`, 'i').test(text)) return true;
  }
  return false;
}

const CONVERSATIONAL_STOP = new Set(['ok', 'okay', 'sure', 'yes', 'no', 'hi', 'hey', 'hello', 'thanks']);

/** Minimum relevance for a retrieved source to be shown at all. A title hit
 * (3), a distinctive body keyword (>=4 chars, 2 points), or two short body hits
 * pass; short filler words like "ok" never match. Explicit references bypass this. */
export const MIN_KNOWLEDGE_RELEVANCE = 2;
export function knowledgeRelevance(source: Pick<KnowledgeSource, 'title' | 'body'>, query: string): number {
  const tokens = [...new Set(
    meaningfulTokens(query).filter(token => !['post', 'page', 'article', 'policy', 'summarize', 'summarise', 'about', 'tell', 'what'].includes(token) && !CONVERSATIONAL_STOP.has(token.toLowerCase())),
  )];
  let score = 0;
  for (const token of tokens) {
    if (containsToken(source.title, token)) score += 3;
    else if (containsToken(source.body, token)) score += tokens.length === 1 && token.length >= 5 ? 2 : 1;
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

const VALID_STATIC_HELP_SLUGS = new Set(
  publicSources.help.map((row: { slug?: string; url: string }) => row.slug ?? row.url.replace(/^\/help\//, '')),
);

/** Read-only public-content scope mirrors existing public CMS/forum APIs.
 * Publication and community-access predicates are mandatory even in this scope.
 * Never use this scope for users, memberships, messages, orders or balances.
 */
export async function retrieveKnowledge(query: string, reference?: ContentReference, officialOnly = false): Promise<KnowledgeSource[]> {
  const tokens = meaningfulTokens(query)
    .filter(token => !['post', 'page', 'article', 'policy', 'summarize', 'summarise', 'about', 'tell', 'what'].includes(token) && !CONVERSATIONAL_STOP.has(token.toLowerCase()))
    .slice(0, 8);
  if (!reference && !tokens.length) return [];
  const isCategoryBrowse = !reference && /\b(categor(?:y|ies)|subcategor(?:y|ies)|departments?)\b/i.test(query);
  return withFreshTenantContext(pageBuilderPlatformContext(), async db => {
    const results: KnowledgeSource[] = reference ? [] : searchWebsiteHelp(query);
    const searchStems = [...new Set(tokens.flatMap(normalizedInflectionStems))];
    const stringMatch = (field: string) => searchStems.map(token => ({ [field]: { contains: token, mode: 'insensitive' as const } }));
    if (isCategoryBrowse) {
      const categories = await db.productCategory.findMany({
        where: { is_active: true },
        select: { id: true, name: true, slug: true, parent_id: true },
        orderBy: { id: 'desc' },
        take: 40,
      });
      results.push(...categories.map(row => ({
        type: 'category',
        id: row.id,
        title: row.name,
        body: `Marketplace category: ${row.name}. Browse its currently published listings.`,
        url: `/products?categoryId=${row.id}`,
      })));
    }
    if (reference?.type === 'product' || reference?.type === 'service') {
      const row = await db.product?.findFirst?.({
        where: { id: Number(reference.key) || -1, status: 'ACTIVE', ...(reference.type === 'service' ? { product_type: 'SERVICE' } : {}) },
        select: { id: true, name: true, description: true, price: true, currency: true, stock: true, product_type: true, category: { select: { name: true } }, vendor: { select: { vendor_profile: { select: { business_name: true } } } } },
      });
      if (row) results.push({ type: reference.type, id: row.id, title: row.name, body: `${row.description ?? ''} Price: ${row.currency} ${row.price}. ${row.product_type === 'SERVICE' ? 'Enquire with the provider about availability.' : `Stock: ${row.stock}.`} Category: ${row.category?.name ?? 'Not specified'}. Vendor: ${row.vendor.vendor_profile?.business_name ?? 'Not specified'}.`, url: row.product_type === 'SERVICE' ? `/services/listings/${row.id}` : `/products/${row.id}` });
    }
    if (!reference || reference.type === 'page') {
      const pages = await db.page.findMany({
        where: { status: 'PUBLISHED', ...(reference ? { slug: reference.key } : { OR: [...stringMatch('title'), ...stringMatch('slug'), ...searchStems.flatMap(token => ['body', 'heading', 'subheading', 'text', 'quote'].map(field => ({ blocks: { some: { config: { path: [field], string_contains: token } } } })))] }) },
        include: { blocks: { orderBy: { position: 'asc' } } },
        take: 6,
      });
      for (const page of pages) results.push({ type: 'page', id: page.id, title: page.title, body: page.blocks.map(block => blockText(block.config)).join('\n'), url: `/pages/${page.slug}` });
    }
    if (!reference || reference.type === 'blog') {
      const posts = await db.blogPost.findMany({
        where: { status: 'PUBLISHED', AND: [{ OR: [{ published_at: null }, { published_at: { lte: new Date() } }] }], ...(reference ? { slug: reference.key } : { OR: [...stringMatch('title'), ...stringMatch('body')] }) },
        orderBy: [{ published_at: 'desc' }, { created_at: 'desc' }],
        take: 6,
      });
      for (const post of posts) results.push({ type: 'blog', id: post.id, title: post.title, body: post.body, url: `/blog/${post.slug}` });
    }
    if (!reference) {
      const help = await db.helpArticle.findMany({ where: { is_published: true, OR: [...stringMatch('title'), ...stringMatch('body')] }, take: 5 });
      const faq = await db.faqItem.findMany({ where: { is_published: true, OR: [...stringMatch('question'), ...stringMatch('answer')] }, take: 5 });
      results.push(
        ...help.map(row => ({
          type: 'help',
          id: row.id,
          title: row.title,
          body: row.body,
          url: row.slug && VALID_STATIC_HELP_SLUGS.has(row.slug) ? `/help/${row.slug}` : '/help',
        })),
        ...faq.map(row => ({ type: 'faq', id: row.id, title: row.question, body: row.answer, url: '/faq' })),
      );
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
    const maxItems = isCategoryBrowse ? 20 : 6;
    const ranked = results.map(source => ({ ...source, body: plainText(source.body) })).filter(source => source.body.length > 0)
      .map(source => ({ source, score: knowledgeRelevance(source, query) + (source.type === 'category' && isCategoryBrowse ? 2 : 0) }))
      .filter(row => reference ? true : row.score >= MIN_KNOWLEDGE_RELEVANCE)
      .sort((a, b) => b.score - a.score)
      .slice(0, maxItems)
      .map(row => row.source);

    // Hybrid recall: when keyword retrieval finds nothing, fall back to the
    // vector layer — but ONLY when a real embedding provider is configured.
    // The local hashed vectoriser is lexical, so using it here would trade a
    // truthful "I don't know" for a plausible-looking wrong page. The gate is
    // explicit rather than silently "best effort".
    if (ranked.length === 0 && !reference && embeddingBackendInfo().semantic) {
      const semantic = await semanticKnowledgeSearch(query, { limit: 4, minScore: 0.3 });
      return semantic
        .filter(hit => hit.canonicalUrl)
        .map(hit => ({
          type: 'page' as const,
          id: hit.entityId,
          title: hit.title ?? hit.entityType,
          body: plainText(hit.excerpt),
          url: hit.canonicalUrl as string,
        }))
        .filter(source => source.body.length > 0);
    }

    return ranked;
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

/** Public active departments, including those with no listings yet. */
export async function retrieveMarketplaceCategories(): Promise<Array<{ id: number; name: string; url: string }>> {
  return withFreshTenantContext(pageBuilderPlatformContext(), async db => {
    const rows = await db.productCategory.findMany({
      where: { is_active: true, parent_id: null },
      select: { id: true, name: true, slug: true, parent_id: true },
      orderBy: { name: 'asc' },
    });
    return rows.map(row => ({ id: row.id, name: row.name, url: `/products?categoryId=${row.id}` }));
  });
}

// Homepage display labels are aliases, not database names. Only use an alias
// while the actual category still has the corresponding full name.
const CATEGORY_ALIASES: Record<string, string> = {
  'mobile phones & accessories': 'phones', 'computers & laptops': 'computers',
  'fashion & clothing': 'fashion', 'shoes & footwear': 'shoes', 'bags, luggage & accessories': 'bags luggage',
  'watches & jewellery': 'watches', 'beauty & personal care': 'beauty', 'home & living': 'home',
  'kitchen & dining': 'kitchen', 'grocery & food': 'groceries', 'baby, kids & toys': 'baby toys',
  'sports & outdoors': 'sports', 'health & wellness': 'health', 'automotive & vehicles': 'automotive',
  'books, education & stationery': 'books', 'art, crafts & collectibles': 'arts crafts',
  'industrial, commercial & scientific equipment': 'industrial', 'garden, outdoor & agriculture': 'garden',
  'music, movies & entertainment': 'entertainment', 'digital products & software': 'digital products',
  'services & professional services': 'services', 'food, restaurants & catering': 'food',
  'property & real estate': 'real estate', 'travel & tourism': 'travel', 'baby, maternity & family': 'maternity',
  'security & safety': 'security', 'gifts, parties & occasions': 'gifts',
  'energy, solar & electrical': 'solar electrical', 'religious & spiritual products': 'religious',
  'wholesale & bulk products': 'wholesale', 'second-hand products': 'second hand',
};

export interface MarketplaceCategoryDetail {
  id: number;
  name: string;
  url: string;
  productCount: number;
  parentName?: string;
  alternatives?: Array<{ id: number; name: string; parentName: string; url: string }>;
  children: Array<{ id: number; name: string; url: string; productCount: number }>;
  /** Up to three live listing titles, used as grounded examples. */
  examples: string[];
}

/**
 * Explain ONE marketplace department from live data: its name, how many
 * listings it really has, its subcategories and where it opens. A category
 * question is not a product search — "tell me about Electronics" must name the
 * department, not search for the word "electronics".
 */
export async function retrieveMarketplaceCategoryDetail(message: string, exactSubject = false): Promise<MarketplaceCategoryDetail | undefined> {
  const wanted = categorySearchKey(message);
  if (!wanted.length) return undefined;
  return withFreshTenantContext(pageBuilderPlatformContext(), async db => {
    const categories = await db.productCategory.findMany({
      where: { is_active: true, OR: [{ parent_id: null }, { parent: { is_active: true } }] },
      select: { id: true, name: true, slug: true, parent_id: true },
      orderBy: { name: 'asc' },
    });
    if (!categories.length) return undefined;

    // Resolve the names the storefront shows, then match on the same key so a
    // generated suffix can never make a department unfindable.
    const resolutions = resolveCategoryNames(categories.map(row => row.name));
    const scored = categories.map((row, index) => ({
      row,
      // Curated subcategory slugs use -- to preserve names that happen to
      // repeat in different departments, as in the public category endpoint.
      name: row.slug.includes('--') ? row.name : (resolutions[index]?.display ?? row.name),
    }));

    const comparable = (value: string) => ` ${value.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
    const fullQuestion = comparable(message);
    const categoriesById = new Map(scored.map(item => [item.row.id, item]));
    const matches: Array<{ row: typeof categories[number]; name: string; score: number }> = [];
    for (const candidate of scored) {
      const tokens = categorySearchKey(candidate.name);
      if (!tokens.length) continue;
      const hasTokens = (parts: string[]) => parts.length > 0 && parts.every(token => wanted.includes(token) || wanted.includes(`${token}s`) || wanted.includes(token.replace(/s$/, '')));
      const alias = CATEGORY_ALIASES[candidate.row.name.toLowerCase()];
      const exactName = comparable(candidate.name);
      const exactAlias = alias && comparable(alias) === fullQuestion;
      let score = (exactSubject ? fullQuestion === exactName : fullQuestion.includes(exactName)) ? 20000 + exactName.length
        : !exactSubject && hasTokens(tokens) ? 10000 + tokens.join(' ').length
        : alias && (exactSubject ? exactAlias : hasTokens(categorySearchKey(alias))) ? 5000 + alias.length : 0;
      // The same subcategory name can exist under several departments. Prefer
      // the one whose parent is explicitly named; otherwise ask the visitor.
      const parent = candidate.row.parent_id != null ? categoriesById.get(candidate.row.parent_id) : undefined;
      const parentAlias = parent && CATEGORY_ALIASES[parent.row.name.toLowerCase()];
      const mentionsParent = (name: string) => ['in', 'under', 'within', 'from', 'of'].some(preposition =>
        fullQuestion.includes(` ${preposition} ${comparable(name).trim()} `) || fullQuestion.includes(` ${preposition} the ${comparable(name).trim()} `));
      if (score && !exactSubject && parent && (mentionsParent(parent.name) || (parentAlias && mentionsParent(parentAlias)))) score += 5000;
      if (score) matches.push({ row: candidate.row, name: candidate.name, score });
    }
    matches.sort((a, b) => b.score - a.score);
    const best = matches[0];
    if (!best) return undefined;
    const alternatives = matches.flatMap(candidate => {
      if (candidate.score !== best.score || candidate.name.toLowerCase() !== best.name.toLowerCase()) return [];
      const parentId = candidate.row.parent_id;
      if (parentId == null) return [];
      const parentName = categoriesById.get(parentId)?.name ?? '';
      return parentName
        ? [{ id: candidate.row.id, name: candidate.name, parentName, url: `/products?categoryId=${candidate.row.id}` }]
        : [];
    });
    if (alternatives.length > 1) {
      return { id: best.row.id, name: best.name, url: `/products?categoryId=${best.row.id}`, productCount: 0, alternatives, children: [], examples: [] };
    }

    const counts = new Map<number, number>();
    const grouped = await db.product.groupBy({ by: ['category_id'], where: { status: 'ACTIVE', category_id: { not: null } }, _count: { _all: true } });
    for (const row of grouped) if (row.category_id != null) counts.set(row.category_id, row._count._all);

    const parentKey = best.row.parent_id;
    const children = parentKey == null
      ? scored.filter(candidate => candidate.row.parent_id === best!.row.id)
          .map(candidate => ({ id: candidate.row.id, name: candidate.name, url: `/products?categoryId=${candidate.row.id}`, productCount: counts.get(candidate.row.id) ?? 0 }))
      : [];
    const examples = await db.product.findMany({
      where: { status: 'ACTIVE', OR: [{ category_id: best.row.id }, ...(children.length ? [{ category_id: { in: children.map(child => child.id) } }] : [])] },
      select: { name: true },
      orderBy: { sales_count: 'desc' },
      take: 3,
    });
    const own = counts.get(best.row.id) ?? 0;
    return {
      id: best.row.id,
      name: best.name,
      url: `/products?categoryId=${best.row.id}`,
      productCount: own + children.reduce((sum, child) => sum + child.productCount, 0),
      ...(parentKey != null ? { parentName: categoriesById.get(parentKey)?.name } : {}),
      children,
      examples: examples.map(row => row.name),
    };
  });
}

/**
 * Recover the department a previous answer described, so a follow-up ("tell me
 * more about that") can stay on it without the visitor repeating the name.
 * Only the exact sentence this assistant writes is trusted; nothing is guessed
 * from free-form prose.
 */
export function categoryNameFromAnswer(answer: string): string | undefined {
  const match = /^(.{2,120}?) is one of WMPC's marketplace (?:departments|subcategories)\./.exec(String(answer ?? '').trim());
  return match ? match[1].trim() : undefined;
}

/** Lower-case content tokens used to match a department inside a question. */
export function categorySearchKey(message: string): string[] {
  return String(message ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(token => token.length > 1 && !['tell', 'about', 'what', 'is', 'the', 'show', 'me', 'category', 'categories', 'department', 'departments', 'section', 'please', 'and', 'for', 'any', 'all', 'explain', 'does', 'have', 'do', 'you', 'how', 'many', 'products', 'items', 'in', 'are', 'list', 'available', 'marketplace', 'wmpc', 'subcategories', 'subcategory', 'under', 'of', 'within', 'which', 'their', 'its', 'on'].includes(token));
}

export function searchWebsiteHelp(query: string): KnowledgeSource[] {
  const tokens = meaningfulTokens(query).filter(token => !['how', 'what', 'where', 'tell', 'about', 'policy'].includes(token) && !CONVERSATIONAL_STOP.has(token.toLowerCase()));
  return publicSources.help.map((row, index) => ({ ...row, id: index + 1, score: tokens.reduce((sum, token) => sum + (containsToken(row.title, token) || row.keywords.some(word => containsToken(word, token) || containsToken(token, word) && word.length > 2) ? 5 : containsToken(row.body, token) ? 1 : 0), 0) }))
    .filter(row => row.score >= 5).sort((a, b) => b.score - a.score).slice(0, 3);
}

export function retrieveNavigation(message: string) {
  const target =
    /wallet/i.test(message) ? '/wallet'
      : /profile|account details|personal details|manage (?:my )?account/i.test(message) ? '/profile'
      : /password|preferences|settings/i.test(message) ? '/settings'
      : /track|orders?/i.test(message) ? '/orders'
      : /vendor|seller|sell/i.test(message) ? '/vendor/register'
      : undefined;
  const legacy = publicSources.navigation.find(row => row.route === target);
  if (legacy) return legacy;

  const explained = explainWebsiteNavigation(message, { callerRole: 'PUBLIC', authenticated: false });
  if (!explained.destination) return undefined;
  return {
    route: explained.destination.url,
    name: explained.destination.title,
    description: explained.destination.description,
    auth: Boolean(explained.destination.requiresAuth),
    audience: explained.destination.requiresAuth ? ['customer'] : ['public'],
    keywords: [],
    status: 'implemented',
  };
}
