import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  boundedEditDistance,
  canCallerAccess,
  discoverWebsiteContent,
  explainWebsiteNavigation,
  normalizeCallerRole,
  scoreCandidateAgainstQuery,
  stemToken,
  summarizeDiscoveredItem,
} from '../src/services/websiteContentDiscovery.service.js';
import {
  extractWebsiteConversationMemory,
  normalizeWebsiteQueryTypos,
  routeWebsiteSearch,
  type WebsiteSearchIntent,
} from '../src/services/websiteSearchRouter.js';
import {
  isValidCanonicalWebsiteUrl,
  setLiveFrontendRootForTest,
} from '../src/services/websiteContentIndex.service.js';

describe('Website Search Router — all 13 canonical intents & multi-part routing', () => {
  it('distinguishes all 13 required intents cleanly', () => {
    const cases: Array<{ query: string; expected: WebsiteSearchIntent }> = [
      { query: 'Where is the About Us page?', expected: 'find_page' },
      { query: 'Show me the latest blog posts', expected: 'find_post' },
      { query: 'Find articles about seller verification', expected: 'find_article' },
      { query: 'What categories are available on WMPC?', expected: 'find_category' },
      { query: 'Find the subcategories under fashion', expected: 'find_subcategory' },
      { query: 'Give me the link to vendor registration', expected: 'find_link' },
      { query: 'Find laptops under ₦500,000', expected: 'search_product' },
      { query: 'Hire a website developer in Lagos', expected: 'search_service' },
      { query: 'Find verified electronics vendors', expected: 'find_vendor' },
      { query: 'Search community forum discussions on delivery tips', expected: 'find_forum_discussion' },
      { query: 'Summarize this post /blog/how-to-verify-vendors', expected: 'summarize_content' },
      { query: 'Where are categories located in the main menu?', expected: 'navigate_section' },
      { query: 'Hello!', expected: 'general_conversation' },
    ];

    for (const c of cases) {
      const plan = routeWebsiteSearch(c.query);
      expect(plan.primaryIntent, `Failed for query: "${c.query}"`).toBe(c.expected);
    }
  });

  it('parses combined multi-part requests (category-filtered posts, page + explain, product + articles)', () => {
    const postInCat = routeWebsiteSearch('Find posts about business opportunities in the Vendor Guides category');
    expect(postInCat.primaryIntent).toBe('find_post');
    expect(postInCat.combinedIntents).toContain('find_category');
    expect(postInCat.categoryFilter?.toLowerCase()).toBe('vendor guides');
    expect(postInCat.query.toLowerCase()).toContain('business opportunities');

    const pageExplain = routeWebsiteSearch('Find the vendor registration page and explain how it works');
    expect(pageExplain.primaryIntent).toBe('find_page');
    expect(pageExplain.combinedIntents).toContain('summarize_content');
    expect(pageExplain.explainOrSummarize).toBe(true);

    const productAndArticles = routeWebsiteSearch('Show me laptops and articles about buying laptops');
    expect(productAndArticles.primaryIntent).toBe('search_product');
    expect(productAndArticles.combinedIntents).toEqual(['search_product', 'find_article']);
    expect(productAndArticles.augmentsCatalogueTurn).toBe(true);
  });

  it('normalizes natural-language typos and morphological stems accurately', () => {
    expect(normalizeWebsiteQueryTypos('artikles about teknology')).toBe('articles about technology');
    expect(normalizeWebsiteQueryTypos('subcatgories under fashon')).toBe('subcategories under fashion');
    expect(normalizeWebsiteQueryTypos('privasy polisy')).toBe('privacy policy');
    expect(normalizeWebsiteQueryTypos('vendr regstration')).toBe('vendor registration');

    expect(stemToken('categories')).toBe('category');
    expect(stemToken('category')).toBe('category');
    expect(stemToken('opportunities')).toBe('opportunity');
    expect(stemToken('subcategories')).toBe('subcategory');
    expect(boundedEditDistance('elektronics', 'electronics')).toBe(1);

    const typoPlan = routeWebsiteSearch('Show me artikles about teknology');
    expect(typoPlan.primaryIntent).toBe('find_article');
    expect(typoPlan.handlesTurn).toBe(true);
  });

  it('resolves multi-turn follow-up context for categories, ordinals, and navigation', () => {
    const historyTurns = [
      { role: 'user' as const, text: 'Show me all electronics categories' },
      {
        role: 'assistant' as const,
        text: 'Active WMPC categories matching "electronics":\n• Electronics [category] — Smartphones, laptops and audio — /products?categoryId=10',
      },
    ];
    const memory = extractWebsiteConversationMemory(historyTurns);
    expect(memory.lastCategory?.toLowerCase()).toContain('electronics');
    expect(memory.lastItems[0]?.url).toBe('/products?categoryId=10');

    const followUpPosts = routeWebsiteSearch('Show me the most recent posts in this category', historyTurns);
    expect(followUpPosts.primaryIntent).toBe('find_post');
    expect(followUpPosts.categoryFilter?.toLowerCase()).toContain('electronics');
    expect(followUpPosts.sortBy).toBe('latest');

    const postTurns = [
      ...historyTurns,
      { role: 'user' as const, text: 'Show me the most recent posts in this category' },
      {
        role: 'assistant' as const,
        text: [
          'Found 2 latest published WMPC posts in "electronics":',
          '• Buying Refurbished Laptops Safely [post] (Electronics · 2026-10-20) — Check seller badges — /blog/buying-laptops-safely',
          '• Choosing Surge Protectors [post] (Electronics · 2026-10-15) — Protect home appliances — /blog/surge-protectors',
        ].join('\n'),
      },
    ];

    const firstPostSummary = routeWebsiteSearch('Summarize the first post', postTurns);
    expect(firstPostSummary.primaryIntent).toBe('summarize_content');
    expect(firstPostSummary.referencedUrl).toBe('/blog/buying-laptops-safely');

    const secondPostSummary = routeWebsiteSearch('Summarize the second post', postTurns);
    expect(secondPostSummary.primaryIntent).toBe('summarize_content');
    expect(secondPostSummary.referencedUrl).toBe('/blog/surge-protectors');
  });
});

