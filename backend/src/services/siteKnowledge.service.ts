import catalog from '../data/siteCatalog.json';
import sectionContent from '../data/siteSectionContent.json';
import { benefitsOverview } from './healthcare/healthBenefits.service.js';

/**
 * Website comprehension for the WMPC assistant.
 *
 * The assistant used to treat every question as a catalogue lookup: "tell me
 * about Creator Hub" became a product search for "creator hub", found nothing,
 * and answered "I couldn't find a matching product". The website itself was
 * never indexed, so questions about pages, sections, features and categories
 * had no source to retrieve from.
 *
 * This module is that source. It reads the generated mirror of the website's
 * own page catalogue (`frontend/src/lib/siteCatalog.ts` → `data/siteCatalog.json`)
 * and resolves a question to the page it is really about, then answers from:
 *   • the catalogue's published title, group and description for every page,
 *   • curated extracts of published page content (`data/siteSectionContent.json`)
 *     with provenance back to the page component,
 *   • live backend services where the page itself is dynamic (health benefits),
 *   • the page's real child pages, so new sub-sections are covered automatically.
 *
 * Nothing here is a canned answer for a specific question: adding a page to the
 * website catalogue makes it describable, and publishing CMS content makes it
 * retrievable, without touching this file.
 */

export interface SitePageEntry {
  href: string;
  label: string;
  group: string;
  description: string;
  menu?: boolean;
  authOnly?: boolean;
  featured?: boolean;
  badge?: string;
}

interface SectionFact { title: string; detail: string }
export interface SiteSectionContent {
  source: string;
  intro?: string;
  whatYouCanDo?: SectionFact[];
  tools?: SectionFact[];
  payouts?: string;
  notice?: string;
  howToAccess?: string[];
  links?: SiteLink[];
  live?: 'healthBenefits';
}

export interface SiteLink { label: string; url: string }

export type SiteQueryMode = 'describe' | 'navigate' | 'access' | 'directory' | 'categories';

export interface SiteMatch {
  mode: SiteQueryMode;
  /** The page the question is about, when it resolved to one. */
  page?: SitePageEntry;
  /** What the user actually named, after scaffolding was stripped. */
  subject: string;
  /** The message as normalised, so an answer can check what it really asked. */
  query?: string;
  /** True when the question only makes sense against the previous page. */
  continuation?: boolean;
}

export const SITE_PAGES: SitePageEntry[] = catalog as SitePageEntry[];
const SECTION_CONTENT = sectionContent as Record<string, SiteSectionContent>;

/** Group order used by the website's own menu (`PAGE_GROUPS`). */
export const SITE_PAGE_GROUPS = ['Shop', 'Services & Experiences', 'Sell & Grow', 'Company', 'Platform', 'Help & Legal', 'My Account'];

/** Words that describe the WEBSITE rather than a subject on it. */
const GENERIC_SITE_TOKENS = new Set([
  'wmpc', 'windels', 'marketplace', 'community', 'site', 'website', 'platform', 'page', 'pages', 'section',
  'sections', 'feature', 'features', 'area', 'areas', 'menu', 'menus', 'navigation', 'link', 'links',
  'hub', 'all', 'the', 'a', 'an', 'of', 'and', 'or', 'on', 'in', 'to', 'for', 'about', 'your', 'our',
  'there', 'this', 'that', 'these', 'those', 'it', 'its', 'me', 'my', 'i', 'you', 'we', 'us', 'please',
  'available', 'main', 'exactly', 'actually', 'kindly', 'some', 'any', 'what', 'which', 'how', 'does',
  'do', 'is', 'are', 'can', 'could', 'would', 'should', 'will', 'more', 'other', 'details', 'detail',
  'shop', 'shopping', 'browse', 'find', 'search', 'help',
]);

/** Verbs that ask HOW to get somewhere / get started — not what a thing is. */
const ACCESS_TOKENS = new Set(['join', 'joining', 'signup', 'register', 'registration', 'subscribe', 'access', 'use', 'using', 'start', 'starting', 'apply', 'apply', 'create', 'setup', 'get', 'getting', 'participate', 'enrol', 'enroll', 'enrolment', 'enrollment', 'onboard', 'onboarding']);

