import { readPrismaSchema } from './helpers/prismaSchema.js';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve('..');
const read = (relative: string) => fs.readFileSync(path.join(root, relative), 'utf8');

describe('WMPC enterprise marketplace homepage variant (HOMEPAGE 2)', () => {
  it('registers ENTERPRISE as an admin-switchable template in the multi-homepage system', () => {
    const schema = readPrismaSchema();
    const migration = read('backend/prisma/migrations/20260812000000_enterprise_homepage_variant/migration.sql');
    const registration = read('backend/prisma/migrations/20260812000100_seed_enterprise_homepage_variant/migration.sql');
    const types = read('frontend/src/types/store.types.ts');
    const renderer = read('frontend/src/components/homepage-renderer/HomepageRenderer.tsx');
    expect(schema).toContain('ENTERPRISE // enterprise WMPC marketplace');
    expect(migration).toContain("ADD VALUE IF NOT EXISTS 'ENTERPRISE'");
    expect(registration).toContain("'WMPC Enterprise Marketplace'");
    expect(registration).toContain('ON CONFLICT ("name") DO NOTHING');
    expect(types).toContain("'ENTERPRISE'");
    expect(renderer).toContain("template === 'ENTERPRISE'");
    expect(renderer).toContain('EnterpriseHome');
  });

  it('is a real component homepage — never a screenshot background', () => {
    const home = read('frontend/src/components/enterprise-home/EnterpriseHome.tsx');
    expect(home).toContain('EnterpriseHeader');
    expect(home).toContain('EnterpriseHero');
    expect(home).toContain('LiveShopping');
    expect(read('frontend/src/app/Providers.tsx')).toContain('<SiteChrome>');
    const siteChrome = read('frontend/src/components/layout/SiteChrome.tsx');
    expect(siteChrome).toContain("import GlobalFooter from './GlobalFooter'");
    // The footer must be chosen by the template — MarketplaceFooter for an
    // active marketplace template, GlobalFooter otherwise. Asserted structurally
    // rather than as one frozen string: the chrome also forwards `shortLabels`,
    // and pinning the literal line made a cosmetic prop addition look like a
    // regression. What matters is the conditional and both branches.
    expect(siteChrome).toMatch(/active \? <MarketplaceFooter categories=\{categories\}[^>]*\/> : <GlobalFooter categories=\{categories\}[^>]*\/>/);
    expect(home).not.toMatch(/bestbuy\.com|screenshot|homepage-reference/i);
  });

  it('renders the full enterprise section hierarchy with admin-configurable order', () => {
    const home = read('frontend/src/components/enterprise-home/EnterpriseHome.tsx');
    for (const section of [
      'hero', 'quickCategories', 'flashSale', 'trending', 'popularCategories', 'recommended',
      'liveShopping', 'bestSellers', 'newArrivals', 'popularStores', 'nearby', 'services',
      'creators', 'videoShopping', 'digital', 'featuredVendors', 'giftCards', 'trust', 'reviews', 'discover',
    ]) expect(home).toContain(section);
    expect(home).toContain('style={{ order: order(');
    expect(home).toContain('AnnouncementBar');
    // The cart drawer is rendered once for every homepage shell by SiteChrome
    // (shared chrome refactor); homepages must not mount a second drawer.
    expect(read('frontend/src/components/layout/SiteChrome.tsx')).toContain('<CartDrawer />');
    expect(home).not.toContain('<CartDrawer');
    // The Agent is mounted once in root Providers, not duplicated per homepage.
  });

  it('wires the five flagship features to real WMPC services', () => {
    const header = read('frontend/src/components/enterprise-home/EnterpriseHeader.tsx');
    const hook = read('frontend/src/components/enterprise-home/useEnterpriseHome.ts');
    expect(hook).toContain('useWalletBalance()');
    expect(hook).not.toContain("api.get('/wallet'");
    // Announcement bar (existing system)
    expect(home_contract('EnterpriseHome.tsx')).toContain('AnnouncementBar');
    // Image search
    expect(header).toContain('/search/image');
    // Voice search
    // Voice search runs through the shared search-page flow since the PR #222
    // merge: the header captures the transcript with webkitSpeechRecognition
    // (asserted below) and navigates with params.set('mode', 'voice'); the
    // real WMPC service call (api.post('/search/voice')) lives in the shared
    // VoiceSearchMode component. Asserted across both files so the flagship
    // stays wired end to end.
    expect(header).toContain("params.set('mode', 'voice')");
    expect(read('frontend/src/components/search/modes/VoiceSearchMode.tsx')).toContain("api.post('/search/voice'");
    // Enterprise delegates transcription to the shared browser helper
    // (transcribeWithBrowser in lib/voiceSearch.ts), which wraps the Web
    // Speech API — pinned at the helper, where the API reference lives.
    expect(header).toContain('transcribeWithBrowser');
    expect(read('frontend/src/lib/voiceSearch.ts')).toContain('webkitSpeechRecognition');
    expect(header).toContain('parseNaturalLanguage');
    // Livestreams
    expect(hook).toContain('/livestreams');
    // Notifications + account/cart via existing surfaces
    expect(header).toContain('NotificationBell');
    expect(header).toContain('setCartOpen');
  });

  it('loads existing WMPC systems instead of a disconnected homepage API', () => {
    const hook = read('frontend/src/components/enterprise-home/useEnterpriseHome.ts');
    for (const endpoint of [
      '/storefront/feed', '/products/categories', '/livestreams', '/announcements',
      '/storefront/homepage', '/search/trending', '/blog/posts', '/monetization/banners',
      '/reviews/product/', '/creator/leaderboard',
    ]) expect(hook).toContain(endpoint);
  });

  it('includes search autocomplete, mega menus, deals, stores, services and creator sections', () => {
    const header = read('frontend/src/components/enterprise-home/EnterpriseHeader.tsx');
    const nav = read('frontend/src/components/enterprise-home/EnterpriseNavigation.tsx');
    const deals = read('frontend/src/components/enterprise-home/DealSections.tsx');
    const discovery = read('frontend/src/components/enterprise-home/DiscoverySections.tsx');
    const community = read('frontend/src/components/enterprise-home/CommunitySections.tsx');
    expect(header).toContain('/search/autocomplete');
    expect(header).toContain('Search products, services, stores, brands, vendors, creators');
    expect(nav).toContain('Shop');
    expect(nav).toContain('Sell on WMPC');
    expect(nav).toContain('MegaPanel');
    expect(nav).toContain('Agriculture');
    for (const section of ['FlashSale', 'TodaysDeals', 'TrendingNow', 'CountdownDigits']) expect(deals).toContain(section);
    for (const section of ['LiveShopping', 'PopularCategoryGrid', 'PopularStores', 'NearbyMarketplace', 'VideoShopping', 'Join Live']) expect(discovery).toContain(section);
    for (const section of ['ServicesSection', 'CreatorSection', 'DigitalMarketplace', 'FeaturedVendors', 'GiftCardSection', 'Give Something They']) expect(community).toContain(section);
  });

  it('mounts one website-wide AI chat connected only to the native WMPC Agent backend', () => {
    const providers = read('frontend/src/app/Providers.tsx');
    const assistant = read('frontend/src/components/aiAgent/GlobalAiAgentChat.tsx');
    expect(providers).toContain('GlobalAiAgentChat');
    // The website chat is served by the shared native platform assistant
    // (/ai/assistant/*), which is the single AI entry point for web and mobile:
    // guests get the read-only public turn, signed-in users the grounded turn,
    // and consequential actions still go through the governed approval endpoint.
    // The superseded /ai-agent/public/messages path no longer has a caller.
    expect(assistant).toContain("api.post('/ai/assistant/public/turn'");
    expect(assistant).toContain("api.post('/ai/assistant/turn'");
    expect(assistant).toContain('/messages/${approval.messageId}/approve');
    // Native only: the website chat must never call a third-party AI host.
    expect(assistant).not.toMatch(/api\.openai\.com|anthropic\.com|generativelanguage\.googleapis\.com/);
    expect(assistant).toContain('Private local intelligence · inside WMPC');
    expect(assistant).toContain('role="dialog"');
  });

  it('ships a dedicated mobile experience: search-first, sticky bottom nav, category sheet', () => {
    const mobile = read('frontend/src/components/enterprise-home/MobileEnterpriseNav.tsx');
    for (const label of ['Home', 'Categories', 'Live', 'Search', 'Cart']) expect(mobile).toContain(`'${label}'`);
    expect(mobile).toContain('safe-area-inset-bottom');
    expect(mobile).toContain('fixed inset-x-0 bottom-0');
    expect(mobile).toContain('role="dialog"');
    expect(mobile).toContain('CategoriesSheet');
    expect(mobile).toContain('MenuSheet');
  });

  it('keeps trust, safety, reviews, discover and enterprise footer sections', () => {
    const trust = read('frontend/src/components/enterprise-home/TrustSections.tsx');
    const footer = read('frontend/src/components/enterprise-home/EnterpriseFooter.tsx');
    for (const contract of ['Shop with Confidence', 'Shop Safely on WMPC', 'Pay your way', 'What Customers Are Saying', 'Verified purchase', 'Discover']) expect(trust).toContain(contract);
    for (const column of ['Shop', 'Sell', 'Creator', 'Support', 'Company', 'Legal']) expect(footer).toContain(column);
  });

  it('lets admins configure enterprise sections and hero campaigns', () => {
    const manager = read('frontend/src/components/storefront/HomepageManager.tsx');
    expect(manager).toContain('ENTERPRISE_SECTION_LABELS');
    expect(manager).toContain('flashSale: \'Flash sale\'');
    expect(manager).toContain('liveShopping');
    expect(manager).toContain('ctaSecondaryText');
    expect(manager).toContain('countdownTo');
  });

  it('includes the purpose-built enterprise hero artwork', () => {
    for (const image of ['enterprise-hero-tech.jpg', 'enterprise-hero-lifestyle.jpg', 'enterprise-hero-services.jpg']) {
      const file = path.join(root, 'frontend/public/images', image);
      expect(fs.existsSync(file)).toBe(true);
      expect(fs.statSync(file).size).toBeGreaterThan(10_000);
    }
  });
});

function home_contract(relative: string) {
  return read(`frontend/src/components/enterprise-home/${relative}`);
}
