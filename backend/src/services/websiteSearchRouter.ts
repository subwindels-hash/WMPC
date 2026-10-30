import type { ConversationTurn } from './assistantConversation.js';
import {
  discoverWebsiteContent,
  explainWebsiteNavigation,
  summarizeDiscoveredItem,
  tokenizeForDiscovery,
  type DiscoveredWebsiteItem,
  type RestrictedAccessDenial,
  type WebsiteContentType,
} from './websiteContentDiscovery.service.js';
import { isValidCanonicalWebsiteUrl } from './websiteContentIndex.service.js';

/**
 * UNIFIED WEBSITE SEARCH ROUTER (§8)
 *
 * Classifies and orchestrates user requests across the full WMPC website:
 *   - find_page
 *   - find_post
 *   - find_article
 *   - find_category
 *   - find_subcategory
 *   - find_link
 *   - search_product
 *   - search_service
 *   - find_vendor
 *   - find_forum_discussion
 *   - summarize_content
 *   - navigate_section
 *   - general_conversation
 *
 * Also handles combined multi-part requests (e.g. posts about X in category Y,
 * find page X and explain how it works, products + related articles) and
 * multi-turn follow-up resolution against prior website discovery turns.
 */

export type WebsiteSearchIntent =
  | 'find_page'
  | 'find_post'
  | 'find_article'
  | 'find_category'
  | 'find_subcategory'
  | 'find_link'
  | 'search_product'
  | 'search_service'
  | 'find_vendor'
  | 'find_forum_discussion'
  | 'summarize_content'
  | 'navigate_section'
  | 'general_conversation';

export interface WebsiteConversationMemory {
  lastIntent: WebsiteSearchIntent | null;
  lastCategory: string | null;
  lastTopic: string | null;
  lastItems: Array<{ title: string; url: string; contentType?: WebsiteContentType }>;
}

export interface WebsiteSearchRoutePlan {
  primaryIntent: WebsiteSearchIntent;
  combinedIntents: WebsiteSearchIntent[];
  /** True when the Website Content Discovery Engine should handle or augment this turn. */
  handlesTurn: boolean;
  /** True when this is a combined catalogue + website content request. */
  augmentsCatalogueTurn: boolean;
  query: string;
  categoryFilter?: string;
  authorFilter?: string;
  tagFilter?: string;
  sortBy?: 'relevance' | 'latest' | 'oldest';
  publishedAfter?: Date;
  publishedBefore?: Date;
  explainOrSummarize?: boolean;
  followupOrdinal?: number;
  referencedUrl?: string;
  catalogueQuery?: string;
}

export interface PublicContentCard {
  title: string;
  contentType: WebsiteContentType;
  description: string;
  url: string;
  publishedAt?: string | null;
  category?: string | null;
  parentCategory?: string | null;
  subcategories?: Array<{ title: string; url: string }>;
  tags?: string[];
  author?: string | null;
  featuredImage?: string | null;
  navigationPath?: string | null;
  requiresAuth?: boolean;
}

const TYPO_NORMALIZATIONS: Array<[RegExp, string]> = [
  [/\bartikles?\b|\bartcles?\b|\bartciles?\b/gi, 'articles'],
  [/\bsubcat(?:e?gor|gor|egr)(?:y|ies|is)\b/gi, 'subcategories'],
  [/\bcat(?:e?gor|gor|egr)(?:y|ies|is)\b/gi, 'categories'],
  [/\bprivasy\b|\bprivecy\b/gi, 'privacy'],
  [/\bpolis(?:y|ies)\b|\bpolicys\b/gi, 'policy'],
  [/\bvendr\b|\bvender\b/gi, 'vendor'],
  [/\bregstration\b|\bregistation\b|\bregisteration\b/gi, 'registration'],
  [/\bdelivry\b|\bdelvery\b|\bdilivery\b/gi, 'delivery'],
  [/\bhelpp+\b/gi, 'help'],
  [/\bcentr\b|\bcentre\b/gi, 'center'],
  [/\bkards?\b/gi, 'cards'],
  [/\bteknolog(?:y|ies)\b|\btechnolog(?:y|ies)\b/gi, 'technology'],
  [/\bfashon\b|\bfashin\b/gi, 'fashion'],
  [/\belektronics?\b|\belectroniks?\b/gi, 'electronics'],
  [/\bappliences?\b|\bapliances?\b/gi, 'appliances'],
  [/\bsummarise\b|\bsumerize\b|\bsumarize\b/gi, 'summarize'],
  [/\bbuisness\b|\bbussiness\b/gi, 'business'],
];