/** Leading scaffolding stripped before the subject is read. */
const LEAD_INS = [
  'please can you', 'can you please', 'could you please', 'please tell me about', 'can you tell me about', 'could you tell me about',
  'please tell me more about', 'tell me more about', 'tell me about', 'tell me', 'what can i do on', 'what can i do in',
  'what can i do with', 'what can you do on', 'what is there on', 'what is on', 'what are the benefits of', 'what are the benefits to',
  'benefits of', 'what is the purpose of', 'what is', 'what are', "what's", 'whats', 'explain how', 'explain what', 'explain',
  'describe', 'define', 'how does', 'how do i use', 'how do i access', 'how do i join', 'how do i find', 'how do i get to',
  'how do i get started with', 'how do i start', 'how do i', 'how can i', 'where can i find', 'where do i find', 'where is',
  'where can i see', 'take me to', 'take me', 'bring me to', 'navigate to', 'go to', 'open', 'show me', 'link me to',
  'direct me to', 'jump to', 'i want to know about', 'i would like to know about', 'tell me all about', 'learn about',
  'more about', 'about',
];

/**
 * Nouns that describe a RELATIONSHIP to something ("the benefits of…", "this
 * feature") rather than naming a page. On their own they must never choose a
 * page — otherwise "what are the benefits of joining?" after Creator Hub would
 * jump to Health benefits & insurance.
 */
const NON_DECISIVE_TOKENS = new Set(['benefit', 'benefits', 'feature', 'features', 'information', 'info', 'detail', 'details', 'option', 'options', 'pricing', 'cost', 'work', 'works', 'thing', 'things', 'page', 'pages', 'section', 'sections', 'hub', 'site', 'website', 'platform', 'area', 'service', 'services', 'product', 'products', 'stuff']);

/** Words that mean "the thing we were just talking about". */
const ANAPHORA = /^(?:that|this|it|there|the same|that one|this one|that page|this page|that section|this section|that feature|this feature|that hub|that area)\b/;

/**
 * Does the message ask for a *page* rather than a listing? Used only when a
 * catalogue search already returned nothing, so a question shaped like
 * navigation is answered as "no page by that name" with the directory — never
 * as "no matching product".
 */
export function siteLookupShape(message: string): boolean {
  const text = normalizeSiteText(message);
  if (!text) return false;
  return /\btake me to\b/.test(text)
    || /\bwhere (is|are|can i find|do i find|do i get|would i find)\b/.test(text)
    || /\bhow do i (get to|reach|access|find|open)\b/.test(text)
    || /\b(what|which) page\b/.test(text)
    || /\b(is there a|do you have a) (page|section) (for|about|on)\b/.test(text);
}

export function normalizeSiteText(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    // Spelling is not a different page: the catalogue is written with US
    // spellings, so the common British forms normalise to the same key. This
    // keeps "the help centre" and "Help Center" the same destination.
    .replace(/\bcentres\b/g, 'centers')
    .replace(/\bcentre\b/g, 'center')
    .replace(/\bcolour(s|ed|ing)?\b/g, 'color$1')
    .replace(/\bcatalogue(s)?\b/g, 'catalog$1')
    .replace(/\bprogramme(s)?\b/g, 'program$1')
    .replace(/\borganisation(s)?\b/g, 'organization$1')
    .replace(/\blicence(s|d)?\b/g, 'license$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokensOf(value: string): string[] {
  return normalizeSiteText(value).split(' ').filter(Boolean);
}

function stripSuffixSuffix(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.endsWith('sses')) return word.slice(0, -2);
  if (word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('us')) return word.slice(0, -1);
  return word;
}

function singularTokens(value: string): string[] {
  return tokensOf(value).map(stripSuffixSuffix);
}

