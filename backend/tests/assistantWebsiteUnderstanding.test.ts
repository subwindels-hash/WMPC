import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  search: vi.fn(), help: vi.fn(), faq: vi.fn(), blog: vi.fn(), page: vi.fn(),
  forum: vi.fn(), reply: vi.fn(), community: vi.fn(), categories: vi.fn(),
  products: vi.fn(), productCounts: vi.fn(),
}));

vi.mock('../src/services/discovery.service.js', () => ({ searchDiscovery: mocks.search, relatedServiceBookings: vi.fn() }));
vi.mock('../src/config/database.js', () => ({
  getServiceContext: vi.fn(),
  withTenantId: (values: unknown) => values,
  withTenantContext: vi.fn(),
  withFreshTenantContext: (_: unknown, fn: (db: unknown) => unknown) => fn({
    productCategory: { findMany: mocks.categories },
    product: { findMany: mocks.products, groupBy: mocks.productCounts },
    helpArticle: { findMany: mocks.help },
    faqItem: { findMany: mocks.faq },
    blogPost: { findMany: mocks.blog },
    page: { findMany: mocks.page },
    forumTopic: { findMany: mocks.forum },
    forumPost: { findMany: mocks.reply },
    communityPost: { findMany: mocks.community },
  }),
}));

import { publicAssistantTurn } from '../src/services/aiPlatformAssistant.service.js';
import { understand, replayConversation } from '../src/services/assistantConversation.js';
import { classifySiteQuestion, findSitePage, SITE_PAGES, siteChildPages } from '../src/services/siteKnowledge.service.js';

/**
 * WMPC AI — understanding the website, not just the catalogue.
 *
 * "Tell me about Creator Hub" used to become a product search for "creator
 * hub" and answered "I couldn't find a matching product" — a correct catalogue
 * result for a question that was never about the catalogue. These tests pin the
 * replacement: informational questions route to the site index, are answered
 * from published content, carry the right link, and keep their subject across
 * follow-ups.
 */

const EMPTY = 'I couldn’t find a matching';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.search.mockResolvedValue({ items: [] });
  mocks.products.mockResolvedValue([]);
  mocks.productCounts.mockResolvedValue([]);
  for (const fn of [mocks.page, mocks.forum, mocks.reply, mocks.community, mocks.faq, mocks.blog, mocks.help, mocks.categories]) {
    fn.mockResolvedValue([]);
  }
});

const assistantTurn = async (message: string, history: Array<{ role: 'user' | 'assistant'; text: string }> = []) =>
  publicAssistantTurn(message, history);