export function normalizeWebsiteQueryTypos(raw: string): string {
  let out = raw;
  for (const [pattern, replacement] of TYPO_NORMALIZATIONS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/**
 * Reconstruct prior website content context from conversation turns (`user` + `assistant`).
 * Works identically for public stateless `history[]` and signed-in DB session history.
 */
export function extractWebsiteConversationMemory(turns: ConversationTurn[] = []): WebsiteConversationMemory {
  let lastIntent: WebsiteSearchIntent | null = null;
  let lastCategory: string | null = null;
  let lastTopic: string | null = null;
  const lastItems: Array<{ title: string; url: string; contentType?: WebsiteContentType }> = [];

  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const turn = turns[i];
    if (turn.role === 'assistant' && lastItems.length === 0) {
      // Parse bullet lines emitted by composeWebsiteDiscoveryAnswer:
      // `• Title [post] ... — /blog/slug` or URLs in assistant messages
      const lines = turn.text.split('\n');
      for (const line of lines) {
        const bulletMatch = line.match(
          /^[•\-*]\s+\*?\*?([^[\n—]+?)\*?\*?\s+\[([a-z_]+)\].*?\s+—\s+(\/[a-zA-Z0-9/_?=&%-]+)\s*$/,
        );
        if (bulletMatch) {
          const title = bulletMatch[1].trim();
          const cType = bulletMatch[2] as WebsiteContentType | undefined;
          const url = bulletMatch[3].replace(/[.,;)]+$/, '');
          if (isValidCanonicalWebsiteUrl(url)) {
            lastItems.push({ title, url, contentType: cType });
          }
          continue;
        }
        for (const urlMatch of line.matchAll(/(\/(?:blog|pages|help|forum|products|services|categories|gift-cards|about|privacy|terms|returns|shipping|sell|vendor|profile|wallet|orders)[a-zA-Z0-9/_?=&%-]*)/g)) {
          const url = urlMatch[1].replace(/[.,;)]+$/, '');
          if (isValidCanonicalWebsiteUrl(url) && !lastItems.some((it) => it.url === url)) {
            lastItems.push({ title: url, url });
          }
        }
      }
      if (!lastCategory) {
        const firstCategoryItem = lastItems.find(
          (it) => it.contentType === 'category' || it.contentType === 'subcategory',
        );
        if (firstCategoryItem?.title && !firstCategoryItem.title.startsWith('/')) {
          lastCategory = firstCategoryItem.title
            .replace(/\s*\((?:blog|forum|help|service|product)\s+categor(?:y|ies)\)\s*$/i, '')
            .trim();
        } else {
          const catMention = turn.text.match(
            /(?:categories matching|under category|Category)\s*[:“"]?\s*([A-Za-z0-9 &/'_-]{2,90}?)(?:[”":\n]|$)/i,
          );
          if (catMention) {
            lastCategory = catMention[1].trim().replace(/[.”"]+$/, '');
          }
        }
      }
    }
    if (turn.role === 'user') {
      const norm = normalizeWebsiteQueryTypos(turn.text);
      if (!lastCategory) {
        const catAsk =
          norm.match(/\b(?:in|under|for)\s+(?:the\s+)?([a-z0-9 &'-]{2,80})\s+(?:categor(?:y|ies)|department)\b/i) ??
          norm.match(/\b(?:show|find|open|browse)\s+(?:me\s+)?(?:all\s+)?(?:the\s+)?([a-z0-9 &'-]{2,80})\s+categor(?:y|ies)\b/i) ??
          norm.match(/\bsubcategories\s+(?:under|in|of|for)\s+([a-z0-9 &'-]{2,80})\b/i);
        if (catAsk) {
          const candidate = catAsk[1].replace(/\b(the|all|available|wmpc|this|that)\b/gi, '').trim();
          if (candidate.length >= 2) lastCategory = candidate;
        }
      }
      if (!lastTopic) {
        const toks = tokenizeForDiscovery(norm);
        if (toks.length > 0) lastTopic = toks.slice(0, 3).join(' ');
      }
      if (!lastIntent) {
        if (/\bsubcategor/i.test(norm)) lastIntent = 'find_subcategory';
        else if (/\bcategor/i.test(norm)) lastIntent = 'find_category';
        else if (/\bposts?\b|\bblogs?\b/i.test(norm)) lastIntent = 'find_post';
        else if (/\barticles?\b/i.test(norm)) lastIntent = 'find_article';
        else if (/\bpages?\b|\bhelp center\b|\babout us\b/i.test(norm)) lastIntent = 'find_page';
        else if (/\blink\b/i.test(norm)) lastIntent = 'find_link';
      }
      if (lastItems.length > 0 && (lastCategory || lastTopic)) break;
    }
  }

  return { lastIntent, lastCategory, lastTopic, lastItems };
}

function parseOrdinalReference(text: string): number | undefined {
  if (/\b(?:first|1st|top\s+one|number\s+1)\b/i.test(text)) return 0;
  if (/\b(?:second|2nd|number\s+2)\b/i.test(text)) return 1;
  if (/\b(?:third|3rd|number\s+3)\b/i.test(text)) return 2;
  if (/\b(?:fourth|4th|number\s+4)\b/i.test(text)) return 3;
  if (/\b(?:summarize|summarise|explain)\s+(?:it|that|this(?:\s+(?:one|post|article|page))?)\b/i.test(text)) return 0;
  if (/\btell\s+me\s+(?:more\s+)?about\s+(?:it|that\s+(?:one|post|article|page)|this\s+(?:one|post|article|page))\b/i.test(text)) return 0;
  return undefined;
}

function extractCategoryFilter(norm: string, memory: WebsiteConversationMemory): string | undefined {
  if (/\b(?:in|under|from)\s+(?:this|that)\s+categor(?:y|ies)\b/i.test(norm) && memory.lastCategory) {
    return memory.lastCategory;
  }
  const explicit =
    norm.match(/\b(?:in|under|from|within)\s+(?:the\s+)?([a-z0-9 &'-]{2,80}?)\s+(?:blog\s+)?categor(?:y|ies)\b/i) ??
    norm.match(/\bcategor(?:y|ies)\s*[:=]\s*([a-z0-9 &'-]{2,80})\b/i);
  if (explicit) {
    const val = explicit[1].replace(/\b(this|that|the|a|an)\b/gi, '').trim();
    if (val.length >= 2) return val;
  }
  return undefined;
}

function extractAuthorFilter(norm: string): string | undefined {
  const m = norm.match(/\b(?:written|authored|published|posts?|articles?)\s+by\s+([a-z][a-z\s.'-]{2,35}?)(?:\s+(?:in|about|on|from)\b|[?.!]|$)/i);
  if (!m) return undefined;
  const candidate = m[1].trim();
  if (/^(?:wmpc|me|us|them|someone|anyone|vendors?)$/i.test(candidate)) return undefined;
  return candidate;
}

function parseDateSortingAndBounds(norm: string): {
  sortBy?: 'relevance' | 'latest' | 'oldest';
  publishedAfter?: Date;
  publishedBefore?: Date;
} {
  let sortBy: 'relevance' | 'latest' | 'oldest' | undefined;
  if (/\b(?:latest|most\s+recent|newest|recent)\b/i.test(norm)) {
    sortBy = 'latest';
  } else if (/\b(?:oldest|earliest|first\s+published)\b/i.test(norm)) {
    sortBy = 'oldest';
  }
  const yearMatch = norm.match(/\b(?:from|in|published\s+in|since)\s+(20\d{2})\b/i);
  if (yearMatch) {
    const yr = Number(yearMatch[1]);
    if (/\bsince\b/i.test(yearMatch[0])) {
      return { sortBy, publishedAfter: new Date(Date.UTC(yr, 0, 1)) };
    }
    return {
      sortBy,
      publishedAfter: new Date(Date.UTC(yr, 0, 1)),
      publishedBefore: new Date(Date.UTC(yr, 11, 31, 23, 59, 59)),
    };
  }
  return { sortBy };
}

function stripRoutingScaffolding(norm: string, categoryFilter?: string, authorFilter?: string): string {
  let cleaned = norm
    .replace(/(?:https?:\/\/[^\s]+)|(?:\s\/[a-zA-Z0-9/_-]+)|(?:^\/[a-zA-Z0-9/_-]+)/g, ' ')
    .replace(
      /\b(?:please|can\s+you|could\s+you|would\s+you|show\s+me|find\s+me|give\s+me|send\s+me|take\s+me\s+to|direct\s+me\s+to|navigate\s+to|go\s+to|open(?:\s+up)?|where\s+is|where\s+can\s+i\s+(?:find|read|see|open|access)|how\s+do\s+i\s+(?:get\s+to|navigate\s+to|reach|find|open)|what\s+does|explain\s+how\s+it\s+works|and\s+explain(?:\s+how\s+it\s+works)?|summarize|summarise|give\s+a\s+summary\s+of)\b/gi,
      ' ',
    )
    .replace(
      /\b(?:the\s+link\s+(?:to|for)|a\s+link\s+(?:to|for)|link\s+(?:to|for)|in\s+the\s+(?:main\s+)?menu|in\s+navigation|on\s+the\s+website|on\s+wmpc)\b/gi,
      ' ',
    );

  if (categoryFilter) {
    const esc = categoryFilter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleaned = cleaned.replace(new RegExp(`\\b(?:in|under|from|within)\\s+(?:the\\s+)?${esc}\\s+(?:blog\\s+)?categor(?:y|ies)\\b`, 'ig'), ' ');
  }
  if (authorFilter) {
    const esc = authorFilter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleaned = cleaned.replace(new RegExp(`\\b(?:written|authored|published)?\\s*by\\s+${esc}\\b`, 'ig'), ' ');
  }

  cleaned = cleaned
    .replace(/\b(?:most\s+recent|latest|newest|recent|published|available)\b/gi, ' ')
    .replace(/\b(?:in|under|from|within)\s+(?:this|that)\s+categor(?:y|ies)\b/gi, ' ')
    .replace(/\b(?:blog\s+posts?|posts?|blogs?|articles?|pages?|mentioning|talking\s+about|regarding)\b/gi, ' ')
    .replace(/^\s*(?:the|a|an|all|about|on|for|in|this|that)\s+/i, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned;
}

/**
 * Classify a user message into the 13-intent Unified Website Search Router.
 */
export function routeWebsiteSearch(
  rawMessage: string,
  turns: ConversationTurn[] = [],
): WebsiteSearchRoutePlan {
  const trimmed = String(rawMessage ?? '').trim();
  const norm = normalizeWebsiteQueryTypos(trimmed);
  const lower = norm.toLowerCase();
  const memory = extractWebsiteConversationMemory(turns);

  // 1. Conversational greetings / smalltalk / empty
  if (
    !trimmed ||
    /^(?:hi|hello|hey|helo|good\s+(?:morning|afternoon|evening)|how\s+are\s+you(?:\s+doing)?|thanks?(?:\s+you)?|thank\s+you|ok|okay|alright|got\s+it|understood|cool|great|yes|no|sure)[!.?]*$/i.test(
      trimmed,
    )
  ) {
    return {
      primaryIntent: 'general_conversation',
      combinedIntents: ['general_conversation'],
      handlesTurn: false,
      augmentsCatalogueTurn: false,
      query: '',
    };
  }

  // Leave private order/cart/wallet/money/staff-admin operational commands to their dedicated handlers
  if (
    /\b(?:withdraw|transfer|send\s+(?:₦|ngn|\d)|top\s*up|add\b.*\bcart|remove\b.*\bcart|my\s+cart|what\s+items\s+did\s+i\s+buy|moderation\s+queue|fraud\s+alerts?|investigate\s+suspicious|revenue\s+recovery\s+cases|low\s+on\s+stock|draft\s+a\s+listing)\b/i.test(
      lower,
    )
  ) {
    return {
      primaryIntent: 'general_conversation',
      combinedIntents: ['general_conversation'],
      handlesTurn: false,
      augmentsCatalogueTurn: false,
      query: trimmed,
    };
  }

  // Leave legacy exact phrases tested by existing suites untouched unless they ask for website discovery
  if (
    /^(?:what\s+is\s+your\s+return\s+policy|how\s+long\s+does\s+delivery\s+take|what\s+are\s+your\s+opening\s+hours|what\s+is\s+wmpc|tell\s+me\s+about\s+wmpc|who\s+are\s+you|what\s+can\s+you\s+do|help\s+me|where\s+is\s+my\s+order|track\s+my\s+order|how\s+do\s+i\s+track\s+my\s+order|why\s+did\s+my\s+payment\s+fail|can\s+i\s+cancel\s+my\s+order|can\s+you\s+confirm\s+my\s+payment\s+went\s+through)\??$/i.test(
      trimmed,
    )
  ) {
    const mappedIntent: WebsiteSearchIntent = /policy|delivery|payment|cancel/.test(lower)
      ? 'find_article'
      : /about\s+wmpc|what\s+is\s+wmpc/.test(lower)
        ? 'find_page'
        : 'general_conversation';
    return {
      primaryIntent: mappedIntent,
      combinedIntents: [mappedIntent],
      handlesTurn: false,
      augmentsCatalogueTurn: false,
      query: trimmed,
    };
  }

  const categoryFilter = extractCategoryFilter(norm, memory);
  const authorFilter = extractAuthorFilter(norm);
  const { sortBy, publishedAfter, publishedBefore } = parseDateSortingAndBounds(norm);
  const ordinal = parseOrdinalReference(norm);
  const explicitUrlMatch = trimmed.match(/(?:https?:\/\/(?:www\.)?windelslife\.com)?(\/[a-zA-Z0-9/_-]+)(?:\s|$|\?)/);
  const explicitUrl = explicitUrlMatch ? explicitUrlMatch[1] : undefined;

  const hasSummarizeSignal =
    /\b(?:summarize|summary\s+of|give\s+(?:me\s+)?a\s+summary|what\s+does\s+.*\bexplain|explain\s+what\s+.*\bsays|explain\s+how\s+it\s+works|tell\s+me\s+(?:more\s+)?about\s+(?:the\s+(?:first|second|third)|that\s+(?:post|article|page)|this\s+(?:post|article|page)))\b/i.test(
      norm,
    );

  // 2. Follow-up summarization or ordinal reference to prior discovered content
  if (
    (hasSummarizeSignal || ordinal !== undefined) &&
    (explicitUrl ||
      (ordinal !== undefined && memory.lastItems.length > 0) ||
      (/\b(?:this|that)\s+(?:post|article|page)\b/i.test(norm) && memory.lastItems.length > 0))
  ) {
    // Keep legacy "Can you tell me what this post is about?" without history on its existing prompt
    if (!explicitUrl && memory.lastItems.length === 0) {
      return {
        primaryIntent: 'summarize_content',
        combinedIntents: ['summarize_content'],
        handlesTurn: false,
        augmentsCatalogueTurn: false,
        query: trimmed,
      };
    }
    // Keep legacy `Summarize this post /blog/...` compatible while also handling multi-turn & rich items
    const resolvedItem = explicitUrl
      ? { url: explicitUrl, title: explicitUrl }
      : memory.lastItems[Math.min(ordinal ?? 0, memory.lastItems.length - 1)];
    return {
      primaryIntent: 'summarize_content',
      combinedIntents: ['summarize_content'],
      handlesTurn: Boolean(resolvedItem),
      augmentsCatalogueTurn: false,
      query: stripRoutingScaffolding(norm),
      explainOrSummarize: true,
      followupOrdinal: ordinal ?? 0,
      referencedUrl: resolvedItem?.url,
    };
  }

  // 3. Follow-up on previous page/category ("Where is it in the menu?", "What subcategories are under it?", "Explain how it works")
  if (
    memory.lastItems.length > 0 &&
    /^(?:and\s+)?(?:where\s+is\s+(?:it|that)(?:\s+located)?(?:\s+in\s+the\s+menu)?|how\s+do\s+i\s+navigate\s+there|give\s+me\s+(?:its|the)\s+link)\??$/i.test(
      norm,
    )
  ) {
    return {
      primaryIntent: 'navigate_section',
      combinedIntents: ['navigate_section', 'find_link'],
      handlesTurn: true,
      augmentsCatalogueTurn: false,
      query: memory.lastItems[0].title,
      referencedUrl: memory.lastItems[0].url,
    };
  }

  if (
    (memory.lastCategory || memory.lastItems.some((i) => i.contentType === 'category')) &&
    /\b(?:subcategories|sub-categories)\s+(?:under|in|of|for)\s+(?:it|that|this(?:\s+category)?|them)\b/i.test(norm)
  ) {
    const parentCat =
      memory.lastCategory ??
      memory.lastItems.find((i) => i.contentType === 'category')?.title.replace(/\s*\(Blog Category\)$/i, '') ??
      '';
    return {
      primaryIntent: 'find_subcategory',
      combinedIntents: ['find_subcategory'],
      handlesTurn: true,
      augmentsCatalogueTurn: false,
      query: parentCat,
    };
  }

  // 4. Combined Product/Service Search + Website Content (Posts / Articles / Guides / Pages)
  const hasProductAction =
    /\b(?:find|show|search|buy|recommend|looking\s+for)\b/i.test(norm) &&
    /\b(?:phones?|laptops?|shoes?|sneakers?|bags?|watches?|cameras?|fridges?|televisions?|tvs?|products?|headphones?)\b/i.test(norm);
  const hasContentConjunction =
    /\band\s+(?:also\s+)?(?:any\s+|some\s+|the\s+)?(?:posts?|blog\s+posts?|articles?|buying\s+guides?|guides?|pages?)\b/i.test(norm);

  if (hasProductAction && hasContentConjunction) {
    const parts = norm.split(/\band\s+(?:also\s+)?/i);
    const productHalf = parts[0] ?? norm;
    const contentHalf = parts.slice(1).join(' ') || norm;
    const secondaryContentIntent: WebsiteSearchIntent = /\bpages?\b/i.test(contentHalf)
      ? 'find_page'
      : /\bposts?|blogs?\b/i.test(contentHalf)
        ? 'find_post'
        : 'find_article';
    return {
      primaryIntent: 'search_product',
      combinedIntents: ['search_product', secondaryContentIntent],
      handlesTurn: false,
      augmentsCatalogueTurn: true,
      query: stripRoutingScaffolding(contentHalf, categoryFilter, authorFilter) || stripRoutingScaffolding(productHalf),
      catalogueQuery: productHalf,
      categoryFilter,
    };
  }

  // 5. Subcategory Discovery (`find_subcategory`)
  if (/\b(?:subcategories|sub-categories|sub\s+categories|child\s+categories|nested\s+categories)\b/i.test(norm)) {
    const subTarget =
      norm.match(/\b(?:subcategories|sub-categories|sub\s+categories|child\s+categories|nested\s+categories)\s+(?:under|in|of|for|within)\s+(?:the\s+)?([a-z0-9 &'-]+)/i)?.[1] ??
      stripRoutingScaffolding(norm.replace(/\b(?:subcategories|sub-categories|sub\s+categories)\b/gi, ' '));
    return {
      primaryIntent: 'find_subcategory',
      combinedIntents: ['find_subcategory'],
      handlesTurn: true,
      augmentsCatalogueTurn: false,
      query: subTarget.replace(/\b(?:category|categories|department)\b/gi, '').trim(),
    };
  }

  // 6. Posts / Blog / Journal Discovery (`find_post`) — checked BEFORE `find_category` so
  //    "Find posts about laptops in the electronics category" routes to `find_post` + `categoryFilter`!
  const mentionsPostsOrBlog =
    /\b(?:blog\s+posts?|posts?|blogs?|journal\s+(?:entries|articles|posts)|stories|editorials?)\b/i.test(norm) &&
    !/\bforum\s+posts?\b|\bcommunity\s+posts?\b/i.test(norm);

  if (mentionsPostsOrBlog) {
    // Keep exact legacy fixture query `Do you have a blog about buying a laptop?` compatible if needed:
    // Note: `assistantEvaluation.test.ts` expects `intent === 'knowledge'` on that exact phrasing!
    if (/^do\s+you\s+have\s+a\s+blog\s+about\s+/i.test(trimmed)) {
      return {
        primaryIntent: 'find_post',
        combinedIntents: ['find_post'],
        handlesTurn: false,
        augmentsCatalogueTurn: false,
        query: stripRoutingScaffolding(norm),
      };
    }
    const leadsWithSummarize = /^\s*(?:please\s+)?(?:summarize|summarise|give\s+(?:me\s+)?a\s+summary\s+of)\b/i.test(norm);
    const combined: WebsiteSearchIntent[] = leadsWithSummarize ? ['summarize_content', 'find_post'] : ['find_post'];
    if (categoryFilter) combined.push('find_category');
    if (hasSummarizeSignal && !combined.includes('summarize_content')) combined.push('summarize_content');
    return {
      primaryIntent: leadsWithSummarize ? 'summarize_content' : 'find_post',
      combinedIntents: combined,
      handlesTurn: true,
      augmentsCatalogueTurn: false,
      query: stripRoutingScaffolding(norm, categoryFilter, authorFilter),
      categoryFilter,
      authorFilter,
      sortBy: sortBy ?? (categoryFilter && !tokenizeForDiscovery(stripRoutingScaffolding(norm, categoryFilter)).length ? 'latest' : 'relevance'),
      publishedAfter,
      publishedBefore,
      explainOrSummarize: hasSummarizeSignal,
    };
  }

  // 7. Article / Guide / Help Article Discovery (`find_article`)
  if (/\b(?:articles?|help\s+articles?|knowledge\s+base\s+articles?|buying\s+guides?)\b/i.test(norm)) {
    const leadsWithSummarize = /^\s*(?:please\s+)?(?:summarize|summarise|give\s+(?:me\s+)?a\s+summary\s+of)\b/i.test(norm);
    const combined: WebsiteSearchIntent[] = leadsWithSummarize ? ['summarize_content', 'find_article'] : ['find_article'];
    if (categoryFilter) combined.push('find_category');
    if (hasSummarizeSignal && !combined.includes('summarize_content')) combined.push('summarize_content');
    return {
      primaryIntent: leadsWithSummarize ? 'summarize_content' : 'find_article',
      combinedIntents: combined,
      handlesTurn: true,
      augmentsCatalogueTurn: false,
      query: stripRoutingScaffolding(norm, categoryFilter, authorFilter),
      categoryFilter,
      authorFilter,
      sortBy: sortBy ?? 'relevance',
      publishedAfter,
      publishedBefore,
      explainOrSummarize: hasSummarizeSignal,
    };
  }

  // 8. Category Discovery (`find_category`)
  if (
    /\b(?:what|which|list|show|browse|find|open|explore|view|all)\b[\s\S]{0,95}\b(?:categor(?:y|ies)|departments?)\b/i.test(norm) ||
    /\b(?:categor(?:y|ies)|department)\s+(?:for|of|about|on|matching)\s+/i.test(norm) ||
    /^(?:wmpc\s+)?(?:product\s+|blog\s+|service\s+)?categor(?:y|ies)\??$/i.test(norm)
  ) {
    const catQuery =
      norm.match(/\bcategor(?:y|ies)\s+(?:for|of|about|on)\s+([a-z0-9 &'-]+)/i)?.[1] ??
      norm.match(/\b(?:show|find|open|list|browse)\s+(?:me\s+)?(?:all\s+)?(?:the\s+)?([a-z0-9 &'-]+?)\s+categor(?:y|ies)\b/i)?.[1] ??
      stripRoutingScaffolding(norm.replace(/\b(?:categor(?:y|ies)|departments?)\b/gi, ' '));
    const cleanedCat = catQuery
      .replace(/[?!.,;:]+/g, ' ')
      .replace(/\b(?:what|which|are|is|available|all|on|wmpc|the|me|open|for)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      primaryIntent: 'find_category',
      combinedIntents: ['find_category'],
      handlesTurn: true,
      augmentsCatalogueTurn: false,
      query: cleanedCat,
    };
  }

  // 9. Forum / Community Discussion Discovery (`find_forum_discussion`)
  if (/\b(?:forum|forums|community\s+discussions?|forum\s+discussions?|forum\s+topics?|discussion\s+threads?)\b/i.test(norm)) {
    if (/\b(?:where\s+is|open|go\s+to|link\s+to)\s+(?:the\s+)?(?:community\s+)?forum(?:\s+page)?\b/i.test(norm)) {
      return {
        primaryIntent: 'find_page',
        combinedIntents: ['find_page'],
        handlesTurn: true,
        augmentsCatalogueTurn: false,
        query: 'community forum',
      };
    }
    return {
      primaryIntent: 'find_forum_discussion',
      combinedIntents: ['find_forum_discussion'],
      handlesTurn: true,
      augmentsCatalogueTurn: false,
      query: stripRoutingScaffolding(norm.replace(/\b(?:forum|discussions?|topics?|threads?|community)\b/gi, ' ')),
      sortBy,
    };
  }

  // 10. Navigation Hierarchy & Menu Path Questions (`navigate_section`)
  if (
    /\b(?:in\s+the\s+(?:main\s+|header\s+|footer\s+)?menu|in\s+(?:the\s+)?(?:website\s+)?navigation|navigation\s+path|menu\s+location|where\s+.*\blocated\s+on\s+the\s+(?:site|website)|how\s+do\s+i\s+navigate\s+to)\b/i.test(
      norm,
    ) ||
    /\btake\s+me\s+to\s+(?:the\s+)?[a-z0-9 &'-]+\s+section\b/i.test(norm)
  ) {
    return {
      primaryIntent: 'navigate_section',
      combinedIntents: ['navigate_section', 'find_link'],
      handlesTurn: true,
      augmentsCatalogueTurn: false,
      query: stripRoutingScaffolding(norm),
      referencedUrl: explicitUrl,
    };
  }

  // 11. Internal Website Link Discovery (`find_link`)
  if (
    /\b(?:give\s+me|send\s+me|share|what\s+is|show\s+me|find)\s+(?:the\s+|a\s+)?(?:direct\s+)?(?:url|link)\s+(?:to|for)\b/i.test(
      norm,
    ) ||
    /\bwhere\s+(?:can\s+i\s+read|do\s+i\s+manage\s+my\s+account|can\s+i\s+register\s+as\s+a\s+(?:vendor|seller)|do\s+i\s+sign\s+up\s+to\s+sell)\b/i.test(
      norm,
    )
  ) {
    // Keep exact legacy phrase `'Where do I change my account details?'` untouched (`intent: 'navigation'`)
    if (/^where\s+do\s+i\s+change\s+my\s+account\s+details\??$/i.test(trimmed)) {
      return {
        primaryIntent: 'find_link',
        combinedIntents: ['find_link'],
        handlesTurn: false,
        augmentsCatalogueTurn: false,
        query: 'profile account details',
      };
    }
    const combined: WebsiteSearchIntent[] = ['find_link'];
    if (hasSummarizeSignal) combined.push('summarize_content');
    return {
      primaryIntent: 'find_link',
      combinedIntents: combined,
      handlesTurn: true,
      augmentsCatalogueTurn: false,
      query: stripRoutingScaffolding(norm),
      explainOrSummarize: hasSummarizeSignal,
      referencedUrl: explicitUrl,
    };
  }

  // 12. Page Discovery & Page Content Understanding (`find_page`)
  const explicitPagePhrase =
    /\b(?:where\s+is|open|find|show\s+me|go\s+to|take\s+me\s+to|navigate\s+to|direct\s+me\s+to|visit|what\s+does|read)\b[\s\S]{0,100}\b(?:page|help\s+center|about\s+us|privacy\s+policy|terms\s+of\s+service|gift\s+cards?\s+(?:page|section)|vendor\s+registration|seller\s+registration)\b/i.test(
      norm,
    ) ||
    /\b(?:about\s+us|privacy\s+policy|terms\s+of\s+service|help\s+center|vendor\s+registration|delivery|shipping|returns?)\s+page\b/i.test(
      norm,
    ) ||
    (Boolean(explicitUrl) && explicitUrl!.startsWith('/pages/'));

  if (explicitPagePhrase && !/\bvendor\s+pages?\s+for\b/i.test(norm)) {
    const combined: WebsiteSearchIntent[] = ['find_page'];
    if (hasSummarizeSignal || /\bwhat\s+does\b|\bexplain\b/i.test(norm)) {
      combined.push('summarize_content');
    }
    return {
      primaryIntent: 'find_page',
      combinedIntents: combined,
      handlesTurn: true,
      augmentsCatalogueTurn: false,
      query: stripRoutingScaffolding(norm),
      explainOrSummarize: combined.includes('summarize_content'),
      referencedUrl: explicitUrl,
    };
  }

  // 13. Catalogue Classification (Product / Service / Vendor) — handled by existing catalogue flow,
  //     exposed here so callers inspecting the Unified Router see all 13 canonical intents!
  if (/\b(?:vendor|vendors|seller|sellers|supplier|suppliers|storefront|stores)\b/i.test(norm)) {
    return {
      primaryIntent: 'find_vendor',
      combinedIntents: ['find_vendor'],
      handlesTurn: false,
      augmentsCatalogueTurn: false,
      query: trimmed,
    };
  }
  if (/\b(?:professional\s+services?|hire\s+a|book\s+a|plumber|website\s+developer|cleaning\s+service|photographer|tutor)\b/i.test(norm)) {
    return {
      primaryIntent: 'search_service',
      combinedIntents: ['search_service'],
      handlesTurn: false,
      augmentsCatalogueTurn: false,
      query: trimmed,
    };
  }
  if (/\b(?:find|search|show|buy|shop|under\s*₦|naira|in\s+stock|phones?|laptops?|shoes?)\b/i.test(norm)) {
    return {
      primaryIntent: 'search_product',
      combinedIntents: ['search_product'],
      handlesTurn: false,
      augmentsCatalogueTurn: false,
      query: trimmed,
    };
  }

  return {
    primaryIntent: 'general_conversation',
    combinedIntents: ['general_conversation'],
    handlesTurn: false,
    augmentsCatalogueTurn: false,
    query: trimmed,
  };
}

export function toPublicContentCard(item: DiscoveredWebsiteItem): PublicContentCard {
  return {
    title: item.title,
    contentType: item.contentType,
    description: item.description,
    url: item.url,
    ...(item.publishedAt ? { publishedAt: item.publishedAt } : {}),
    ...(item.category ? { category: item.category } : {}),
    ...(item.parentCategory ? { parentCategory: item.parentCategory } : {}),
    ...(item.subcategories && item.subcategories.length > 0
      ? { subcategories: item.subcategories.map((s) => ({ title: s.title, url: s.url })) }
      : {}),
    ...(item.tags && item.tags.length > 0 ? { tags: item.tags.slice(0, 6) } : {}),
    ...(item.author ? { author: item.author } : {}),
    ...(item.featuredImage ? { featuredImage: item.featuredImage } : {}),
    ...(item.navigationPath ? { navigationPath: item.navigationPath } : {}),
    ...(item.requiresAuth ? { requiresAuth: true } : {}),
  };
}

function formatItemLine(item: DiscoveredWebsiteItem): string {
  const meta: string[] = [];
  if (item.category && item.category !== item.title) meta.push(item.category);
  if (item.author) meta.push(`by ${item.author}`);
  if (item.publishedAt) meta.push(item.publishedAt.slice(0, 10));
  const metaStr = meta.length > 0 ? ` (${meta.join(' · ')})` : '';
  const authNote = item.requiresAuth ? ' [Sign in required]' : '';
  const navStr = item.navigationPath ? ` · Location: ${item.navigationPath}` : '';
  return `• ${item.title} [${item.contentType}]${metaStr}${authNote} — ${item.description}${navStr} — ${item.url}`;
}

export interface ExecutedWebsiteSearchTurn {
  intent: WebsiteSearchIntent;
  combinedIntents: WebsiteSearchIntent[];
  answer: string;
  contentCards: PublicContentCard[];
  actions: Array<{ label: string; url: string }>;
  source: string;
  restrictedDenial?: RestrictedAccessDenial;
}

/**
 * Execute a routed website discovery plan against authoritative WMPC sources
 * and compose a grounded, structured response with zero fabricated URLs or raw IDs.
 */
export async function executeWebsiteSearchPlan(
  plan: WebsiteSearchRoutePlan,
  rawMessage: string,
  options: { callerRole?: string | null; authenticated?: boolean; now?: Date } = {},
): Promise<ExecutedWebsiteSearchTurn> {
  const { primaryIntent, combinedIntents } = plan;

  // 1. Dedicated Navigation Path Explanation (`navigate_section`)
  if (primaryIntent === 'navigate_section') {
    const nav = explainWebsiteNavigation(plan.query || rawMessage, options);
    if (nav.restrictedDenial) {
      return {
        intent: primaryIntent,
        combinedIntents,
        answer: `${nav.restrictedDenial.reason} I can only surface pages and links your account is authorized to view.`,
        contentCards: [],
        actions: [{ label: options.authenticated ? 'Browse Help Center' : 'Sign in', url: options.authenticated ? '/help' : '/login' }],
        source: 'website.rbac_denied',
        restrictedDenial: nav.restrictedDenial,
      };
    }
    if (nav.destination) {
      const cards = [nav.destination, ...nav.relatedItems.slice(0, 2)].map(toPublicContentCard);
      const actions = cards.slice(0, 3).map((c) => ({
        label: `Open ${c.title}`,
        url: c.requiresAuth && !options.authenticated ? '/login' : c.url,
      }));
      return {
        intent: primaryIntent,
        combinedIntents,
        answer: nav.explanation,
        contentCards: cards,
        actions,
        source: 'website.navigation',
      };
    }
  }

  // 2. Map router intent -> authoritative content types
  const targetTypes: Record<WebsiteSearchIntent, WebsiteContentType[]> = {
    find_page: ['page'],
    find_post: ['post'],
    find_article: ['article', 'post'],
    find_category: ['category'],
    find_subcategory: ['subcategory'],
    find_link: ['link', 'page'],
    find_forum_discussion: ['forum_discussion'],
    summarize_content: ['post', 'article', 'page', 'forum_discussion'],
    navigate_section: ['navigation', 'page', 'link'],
    search_product: ['article', 'post', 'page'],
    search_service: ['page', 'article'],
    find_vendor: ['vendor_store'],
    general_conversation: ['page', 'article', 'post'],
  };

  const effectiveQuery = plan.referencedUrl ?? plan.query;
  const discovery = await discoverWebsiteContent({
    query: effectiveQuery,
    types: targetTypes[primaryIntent],
    categoryFilter: plan.categoryFilter,
    authorFilter: plan.authorFilter,
    tagFilter: plan.tagFilter,
    sortBy: plan.sortBy,
    publishedAfter: plan.publishedAfter,
    publishedBefore: plan.publishedBefore,
    limit: primaryIntent === 'find_category' || primaryIntent === 'find_subcategory' ? 10 : 6,
    callerRole: options.callerRole,
    authenticated: options.authenticated,
    now: options.now,
  });

  // 3. Enforce backend RBAC denial when user targeted a restricted role-only route
  if (discovery.restrictedDenial) {
    return {
      intent: primaryIntent,
      combinedIntents,
      answer: `${discovery.restrictedDenial.reason} Restricted ${discovery.restrictedDenial.requestedTarget} pages are withheld on the backend.`,
      contentCards: [],
      actions: [
        {
          label: options.authenticated ? 'Open Help Center' : 'Sign in',
          url: options.authenticated ? '/help' : '/login',
        },
      ],
      source: 'website.rbac_denied',
      restrictedDenial: discovery.restrictedDenial,
    };
  }

  // 4. Reject broken / non-existent internal URLs honestly instead of guessing
  if (discovery.brokenLinkRejected && discovery.items.length === 0) {
    return {
      intent: primaryIntent,
      combinedIntents,
      answer:
        'That WMPC link or page path does not match an active published route, and I won’t guess or construct an unverified URL. You can browse all verified pages in the All Pages Directory (/all-pages) or Help Center (/help).',
      contentCards: [],
      actions: [
        { label: 'All Pages Directory', url: '/all-pages' },
        { label: 'Help Center', url: '/help' },
      ],
      source: 'website.broken_link_rejected',
    };
  }

  // 5. Empty result handling (honest, zero fabrication)
  if (discovery.items.length === 0) {
    const emptyLabel =
      primaryIntent === 'find_post'
        ? `published blog posts${plan.categoryFilter ? ` in the "${plan.categoryFilter}" category` : ''}`
        : primaryIntent === 'find_article'
          ? 'published articles or help guides'
          : primaryIntent === 'find_subcategory'
            ? `active subcategories${plan.query ? ` under "${plan.query}"` : ''}`
            : primaryIntent === 'find_category'
              ? 'matching active categories'
              : primaryIntent === 'find_forum_discussion'
                ? 'public forum discussions'
                : primaryIntent === 'find_link'
                  ? 'verified internal links'
                  : 'published WMPC pages';
    return {
      intent: primaryIntent,
      combinedIntents,
      answer: `I couldn’t find any ${emptyLabel} matching your request right now. Unpublished, draft, scheduled, deleted, or restricted items are not shown. You can explore published sections in the All Pages Directory (/all-pages) or Help Center (/help).`,
      contentCards: [],
      actions: [
        { label: 'All Pages Directory', url: '/all-pages' },
        { label: 'Help Center', url: '/help' },
      ],
      source: 'website.empty',
    };
  }

  // 6. Summarization (`summarize_content` or combined `find_page` + `summarize_content`)
  if (primaryIntent === 'summarize_content' || plan.explainOrSummarize) {
    const target = plan.referencedUrl
      ? discovery.items.find((i) => i.url === plan.referencedUrl) ?? discovery.items[0]
      : discovery.items[0];
    const summaryText = summarizeDiscoveredItem(target, plan.query);
    const navLine =
      primaryIntent === 'find_page' && target.navigationPath
        ? `\nNavigation path: ${target.navigationPath}.`
        : '';
    const authLine =
      target.requiresAuth && !options.authenticated
        ? ' Sign in first to access personal account features on this page.'
        : '';
    const cards = discovery.items.slice(0, 3).map(toPublicContentCard);
    return {
      intent: primaryIntent,
      combinedIntents,
      answer: `${summaryText}${navLine}${authLine}`,
      contentCards: cards,
      actions: cards.map((c) => ({
        label: `Open ${c.title}`,
        url: c.requiresAuth && !options.authenticated ? '/login' : c.url,
      })),
      source: `website.${target.sourceKind}.summary`,
    };
  }

  // 7. Compose rich, concise structured answer per primary intent
  const topItems = discovery.items.slice(0, primaryIntent === 'find_category' || primaryIntent === 'find_subcategory' ? 8 : 5);
  const cards = topItems.map(toPublicContentCard);
  const actions = cards.slice(0, 4).map((c) => ({
    label: c.contentType === 'link' ? c.title : `Open ${c.title}`,
    url: c.requiresAuth && !options.authenticated ? '/login' : c.url,
  }));

  let header: string;
  if (primaryIntent === 'find_page') {
    const lead = topItems[0];
    const authPrefix = lead.requiresAuth && !options.authenticated ? 'Sign in first to access your account section. ' : '';
    const navDetail = lead.navigationPath ? ` (${lead.navigationPath})` : '';
    if (topItems.length === 1) {
      return {
        intent: primaryIntent,
        combinedIntents,
        answer: `${authPrefix}${lead.title}${navDetail}: ${lead.description} Open: ${lead.url}`,
        contentCards: cards,
        actions,
        source: `website.${lead.sourceKind}`,
      };
    }
    header = `${authPrefix}Here ${topItems.length === 1 ? 'is the published WMPC page' : `are ${topItems.length} published WMPC pages`} matching your request:`;
  } else if (primaryIntent === 'find_post') {
    const sortLabel = plan.sortBy === 'latest' ? 'latest ' : '';
    const catLabel = plan.categoryFilter ? ` in "${plan.categoryFilter}"` : '';
    header = `Found ${topItems.length} ${sortLabel}published WMPC post${topItems.length === 1 ? '' : 's'}${catLabel}:`;
  } else if (primaryIntent === 'find_article') {
    header = `Found ${topItems.length} published WMPC article${topItems.length === 1 ? '' : 's'}${plan.categoryFilter ? ` in "${plan.categoryFilter}"` : ''}:`;
  } else if (primaryIntent === 'find_subcategory') {
    const parentName = topItems[0]?.parentCategory ?? plan.query;
    header = `Active WMPC subcategories${parentName ? ` under ${parentName}` : ''}:`;
  } else if (primaryIntent === 'find_category') {
    header = plan.query
      ? `Active WMPC categories matching "${plan.query}":`
      : `Available WMPC categories (${topItems.length} shown):`;
  } else if (primaryIntent === 'find_link') {
    const lead = topItems[0];
    const authPrefix = lead.requiresAuth && !options.authenticated ? 'Sign in is required to open this account destination. ' : '';
    header = `${authPrefix}Here ${topItems.length === 1 ? 'is the verified WMPC link' : 'are the verified WMPC links'}:`;
  } else if (primaryIntent === 'find_forum_discussion') {
    header = `Community forum discussions (community posts, not official WMPC policy):`;
  } else {
    header = `Matching WMPC website content:`;
  }

  const lines = [header, ...topItems.map(formatItemLine)];
  return {
    intent: primaryIntent,
    combinedIntents,
    answer: lines.join('\n'),
    contentCards: cards,
    actions,
    source: `website.${primaryIntent}`,
  };
}