/**
 * Every phrase a visitor could plausibly use for a page: its published label,
 * the label without the "WMPC"/"all" prefix, its route words and the route's
 * leaf segment ("/health/benefits" → "health benefits", "benefits").
 */
export function siteAliases(entry: SitePageEntry): string[] {
  const aliases = new Set<string>();
  const label = normalizeSiteText(entry.label);
  aliases.add(label);
  aliases.add(label.replace(/\bwmpc\b/g, ' ').replace(/\ball\b/g, ' ').replace(/\s+/g, ' ').trim());
  const segments = entry.href.split('/').filter(Boolean).map(segment => normalizeSiteText(segment.replace(/-/g, ' ')));
  if (segments.length) {
    aliases.add(segments.join(' '));
    const leaf = segments[segments.length - 1];
    aliases.add(leaf);
    if (segments.length > 1) aliases.add(`${segments[segments.length - 2]} ${leaf}`);
  }
  return [...aliases].map(alias => alias.replace(/\s+/g, ' ').trim()).filter(alias => alias.length > 1);
}

interface IndexedPage { page: SitePageEntry; aliases: string[] }

let index: IndexedPage[] | undefined;
function siteIndex(): IndexedPage[] {
  if (!index) {
    index = SITE_PAGES.map(page => ({
      page,
      aliases: siteAliases(page),
    }));
  }
  return index;
}

/** Look a subject up in the website catalogue. Returns nothing rather than guessing. */
/**
 * A page's own published name, matched as a whole phrase. Names made only of
 * words the token filter drops ("About WMPC", "Shop all products") still match.
 */
export function findSitePageByLabel(text: string): SitePageEntry | undefined {
  const named = normalizeSiteText(text).replace(/^(?:the|a|an) /, '');
  if (!named) return undefined;
  return SITE_PAGES.find(page => normalizeSiteText(page.label).replace(/^(?:the|a|an) /, '') === named);
}

export function findSitePage(subject: string): SitePageEntry | undefined {
  const exact = findSitePageByLabel(subject);
  if (exact) return exact;
  const raw = singularTokens(subject);
  const scored = raw.filter(token => !GENERIC_SITE_TOKENS.has(token));
  // Access words ("join", "access", "use") name a relationship to the page, not
  // the page itself, so "how do I join creator hub" still resolves to Creator hub.
  const tokens = scored.filter(token => !ACCESS_TOKENS.has(token));
  const effective = tokens.length ? tokens : [];
  if (!effective.length) return undefined;
  // "benefits", "this feature", "the hub" — meaningful only in context.
  if (effective.length === 1 && NON_DECISIVE_TOKENS.has(effective[0])) return undefined;
  const wanted = effective.join(' ');
  const wantedSet = new Set(effective);
  let best: { page: SitePageEntry; score: number } | undefined;
  for (const entry of siteIndex()) {
    let score = 0;
    for (const alias of entry.aliases) {
      const aliasTokens = singularTokens(alias).filter(token => !GENERIC_SITE_TOKENS.has(token));
      // A one-word alias is a name, not a subject: "help", "sell" and "store"
      // must only match when that word IS the question, otherwise every
      // sentence containing it would become a page lookup.
      if (alias === wanted || (aliasTokens.length > 0 && aliasTokens.join(' ') === wanted)) {
        score = Math.max(score, 100);
        continue;
      }
      if (aliasTokens.length < 2) continue;
      const aliasSet = new Set(aliasTokens);
      const containsAll = effective.every(token => aliasSet.has(token));
      const containedIn = aliasTokens.every(token => wantedSet.has(token));
      if (containsAll && effective.length === aliasTokens.length) score = Math.max(score, 95);
      else if (containsAll) score = Math.max(score, 78 + Math.round((effective.length / Math.max(aliasTokens.length, 1)) * 10));
      else if (containedIn) score = Math.max(score, 70);
    }
    if (!score) continue;
    if (!best || score > best.score || (score === best.score && entry.page.href.length < best.page.href.length)) {
      best = { page: entry.page, score };
    }
  }
  // One word alone may only ever be an exact page name; a partial match needs
  // at least two words that belong to the page's own name.
  if (!best) return undefined;
  if (best.score < 70) return undefined;
  if (effective.length < 2 && best.score < 95) return undefined;
  return best.page;
}