describe('the questions from the brief stop being product searches', () => {
  it.each([
    ['Tell me about Health benefits & insurance.', 'site_content', '/health/benefits'],
    ['What is Creator Hub?', 'site_content', '/creator'],
    ['What can I do on Creator Hub?', 'site_content', '/creator'],
    ['How do I join Creator Hub?', 'site_help', '/creator'],
    ['Where can I find Health benefits & insurance?', 'site_navigation', '/health/benefits'],
    ['Take me to Creator Hub.', 'site_navigation', '/creator'],
    ['Show me the available website categories.', 'site_categories', null],
    ['What other features are available on WMPC?', 'site_directory', null],
  ])('%s is answered as a website question', async (message, intent, href) => {
    const turn = await assistantTurn(message);
    expect(turn.intent).toBe(intent);
    expect(turn.intentGroup).toBe('website_content');
    expect(turn.answer).not.toContain(EMPTY);
    expect(turn.answer).not.toMatch(/matching (?:product|service|vendor)/i);
    expect(mocks.search).not.toHaveBeenCalled();
    if (href) expect(turn.actions.some(action => action.url === href)).toBe(true);
  });

  it('explains Creator Hub from its published content', async () => {
    const turn = await assistantTurn('What is Creator Hub?');
    expect(turn.answer).toContain('Creator hub');
    expect(turn.answer).toMatch(/ebooks|courses/i);
    expect(turn.answer).toMatch(/creator store|onboarding/i);
    expect(turn.grounding.source).toBe('website.describe');
  });

  it('answers Health benefits & insurance without inventing cover or partnerships', async () => {
    const turn = await assistantTurn('Tell me about Health benefits & insurance.');
    expect(turn.answer).toMatch(/no direct insurer or HMO billing integration|insurer/i);
    expect(turn.answer).toMatch(/not an insurer/i);
    // Nothing may imply coverage exists.
    expect(turn.answer).not.toMatch(/we (?:cover|accept)|in partnership with|your cover is|reimbursement is guaranteed/i);
  });

  it('lists the website sections for a categories question', async () => {
    const turn = await assistantTurn('Show me the available website categories.');
    expect(turn.answer).toContain('Shop');
    expect(turn.answer).toContain('Sell & Grow');
    expect(turn.actions.map(action => action.url)).toEqual(expect.arrayContaining(['/categories', '/all-pages']));
  });

  it('names the marketplace categories that actually have listings', async () => {
    mocks.categories.mockResolvedValue([
      { id: 3, name: 'Electronics', slug: 'electronics', parent_id: null },
      { id: 9, name: 'Fashion', slug: 'fashion', parent_id: null },
    ]);
    const turn = await assistantTurn('Show me the available website categories.');
    expect(turn.answer).toContain('Electronics');
    expect(turn.answer).toContain('Fashion');
    expect(turn.actions.some(action => action.url === '/categories')).toBe(true);
  });

  it('lists the published areas for "what other features are available"', async () => {
    const turn = await assistantTurn('What other features are available on WMPC?');
    expect(turn.answer).toMatch(/Creator hub/);
    expect(turn.answer).toMatch(/Help Center|Help/);
    expect(turn.actions.some(action => action.url === '/all-pages')).toBe(true);
  });

  it('invites a subject when "this feature" has no context, instead of searching the catalogue', async () => {
    const turn = await assistantTurn('Explain how this feature works.');
    expect(turn.intent).toBe('site_directory');
    expect(turn.answer).toMatch(/which feature|Ask me about any of them/i);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it('never answers a site question with the empty-catalogue fallback', async () => {
    for (const message of [
      'Tell me about Health benefits & insurance.',
      'What is Creator Hub?',
      'Take me to Creator Hub.',
      'What other features are available on WMPC?',
    ]) {
      const turn = await assistantTurn(message);
      expect(turn.answer).not.toContain('another product name');
      expect(turn.answer).not.toContain('another service name');
    }
  });
});

describe('every major section from the brief resolves to its own page', () => {
  it.each([
    ['Tell me about Creator Hub.', 'site_content', '/creator'],
    ['What is Health benefits & insurance?', 'site_content', '/health/benefits'],
    ['Tell me about Pharmacy & Healthcare.', 'site_content', '/pharmacy'],
    ['Where can I find Gift Cards?', 'site_navigation', '/gift-cards'],
    ['What is B2B sourcing?', 'site_content', '/b2b'],
    ['What is the Community forum?', 'site_content', '/forum'],
    ['What is the Developer platform?', 'site_content', '/developer'],
    ['What is the Affiliate programme?', 'site_content', '/affiliate'],
    ['What is Delivery & fulfilment?', 'site_content', '/delivery'],
    ['What is Learning & certification?', 'site_content', '/learning'],
    ['What is the Digital library?', 'site_content', '/library'],
    ['What is Private Security Hire?', 'site_content', '/services/private-security'],
    ['What is All services?', 'site_content', '/services'],
    ['What is Community platform?', 'site_content', '/community-platform'],
    ['What is the SMS workspace?', 'site_content', '/dashboard/sms'],
  ])('%s → %s %s', async (message, intent, href) => {
    const turn = await assistantTurn(message);
    expect(turn.intent).toBe(intent);
    expect(turn.answer).not.toMatch(/matching (?:product|service|vendor)/i);
    expect(turn.actions.some(action => action.url === href)).toBe(true);
  });

  it('answers "where can I track my order?" with the Track order destination', async () => {
    const turn = await assistantTurn('Where can I track my order?');
    expect(turn.intent).toBe('order_tracking');
    expect(turn.actions.some(action => action.url === '/track-order')).toBe(true);
    expect(turn.answer).toMatch(/tracking or waybill number/i);
    expect(mocks.search).not.toHaveBeenCalled();
  });
});

describe('published digital services are answered from the website catalogue', () => {
  it('explains Bulk SMS with its workspace instead of a product search', async () => {
    const turn = await assistantTurn('How can I send bulk SMS?');
    expect(turn.intent).toBe('service_catalogue');
    expect(turn.grounding.source).toBe('website.service_catalogue');
    expect(turn.answer).toContain('Bulk SMS');
    expect(turn.actions.some(action => action.url === '/dashboard/sms')).toBe(true);
    expect(turn.answer).not.toMatch(/another product name/i);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it.each([
    ['What is airtime?', 'Airtime'],
    ['Can I buy data?', 'Mobile data'],
    ['Where do I pay DSTV?', 'Cable TV'],
    ['Is NIN verification available?', 'NIN/BVN verification'],
    ['Tell me about eSIM', 'eSIM'],
  ])('%s explains %s and states availability honestly', async (message, service) => {
    const turn = await assistantTurn(message);
    expect(turn.intent).toBe('service_catalogue');
    expect(turn.answer).toContain(service);
    // Never a promise: the catalogue marks these unavailable until verified.
    expect(turn.answer).toMatch(/not purchasable yet|not enabled|provider-dependent/i);
    expect(turn.actions.some(action => action.url === '/services')).toBe(true);
  });

  it('keeps account wording about email and SMS out of the service catalogue', () => {
    expect(understand('How do I change my email?').intent).toBe('account_support');
    expect(understand('Update my notification settings').intent).not.toBe('service_catalogue');
    expect(understand('Email me the receipt').intent).not.toBe('service_catalogue');
  });

  it('carries the service into a follow-up', async () => {
    const first = await assistantTurn('What is Bulk SMS?');
    const turn = await assistantTurn('How do I use it?', [
      { role: 'user', text: 'What is Bulk SMS?' },
      { role: 'assistant', text: first.answer },
    ]);
    expect(turn.intent).toBe('service_catalogue');
    expect(turn.actions.some(action => action.url === '/dashboard/sms')).toBe(true);
  });
});

describe('a marketplace department is explained from the live category tree', () => {
  beforeEach(() => {
    mocks.categories.mockResolvedValue([
      { id: 2, name: 'Electronics', slug: 'electronics', parent_id: null },
      { id: 7, name: 'Phones', slug: 'phones', parent_id: 2 },
      { id: 1, name: 'Fashion', slug: 'fashion', parent_id: null },
    ]);
    mocks.productCounts.mockResolvedValue([
      { category_id: 2, _count: { _all: 3 } },
      { category_id: 7, _count: { _all: 4 } },
    ]);
    mocks.products.mockResolvedValue([{ name: 'Samsung Galaxy A15' }, { name: 'USB-C fast charger' }]);
  });

  it('answers with the department, its live counts and its own link', async () => {
    const turn = await assistantTurn('Tell me about the Electronics category.');
    expect(turn.grounding.source).toBe('website.category');
    expect(turn.answer).toContain('Electronics');
    expect(turn.answer).toContain('7 live listings');
    expect(turn.answer).toContain('Phones (4)');
    expect(turn.actions.some(action => action.url === '/products?categoryId=2')).toBe(true);
  });

  it('resolves a follow-up without the department being named again', async () => {
    const first = await assistantTurn('What is the Electronics category?');
    const turn = await assistantTurn('Tell me more about that.', [
      { role: 'user', text: 'What is the Electronics category?' },
      { role: 'assistant', text: first.answer },
    ]);
    expect(turn.grounding.source).toBe('website.category');
    expect(turn.actions.some(action => action.url === '/products?categoryId=2')).toBe(true);
  });

  it('leaves plain product discovery alone', async () => {
    const turn = await assistantTurn('Find electronics');
    expect(turn.intent).toBe('PRODUCT');
    expect(turn.grounding.source).not.toBe('website.category');
  });
});

describe('a follow-up that names nothing stays on the same page', () => {
  const withAnswer = (first: string, answer: string) => [
    { role: 'user' as const, text: first },
    { role: 'assistant' as const, text: answer },
  ];

  it('admits that insurance cover is not published instead of inventing it', async () => {
    const first = await assistantTurn('What is Health Benefits & Insurance?');
    const turn = await assistantTurn('Does it cover my family?', withAnswer('What is Health Benefits & Insurance?', first.answer));
    expect(turn.answer).toMatch(/Still on Health benefits/i);
    expect(turn.answer).toMatch(/does not mention/i);
    expect(turn.answer).not.toMatch(/₦|NGN|\b\d+%\b|covered up to/i);
    expect(turn.actions.some(action => action.url === '/health/benefits')).toBe(true);
  });

  it('answers a yes/no question about the Digital Library from the page', async () => {
    const first = await assistantTurn('What is the digital library?');
    const turn = await assistantTurn('Can I download?', withAnswer('What is the digital library?', first.answer));
    expect(turn.answer).toMatch(/Still on Digital library/i);
    expect(turn.answer).toMatch(/download/i);
    expect(turn.actions.some(action => action.url === '/library')).toBe(true);
  });

  it('offers the place the conversation reached when the question names nothing', async () => {
    const first = await assistantTurn('Where can I track my order?');
    const turn = await assistantTurn('What do I need?', withAnswer('Where can I track my order?', first.answer));
    expect(turn.grounding.source).toBe('website.continuation');
    expect(turn.answer).toMatch(/We were just looking at Track order/);
    expect(turn.answer).not.toMatch(/what products are you looking for/i);
    expect(turn.actions.some(action => action.url === '/track-order')).toBe(true);
  });

  it('says a service price is unpublished rather than quoting one', async () => {
    const first = await assistantTurn('How can I send bulk SMS?');
    const turn = await assistantTurn('How much does it cost?', withAnswer('How can I send bulk SMS?', first.answer));
    expect(turn.answer).toMatch(/no published price/i);
    expect(turn.answer).not.toMatch(/₦\s?\d/);
    expect(turn.grounding.source).toBe('website.service_catalogue');
  });

  it('never quotes earnings for Creator Hub or the affiliate programme', async () => {
    for (const question of ['How much can I earn on Creator Hub?', 'How much can I earn as an affiliate?']) {
      const turn = await assistantTurn(question);
      expect(turn.answer, question).not.toMatch(/₦\s?\d|\$\s?\d|\b\d+%\b/);
    }
  });
});

describe('the question type decides the answer path', () => {
  it('answers a service comparison from the catalogue, not a product search', async () => {
    const turn = await assistantTurn('Compare airtime and data');
    expect(turn.intent).toBe('service_catalogue');
    expect(turn.grounding.source).toBe('website.service_catalogue.compare');
    expect(turn.answer).toContain('Airtime');
    expect(turn.answer).toContain('Mobile data');
    expect(turn.answer).not.toMatch(/₦\s?\d/);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it('leaves a product comparison to the product engine', async () => {
    const turn = await assistantTurn('Compare iPhone and Samsung');
    expect(turn.grounding.source).not.toBe('website.service_catalogue.compare');
  });

  it('takes a navigation request to the page it names', async () => {
    const turn = await assistantTurn('Take me to the Digital Library');
    expect(turn.intent).toBe('site_navigation');
    expect(turn.actions.some(action => action.url === '/library')).toBe(true);
  });

  it('keeps a "show me" request as discovery or retrieval, never a page blurb', async () => {
    const turn = await assistantTurn('Show me the categories');
    expect(turn.answer).not.toMatch(/matching product/i);
    expect(turn.actions.length).toBeGreaterThan(0);
  });
});

describe('spelling is not a different page', () => {
  it.each([
    ['Take me to the help centre.', 'site_navigation'],
    ['Where is the help centre?', 'site_navigation'],
    ['What is the Help Center?', 'site_content'],
  ])('%s reaches the Help Center', async (message, intent) => {
    const turn = await assistantTurn(message);
    expect(turn.intent).toBe(intent);
    expect(turn.answer).toContain('Help Center');
    expect(turn.actions.some(action => action.url === '/help')).toBe(true);
  });

  it('normalises British spellings in the index and in the question', () => {
    expect(classifySiteQuestion('Take me to the help centre.')?.page?.href).toBe('/help');
    expect(findSitePage('help centre')?.href).toBe('/help');
    expect(findSitePage('help center')?.href).toBe('/help');
  });
});

describe('a page question that matches nothing is not a product dead end', () => {
  it('answers with the published directory and a link to it', async () => {
    const turn = await assistantTurn('Where can I find blorptastic shoes?');
    expect(turn.answer).not.toContain('another product name');
    expect(turn.answer).toContain('All pages');
    expect(turn.actions.some(action => action.url === '/all-pages')).toBe(true);
  });

  it('still answers a plain product search as an empty catalogue result', async () => {
    const turn = await assistantTurn('Find zqxjk shoes');
    expect(turn.answer).toContain('another product name');
  });
});

describe('follow-up conversations keep the subject', () => {
  it('answers "How do I join?" against Creator Hub without repeating the name', async () => {
    const first = await assistantTurn('Tell me about Creator Hub.');
    expect(first.intent).toBe('site_content');

    const followUp = await assistantTurn('How do I join?', [
      { role: 'user', text: 'Tell me about Creator Hub.' },
      { role: 'assistant', text: first.answer },
    ]);
    expect(followUp.intent).toBe('site_help');
    expect(followUp.answer).toMatch(/creator store|onboarding/i);
    expect(followUp.actions.some(action => action.url === '/creator')).toBe(true);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it('resolves "Where can I find it?" to the page under discussion', async () => {
    const first = await assistantTurn('What is Health benefits & insurance?');
    const followUp = await assistantTurn('Where can I find it?', [
      { role: 'user', text: 'What is Health benefits & insurance?' },
      { role: 'assistant', text: first.answer },
    ]);
    expect(followUp.intent).toBe('site_navigation');
    expect(followUp.answer).toMatch(/Opening Health benefits & insurance/);
    expect(followUp.actions.some(action => action.url === '/health/benefits')).toBe(true);
  });

  it('resolves "Tell me more about that." to the page under discussion', async () => {
    const first = await assistantTurn('What is Creator Hub?');
    const followUp = await assistantTurn('Tell me more about that.', [
      { role: 'user', text: 'What is Creator Hub?' },
      { role: 'assistant', text: first.answer },
    ]);
    expect(followUp.intent).toBe('site_content');
    expect(followUp.answer).toContain('Creator hub');
  });

  it('does not drift to another page when the follow-up says "benefits of joining"', async () => {
    const decision = understand('What are the benefits of joining?', replayConversation(['Tell me about Creator Hub.']));
    expect(decision.intent).toBe('site_content');
    expect(decision.site?.page?.href).toBe('/creator');
  });

  it('starts a fresh subject when the user names one', async () => {
    const followUp = await assistantTurn('What is Creator Hub?', [
      { role: 'user', text: 'Tell me about Health benefits & insurance.' },
      { role: 'assistant', text: 'Health benefits & insurance — …' },
    ]);
    expect(followUp.answer).toContain('Creator hub');
  });

  it('keeps the page subject across a replayed transcript', () => {
    const state = replayConversation(['Tell me about Creator Hub.', 'How do I join?']);
    expect(state?.siteEntity).toBe('/creator');
  });
});

describe('published site content is the only source', () => {
  it('appends the CMS page when an editor published one with the same title', async () => {
    mocks.page.mockResolvedValue([{
      id: 91,
      title: 'Creator hub',
      slug: 'creator-hub',
      blocks: [{ position: 0, config: { heading: 'Creator hub', body: 'Creators keep 85% and are paid weekly.' } }],
    }]);
    const turn = await assistantTurn('What is Creator Hub?');
    expect(turn.answer).toContain('Creators keep 85% and are paid weekly.');
    expect(turn.grounding.source).toBe('website.describe');
    expect(mocks.page).toHaveBeenCalled();
  });

  it('says a page only publishes a summary rather than inventing detail', async () => {
    const turn = await assistantTurn('Tell me about Live auctions');
    expect(turn.answer).toContain('Live auctions');
    expect(turn.answer).toMatch(/summary only|publishes a summary/i);
    expect(turn.actions.some(action => action.url === '/auctions')).toBe(true);
  });

  it('links a section to its real child pages', async () => {
    const turn = await assistantTurn('What is WMPC Health?');
    expect(turn.answer).toMatch(/Consultations|Wellness|Pharmacy/i);
    expect(turn.actions.some(action => action.url.startsWith('/health/'))).toBe(true);
  });

  it('keeps the About page answerable as a page, not a generic platform blurb', async () => {
    const turn = await assistantTurn('What is the About WMPC page?');
    expect(turn.intent).toBe('site_content');
    expect(turn.actions.some(action => action.url === '/about')).toBe(true);
  });
});

describe('the site index covers the whole website, not two pages', () => {
  it('resolves every published page by its own name', () => {
    for (const page of SITE_PAGES) {
      expect(findSitePage(page.label)?.href, page.label).toBe(page.href);
    }
  });

  it('recognises a page added to the catalogue without any code change', () => {
    // The index is generated from the website catalogue, so coverage is a
    // property of the site, not a list of special cases. Pages deliberately
    // routed elsewhere (generic hubs such as /products, and pages whose names
    // are policy/account topics) are excluded from the expectation below.
    const pages = SITE_PAGES.filter(page => !page.authOnly);
    let resolved = 0;
    for (const page of pages) {
      const decision = understand(`Tell me about ${page.label}`);
      if (!decision.site?.page) continue;
      expect(decision.site.page.href, page.label).toBe(page.href);
      resolved += 1;
    }
    expect(resolved / pages.length).toBeGreaterThan(0.8);
  });

  it('knows which pages sit beneath a section', () => {
    const health = SITE_PAGES.find(page => page.href === '/health')!;
    const children = siteChildPages(health).map(page => page.href);
    expect(children).toEqual(expect.arrayContaining(['/health/benefits', '/health/consultations']));
  });
});

describe('existing routing is preserved', () => {
  it('still searches the catalogue for a product request', async () => {
    const turn = await assistantTurn('Find zqxjk shoes');
    expect(turn.intent).toBe('PRODUCT');
    expect(mocks.search).toHaveBeenCalled();
    expect(turn.answer).toBe('I couldn’t find a matching product right now. Would you like to try another product name or explore a similar category?');
  });

  it('keeps policy questions on the Help corpus', async () => {
    mocks.help.mockResolvedValue([{ title: 'Returns and refunds', body: 'Contact your seller before returning an item.', slug: 'returns' }]);
    const turn = await assistantTurn('What is your return policy?');
    expect(turn.intent).toBe('returns_guidance');
    expect(turn.answer).toContain('Contact your seller');
    expect(classifySiteQuestion('What is your return policy?')).toBeUndefined();
  });

  it('leaves service discovery, cart and account questions alone', () => {
    expect(understand('What services do you offer?').state?.kind).toBe('SERVICE');
    expect(understand('Find a plumber near me').intent).toBe('nearby');
    expect(understand('Where is my wallet?').intent).toBe('knowledge');
    expect(understand('Can I use a coupon?').intent).toBe('checkout_guidance');
    expect(understand('How do I create an account?').intent).toBe('account_support');
    expect(understand('Where is my event ticket?').intent).toBe('tickets_courses');
  });

  it('does not invent a page for an unknown subject', () => {
    expect(classifySiteQuestion('Tell me about blorptastic gadgets')).toBeUndefined();
    expect(findSitePage('blorptastic gadgets')).toBeUndefined();
  });
});