describe('Website RBAC, Canonical URL Validation & Navigation Hierarchy', () => {
  it('enforces strict role boundaries across PUBLIC, CUSTOMER, VENDOR, ADMIN, and SUPER_ADMIN', () => {
    expect(normalizeCallerRole(null, false)).toBe('PUBLIC');
    expect(normalizeCallerRole('CUSTOMER', true)).toBe('CUSTOMER');
    expect(normalizeCallerRole('SELLER', true)).toBe('VENDOR');
    expect(normalizeCallerRole('MODERATOR', true)).toBe('ADMIN');
    expect(normalizeCallerRole('SUPER_ADMIN', true)).toBe('SUPER_ADMIN');

    // Public visitor vs authenticated account page vs role-restricted admin/vendor pages
    expect(canCallerAccess('PUBLIC', ['PUBLIC'], 'PUBLIC')).toEqual({ allowed: true, requiresAuth: false });
    expect(canCallerAccess('AUTHENTICATED', ['CUSTOMER'], 'PUBLIC', true)).toEqual({ allowed: true, requiresAuth: true });
    expect(canCallerAccess('AUTHENTICATED', ['CUSTOMER'], 'CUSTOMER', true)).toEqual({ allowed: true, requiresAuth: false });

    // Customer CANNOT access Vendor, Admin, or Super Admin restricted pages
    expect(canCallerAccess('ROLE_RESTRICTED', ['VENDOR', 'ADMIN', 'SUPER_ADMIN'], 'CUSTOMER').allowed).toBe(false);
    expect(canCallerAccess('ROLE_RESTRICTED', ['ADMIN', 'SUPER_ADMIN'], 'VENDOR').allowed).toBe(false);
    expect(canCallerAccess('ROLE_RESTRICTED', ['SUPER_ADMIN'], 'ADMIN').allowed).toBe(false);

    // Authorized roles CAN access their permitted scope
    expect(canCallerAccess('ROLE_RESTRICTED', ['VENDOR', 'ADMIN', 'SUPER_ADMIN'], 'VENDOR').allowed).toBe(true);
    expect(canCallerAccess('ROLE_RESTRICTED', ['ADMIN', 'SUPER_ADMIN'], 'ADMIN').allowed).toBe(true);
    expect(canCallerAccess('ROLE_RESTRICTED', ['SUPER_ADMIN'], 'SUPER_ADMIN').allowed).toBe(true);
  });

  it('validates canonical website routes and rejects internal APIs, guessed routes, and broken slugs', () => {
    expect(isValidCanonicalWebsiteUrl('/about')).toBe(true);
    expect(isValidCanonicalWebsiteUrl('/gift-cards')).toBe(true);
    expect(isValidCanonicalWebsiteUrl('/blog/how-to-verify-vendors')).toBe(true);
    expect(isValidCanonicalWebsiteUrl('/pages/community-charter')).toBe(true);
    expect(isValidCanonicalWebsiteUrl('/products?categoryId=12')).toBe(true);
    expect(isValidCanonicalWebsiteUrl('/help/tracking-orders')).toBe(true);

    // Rejects unverified static help slugs (since /help/[slug] has dynamicParams = false!)
    expect(isValidCanonicalWebsiteUrl('/help/invented-unverified-help-slug')).toBe(false);
    // Rejects internal API paths, protocols, traversals, and non-existent top-level paths
    expect(isValidCanonicalWebsiteUrl('/api/v1/admin/users')).toBe(false);
    expect(isValidCanonicalWebsiteUrl('https://evil.example.com/phish')).toBe(false);
    expect(isValidCanonicalWebsiteUrl('/totally-fabricated-page-route')).toBe(false);
    expect(isValidCanonicalWebsiteUrl('/pages/../../etc/passwd')).toBe(false);
  });

  it('explains real WMPC navigation paths dynamically and blocks restricted admin destinations for customers', () => {
    const categoriesNav = explainWebsiteNavigation('Where are categories located in the main menu?');
    expect(categoriesNav.destination?.url).toBe('/categories');
    expect(categoriesNav.explanation).toContain('/categories');
    expect(categoriesNav.explanation).toMatch(/Footer|Directory|Menu|Navigation/i);

    const helpNav = explainWebsiteNavigation('How do I navigate to the Help Center?');
    expect(helpNav.destination?.url).toBe('/help');
    expect(helpNav.explanation).toContain('/help');

    // Customer asking to navigate to Admin Moderation Queue is denied on backend
    const deniedForCustomer = explainWebsiteNavigation('Navigate to the admin moderation page', {
      callerRole: 'CUSTOMER',
      authenticated: true,
    });
    expect(deniedForCustomer.destination).toBeNull();
    expect(deniedForCustomer.restrictedDenial).toBeDefined();

    // Admin asking for the same Admin Moderation page is allowed
    const allowedForAdmin = explainWebsiteNavigation('Navigate to the admin moderation page', {
      callerRole: 'ADMIN',
      authenticated: true,
    });
    expect(allowedForAdmin.restrictedDenial).toBeUndefined();
    expect(allowedForAdmin.destination?.url).toContain('/dashboard/admin');
  });

  it('scores body-only words and produces clean extractive summaries without markdown or raw IDs', () => {
    const scored = scoreCandidateAgainstQuery(
      {
        title: 'WMPC Merchant Settlement Handbook',
        description: 'Overview for sellers',
        body: 'Escrow disbursements reconcile automatically after waybill countersignature verification.',
        url: '/blog/merchant-settlement-handbook',
      },
      'waybill countersignature',
      ['waybill', 'countersignatur'],
    );
    expect(scored.score).toBeGreaterThan(10);
    expect(scored.matchedTokens).toBeGreaterThanOrEqual(1);

    const summary = summarizeDiscoveredItem(
      {
        title: 'How to Verify Vendors',
        contentType: 'post',
        description: 'Guide for safe shopping.',
        url: '/blog/how-to-verify-vendors',
        category: 'Buyer Safety',
        author: 'Windels Editorial',
        publishedAt: '2026-10-15T10:00:00.000Z',
        sourceKind: 'blog_post',
        fullText:
          '# Buyer Checklist\n\n**Always inspect** the green Verified Vendor badge before checkout. Compare recent ratings and confirmed delivery reviews. Never send off-platform bank transfers to unverified accounts.',
        relevanceScore: 42,
      },
      'verified badge',
    );
    expect(summary).toContain('How to Verify Vendors');
    expect(summary).toContain('Verified Vendor badge');
    expect(summary).toContain('/blog/how-to-verify-vendors');
    expect(summary).not.toContain('#');
    expect(summary).not.toContain('**');
  });

  it('auto-discovers newly created static Next.js routes and Help Center articles at runtime with full RBAC enforcement', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wmpc-live-routes-'));
    try {
      const publicPageDir = path.join(tmpRoot, 'src', 'app', 'sustainability-pledge');
      const adminPageDir = path.join(tmpRoot, 'src', 'app', 'admin', 'risk-radar');
      const libDir = path.join(tmpRoot, 'src', 'lib');
      fs.mkdirSync(publicPageDir, { recursive: true });
      fs.mkdirSync(adminPageDir, { recursive: true });
      fs.mkdirSync(libDir, { recursive: true });

      fs.writeFileSync(
        path.join(publicPageDir, 'page.tsx'),
        `export const metadata = { title: 'WMPC Sustainability Pledge', description: 'Zero-waste packaging and solar fulfillment standards.' };
         export default function Page() { return <main><h1>WMPC Sustainability Pledge</h1><p>Carbon-conscious courier lanes across Nigeria.</p></main>; }`,
        'utf8',
      );
      fs.writeFileSync(
        path.join(adminPageDir, 'page.tsx'),
        `export const metadata = { title: 'Admin Risk Radar Console', description: 'Internal fraud & anomaly triage console.' };
         export default function AdminRiskPage() { return <main><h1>Admin Risk Radar Console</h1></main>; }`,
        'utf8',
      );
      fs.writeFileSync(
        path.join(libDir, 'helpCenter.ts'),
        `export const HELP_ARTICLES = [{ slug: 'eco-packaging-standards', title: 'Eco Packaging Standards', summary: 'How verified sellers pack fragile orders sustainably.', categoryTitle: 'Shipping & Delivery' }];`,
        'utf8',
      );

      setLiveFrontendRootForTest(tmpRoot);

      expect(isValidCanonicalWebsiteUrl('/sustainability-pledge')).toBe(true);
      expect(isValidCanonicalWebsiteUrl('/admin/risk-radar')).toBe(true);
      expect(isValidCanonicalWebsiteUrl('/help/eco-packaging-standards')).toBe(true);

      const pubRes = await discoverWebsiteContent({
        query: 'sustainability pledge solar fulfillment',
        types: ['page'],
        authenticated: false,
      });
      expect(pubRes.items.some((i) => i.url === '/sustainability-pledge' && i.title === 'WMPC Sustainability Pledge')).toBe(true);

      const helpRes = await discoverWebsiteContent({
        query: 'eco packaging standards',
        types: ['article'],
        authenticated: false,
      });
      expect(helpRes.items.some((i) => i.url === '/help/eco-packaging-standards')).toBe(true);

      // Customer asking for the newly added `/admin/risk-radar` route is denied by RBAC
      const deniedCustomer = await discoverWebsiteContent({
        query: 'open /admin/risk-radar admin risk radar console',
        types: ['page'],
        callerRole: 'CUSTOMER',
        authenticated: true,
      });
      expect(deniedCustomer.items.some((i) => i.url === '/admin/risk-radar')).toBe(false);
      expect(deniedCustomer.restrictedDenial).toBeDefined();

      // Admin asking for the newly added `/admin/risk-radar` route is permitted
      const allowedAdmin = await discoverWebsiteContent({
        query: 'admin risk radar console',
        types: ['page'],
        callerRole: 'ADMIN',
        authenticated: true,
      });
      expect(allowedAdmin.items.some((i) => i.url === '/admin/risk-radar')).toBe(true);
    } finally {
      setLiveFrontendRootForTest(null);
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