/** The pages that sit directly beneath a section (`/health` → its nine sub-pages). */
export function siteChildPages(page: SitePageEntry): SitePageEntry[] {
  const prefix = `${page.href}/`;
  return SITE_PAGES.filter(entry => entry.href.startsWith(prefix) && !entry.href.slice(prefix.length).includes('/'));
}

/** Menu destinations, grouped the way the website's own menu groups them. */
export function siteDirectory(options: { menuOnly?: boolean; includeAuthOnly?: boolean } = {}): Array<{ group: string; pages: SitePageEntry[] }> {
  const pages = SITE_PAGES.filter(page => (options.menuOnly ? page.menu !== false : true)
    && (options.includeAuthOnly ? true : !page.authOnly));
  return SITE_PAGE_GROUPS
    .map(group => ({ group, pages: pages.filter(page => page.group === group) }))
    .filter(entry => entry.pages.length > 0);
}

const CATEGORY_STRUCTURE = /\b(?:categor(?:y|ies)|departments?|verticals?)\b/;
/** Words that ask about the site's structure rather than naming a page. */
const SITE_STRUCTURE_WORDS = new Set(['where', 'what', 'which', 'show', 'list', 'tell', 'me', 'is', 'are', 'was', 'the', 'a', 'an', 'of', 'on', 'in', 'to', 'at', 'for', 'wmpc', 'windels', 'site', 'website', 'platform', 'marketplace', 'page', 'pages', 'section', 'sections', 'feature', 'features', 'area', 'areas', 'hub', 'all', 'every', 'available', 'other', 'else', 'main', 'explore', 'browse', 'find', 'open', 'go', 'take', 'can', 'i', 'you', 'do', 'does', 'have', 'offer', 'please', 'it', 'this', 'that', 'there', 'here', 'my', 'and']);
const FEATURE_STRUCTURE = /\b(?:features?|capabilit(?:y|ies)|what else|everything|services)\b/;
const STRUCTURE_QUESTION = /\b(?:available|what|which|show|list|tell|explore|browse|all|other|else|does|have|offer|on wmpc|on the (?:site|website|platform))\b/;
/** Explicit shopping intent must never be hijacked by a page description. */
const SHOPPING_SIGNAL = /\b(?:buy|buying|purchase|price|prices|pricing|cost|cheap|cheapest|cheaper|affordable|under|below|budget|deal|deals|discount|cart|basket|checkout|order|orders|delivery to|in stock|for sale|shop for)\b/;
const NAVIGATION_LEAD = /^(?:take me to|take me|bring me to|navigate to|go to|open|jump to|direct me to|link me to|where (?:is|can i find|do i find)|show me where)\b/;
/**
 * Support, policy and account topics have their own answer paths (published
 * Help/FAQ retrieval, sign-in guidance, order tracking). A page that happens to
 * share a word with them must never take the question over: "what is your
 * return policy?" is a policy question, not the Returns page.
 */
const SUPPORT_SIGNAL = /\b(?:policy|policies|refunds?|returns?|warrant(?:y|ies)|complaints?|disputes?|shipping|deliver(?:y|ies)|payments?|invoices?|receipts?|cancell?(?:ation|ed)?|passwords?|log ?in|sign ?in|track(?:ing)?|charges?|charged|wallet|cart|basket|checkout|orders?|bookings?|tickets?|reservations?|coupons?|promos?|promotions?|vouchers?|discounts?|accounts?|profiles?|commissions?|fees?)\b/;
/** Hub pages that belong to catalogue browsing unless the user asks for them by name. */
const GENERIC_HUB_HREFS = new Set(['/', '/products', '/services', '/store', '/search', '/deals', '/categories', '/recommendations', '/food-vendors', '/professional-services']);
const ACCESS_LEAD = /^(?:how (?:do|can) i (?:join|sign ?up|register|subscribe|access|use|start|apply|get started|get access|create|set ?up|enrol|enroll)|what do i need to (?:join|access|use|start)|how do i get started|how does? (?:joining|onboarding|signing up) work)\b/;
const INFO_LEAD = /^(?:tell me|what|explain|describe|define|how does|how do|where|which|can you tell|is there|are there|why|benefits?)\b/;
/**
 * A yes/no question ("Can I download?", "Does it cover my family?") names no
 * subject of its own, so it is about whatever the conversation was about.
 */
const ASK_FRAME = /^(?:does|do|can|could|would|will|should|may|is|are|am|has|have)\b/;

/** Remove the question's lead-in ("tell me about", "what is", "take me to") but keep the words. */
export function siteSubjectLoose(message: string): string {
  let text = normalizeSiteText(message);
  for (const lead of LEAD_INS) {
    if (text === lead) return '';
    if (text.startsWith(`${lead} `)) { text = text.slice(lead.length + 1); break; }
  }
  return text;
}

/** Strip question scaffolding so only the subject remains. */
export function siteSubject(message: string): string {
  const text = siteSubjectLoose(message);
  // "on WMPC", "in the marketplace" are places, not subjects. "about WMPC" is
  // deliberately kept: it is the name of a real page.
  const withoutPlace = text
    .replace(/\b(?:on|in|at) (?:the )?(?:wmpc|windels)(?: marketplace| website| site| platform| com)?\b/g, ' ')
    .replace(/\b(?:on|in) (?:the )?(?:website|site|platform|marketplace|app)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (withoutPlace || text)
    .replace(/\b(?:please|kindly|thanks|thank you|for me)\b/g, ' ')
    .replace(/\b(?:work|works|working)\b/g, ' ')
    .replace(/\b(?:section|page|feature|area|hub)\b/g, match => (match === 'hub' ? match : ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Decide whether a message is about the WEBSITE (a page, section, feature,
 * category or its navigation) and, if so, which page it is about.
 *
 * Returns `undefined` for anything that belongs to the catalogue, the account
 * or the support desk, so existing routing is untouched.
 */
export function classifySiteQuestion(message: string, previousEntity?: string): SiteMatch | undefined {
  const text = normalizeSiteText(message);
  if (!text) return undefined;
  const previousPage = previousEntity ? SITE_PAGES.find(page => page.href === previousEntity) : undefined;
  if (SHOPPING_SIGNAL.test(text) && !NAVIGATION_LEAD.test(text)) return undefined;
  // Naming a page by its published label is unambiguous: "What is Delivery &
  // Fulfilment?" and "What is All Services?" are questions about those pages,
  // even though "delivery" and "services" also appear in support wording.
  const exactLabel = findSitePageByLabel(message) ?? findSitePageByLabel(siteSubjectLoose(message));
  // Account, order, payment and policy topics always keep their dedicated
  // answer path, even when phrased as navigation ("where is my wallet?"). A
  // public page named exactly by the user is the one exception — "delivery &
  // fulfilment" is a page, while "my wallet" is private account data.
  const namedPublicPage = Boolean(exactLabel && !exactLabel.authOnly && INFO_LEAD.test(text));
  if (SUPPORT_SIGNAL.test(text) && !namedPublicPage) return undefined;

  // Structure of the website itself: its categories and its feature set.
  if (CATEGORY_STRUCTURE.test(text) && STRUCTURE_QUESTION.test(text)) {
    const resolved = findSitePage(siteSubject(message));
    if (!resolved || resolved.href === '/categories') return { mode: 'categories', subject: 'categories' };
  }
  if (FEATURE_STRUCTURE.test(text) && STRUCTURE_QUESTION.test(text) && !findSitePage(siteSubject(message))
    && /\b(?:features?|capabilit(?:y|ies)|what else|everything|services)\b/.test(text)) {
    // "what services are available" is a service search, not a site tour.
    if (!/\b(?:service|services)\b/.test(text) || /\b(?:website|site|platform|wmpc|pages?|sections?|features?)\b/.test(text)) {
      return { mode: 'directory', subject: 'features' };
    }
  }

  const subject = siteSubject(message);
  // The page's own name wins wherever it appears in the sentence, before any
  // fuzzy token matching that a stray word could otherwise bend.
  const direct = exactLabel
    ?? findSitePageByLabel(subject)
    ?? findSitePage(subject)
    ?? findSitePage(message);
  const anaphora = ANAPHORA.test(subject) || ANAPHORA.test(text) || !subject.trim();
  // A pronoun or a bare "how do I join?" only means something in context.
  const followUp = !direct && previousPage && (anaphora || ACCESS_LEAD.test(text) || INFO_LEAD.test(text) || ASK_FRAME.test(text) || NAVIGATION_LEAD.test(text))
    ? previousPage
    : undefined;
  const page = direct ?? followUp;
  if (!page) {
    // A question about "this feature/page/section" with nothing in context still
    // deserves the website's structure instead of a catalogue search. A NAMED page
    // that is not in the catalogue (e.g. "About Us", which lives in the content index)
    // must reach the content search, not the directory: before this, "Where is the
    // About Us page?" listed every page instead of /about.
    const namedSubject = siteSubject(message).split(/\s+/).some(word => word && !SITE_STRUCTURE_WORDS.has(word));
    if (!namedSubject && INFO_LEAD.test(text) && /\b(?:feature|features|page|pages|section|sections|site|website|platform)\b/.test(text)) {
      return { mode: 'directory', subject: 'features' };
    }
    return undefined;
  }
  // "/services", "/products" and friends are catalogue entrances, not sections
  // to explain — unless the user explicitly asks to go there.
  if (GENERIC_HUB_HREFS.has(page.href) && !exactLabel && !NAVIGATION_LEAD.test(text) && !ACCESS_LEAD.test(text)) return undefined;

  const asksAboutThatThing = direct
    ? true
    // A follow-up must actually be a question ABOUT the previous subject, not a
    // new request that merely follows it.
    : anaphora || ACCESS_LEAD.test(text) || ASK_FRAME.test(text) || /^(?:what|how|where|which|why|can|is|are|tell me|explain)\b/.test(text);
  if (!asksAboutThatThing) return undefined;

  const mode: SiteQueryMode = NAVIGATION_LEAD.test(text) ? 'navigate' : ACCESS_LEAD.test(text) ? 'access' : 'describe';
  return { mode, page, subject: subject || normalizeSiteText(page.label), query: text, continuation: !direct };
}

/** Links shown beside an answer, primary destination first. */
export function siteLinksFor(page: SitePageEntry, extra: SiteLink[] = []): SiteLink[] {
  const seen = new Set<string>();
  const links: SiteLink[] = [];
  const push = (link: SiteLink) => {
    if (!link?.url || seen.has(link.url)) return;
    seen.add(link.url);
    links.push(link);
  };
  push({ label: page.label, url: page.href });
  for (const link of SECTION_CONTENT[page.href]?.links ?? []) push(link);
  for (const link of extra) push(link);
  for (const child of siteChildPages(page).slice(0, 3)) push({ label: child.label, url: child.href });
  return links;
}

function bulletList(items: string[], max = 6): string[] {
  return items.slice(0, max).map(item => `• ${item}`);
}

/**
 * Compose the answer for a website question from published content only.
 * Nothing is inferred: when a page publishes only a summary, the answer says so.
 */
export async function buildSiteAnswer(match: SiteMatch): Promise<{ answer: string; source: string; links: SiteLink[] }> {
  if (match.mode === 'categories') {
    const groups = siteDirectory({ menuOnly: true });
    const lines = ['WMPC is organised into these sections:'];
    for (const entry of groups) {
      lines.push(`• ${entry.group} — ${entry.pages.length} page${entry.pages.length === 1 ? '' : 's'}, for example ${entry.pages.slice(0, 3).map(page => page.label).join(', ')}.`);
    }
    lines.push('Product and service categories are listed separately under Categories, and the full page directory is on All pages.');
    return {
      answer: lines.join('\n'),
      source: 'site.categories',
      links: [{ label: 'Categories', url: '/categories' }, { label: 'All pages', url: '/all-pages' }, { label: 'Services', url: '/services' }],
    };
  }

  if (match.mode === 'directory' || !match.page) {
    const groups = siteDirectory({ menuOnly: true });
    const featured = SITE_PAGES.filter(page => page.featured && !page.authOnly).slice(0, 8);
    const lines = ['Beyond the catalogue, WMPC publishes these areas:'];
    for (const entry of groups) {
      lines.push(`• ${entry.group}: ${entry.pages.slice(0, 6).map(page => page.label).join(', ')}${entry.pages.length > 6 ? `, and ${entry.pages.length - 6} more` : ''}.`);
    }
    if (featured.length) lines.push(`Popular destinations: ${featured.map(page => page.label).join(', ')}.`);
    lines.push('Ask me about any of them and I’ll open the page or explain what it does.');
    return {
      answer: lines.join('\n'),
      source: 'site.directory',
      links: [{ label: 'All pages', url: '/all-pages' }, { label: 'Categories', url: '/categories' }, { label: 'Help', url: '/help' }],
    };
  }

  const page = match.page;
  const section = SECTION_CONTENT[page.href];
  const intro = section?.intro ?? page.description;
  const navigating = match.mode === 'navigate';
  const joining = match.mode === 'access';
  // A follow-up ("Can I download?", "Does it cover my family?") is answered as
  // a continuation of the same page, in different words from the first answer.
  const continuing = Boolean(match.continuation) && !navigating && !joining;
  const lines: string[] = [navigating
    ? `Opening ${page.label} — ${intro}`
    : continuing
      ? `Still on ${page.label} — ${intro}`
      : `${page.label}${page.group ? ` (${page.group})` : ''} — ${intro}`];

  const published = section?.whatYouCanDo ?? [];
  const facts: string[] = published.map(fact => `${fact.title} — ${fact.detail}`);
  if (!navigating && !joining) {
    for (const child of siteChildPages(page).filter(child => !child.authOnly).slice(0, 6)) {
      facts.push(`${child.label} — ${child.description}`);
    }
  }
  if (facts.length) {
    lines.push(`What you can do there:\n${bulletList(facts, navigating ? 3 : joining ? 2 : 6).join('\n')}`);
  }

  const access = section?.howToAccess ?? (page.authOnly
    ? ['Sign in first — this page is only available on your own account.']
    : [`Open ${page.label} from the menu, or use the link below.`]);
  const accessBlock = `How to get there:\n${access.map((step, index) => `${index + 1}. ${step}`).join('\n')}`;

  if (joining) lines.push(accessBlock);

  if (section?.live === 'healthBenefits') {
    const overview = benefitsOverview();
    lines.push(`Direct insurer billing today:\n• ${overview.howCoverWorksToday}`);
    if (overview.integrations.length) {
      lines.push(`Configured integrations: ${overview.integrations.map(i => `${i.name} (${i.type.replace(/_/g, ' ').toLowerCase()}, ${i.countries.join(', ')})`).join('; ')}.`);
    }
    lines.push(`How to confirm your cover:\n${overview.steps.map((step, index) => `${index + 1}. ${step}`).join('\n')}`);
    lines.push(overview.notice);
  }

  if (!navigating) {
    const tools = section?.tools ?? [];
    if (tools.length) lines.push(`How it works:\n${bulletList(tools.map(tool => `${tool.title} — ${tool.detail}`)).join('\n')}`);
    if (section?.payouts) lines.push(`Payouts: ${section.payouts}`);
  }

  if (!navigating && !joining) lines.push(accessBlock);
  if (section?.notice) lines.push(section.notice);

  if (!facts.length && !section) {
    lines.push('That page publishes a summary only, so this is everything WMPC has documented about it — open it for the live detail.');
  }

  if (continuing && match.query) {
    const gap = uncoveredTopics(match.query, `${page.label} ${page.description} ${lines.join(' ')}`);
    if (gap.length) {
      const named = gap.slice(0, 3).map(word => `“${word}”`).join(gap.length === 2 ? ' and ' : ', ');
      lines.push(`The published page does not mention ${named}, so I can't confirm it — WMPC has not published that detail and I won't guess. The page above is the whole of what is documented; anything else needs Customer Care.`);
    }
  }

  return {
    answer: lines.join('\n\n'),
    source: `site.page.${page.href}`,
    links: siteLinksFor(page),
  };
}


/** Words that carry no topic on their own inside a follow-up question. */
const QUESTION_STOP = new Set([
  'does', 'do', 'can', 'could', 'would', 'will', 'should', 'may', 'is', 'are', 'am', 'has', 'have',
  'what', 'which', 'who', 'when', 'why', 'where', 'how', 'tell', 'explain', 'show', 'please', 'need',
  'want', 'like', 'know', 'get', 'got', 'use', 'using', 'work', 'works', 'about', 'there', 'here',
  'this', 'that', 'these', 'those', 'they', 'them', 'their', 'its', 'it', 'we', 'our', 'us', 'you',
  'your', 'i', 'my', 'me', 'mine', 'the', 'a', 'an', 'and', 'or', 'but', 'if', 'any', 'some', 'all',
  'more', 'most', 'other', 'also', 'then', 'than', 'so', 'to', 'of', 'for', 'from', 'with', 'without',
  'in', 'on', 'at', 'by', 'as', 'be', 'been', 'being', 'was', 'were', 'available', 'offer', 'offers',
  'provide', 'provides', 'include', 'includes', 'support', 'supports',
]);

/** The content words of a question, plural/singular folded. */
export function questionTopics(question: string): string[] {
  const words = String(question ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(w => w.length > 2 && !QUESTION_STOP.has(w));
  return [...new Set(words)];
}

/**
 * Which words in the question the published page says nothing about. Used to
 * admit a gap instead of inventing an answer: if the visitor asks whether the
 * plan covers their family and the page never mentions a family, the honest
 * answer is that WMPC has not published it.
 */
export function uncoveredTopics(question: string, published: string): string[] {
  const haystack = ` ${String(published ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  const covered = (word: string) => haystack.includes(` ${word} `)
    || haystack.includes(` ${word}s `)
    || haystack.includes(` ${word.replace(/s$/, '')} `)
    || haystack.includes(` ${word}es `);
  return questionTopics(question).filter(word => !covered(word));
}

/**
 * The page a previous answer was pointing at. Used when a short follow-up
 * ("What do I need?") names no subject of its own: rather than falling back to
 * "what products are you looking for?", the assistant offers the place the
 * conversation had reached, taken from a route the answer already contained.
 */
export function sitePageInText(text: string): SitePageEntry | undefined {
  const haystack = String(text ?? '');
  if (!haystack) return undefined;
  // Routes appear as whole tokens ("open /track-order"), never inside a path.
  const tokens = new Set(haystack.split(/[^\w/?#=&.-]+/).map(token => token.replace(/\.+$/, '')));
  const byHref = [...SITE_PAGES]
    .filter(page => page.href !== '/')
    .sort((a, b) => b.href.length - a.href.length)
    .find(page => tokens.has(page.href));
  if (byHref) return byHref;
  // Answers name their destination by label ("or use the Track order page"),
  // so the longest published label inside the text is the page it described.
  const lowered = haystack.toLowerCase();
  const hasLabel = (label: string) => new RegExp(`(?:^|[^a-z0-9])${label.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`).test(lowered);
  return [...SITE_PAGES]
    .filter(page => page.label.length >= 6 && !GENERIC_HUB_HREFS.has(page.href) && !page.authOnly)
    .sort((a, b) => b.label.length - a.label.length)
    .find(page => hasLabel(page.label));
}

/** Display label for the page a follow-up is about. */
export function sitePageLabel(href: string): string | undefined {
  return SITE_PAGES.find(page => page.href === href)?.label;
}
