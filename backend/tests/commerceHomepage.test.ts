import { readPrismaSchema } from './helpers/prismaSchema.js';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve('..');
const read = (relative: string) => fs.readFileSync(path.join(root, relative), 'utf8');

describe('WMPC commerce marketplace homepage variant (HOMEPAGE 3)', () => {
  it('registers COMMERCE as an admin-switchable template in the multi-homepage system', () => {
    const schema = readPrismaSchema();
    const migration = read('backend/prisma/migrations/20260812020000_commerce_homepage_variant/migration.sql');
    const registration = read('backend/prisma/migrations/20260812020100_seed_commerce_homepage_variant/migration.sql');
    const types = read('frontend/src/types/store.types.ts');
    const renderer = read('frontend/src/components/homepage-renderer/HomepageRenderer.tsx');
    expect(schema).toContain('COMMERCE  // Amazon-inspired dense commerce homepage');
    expect(migration).toContain("ADD VALUE IF NOT EXISTS 'COMMERCE'");
    expect(registration).toContain("'WMPC Marketplace Commerce'");
    expect(registration).toContain('ON CONFLICT ("name") DO NOTHING');
    expect(types).toContain("'COMMERCE'");
    expect(renderer).toContain("template === 'COMMERCE'");
    expect(renderer).toContain('CommerceHome');
  });

  it('is a real component homepage with original WMPC branding — no Amazon assets', () => {
    const home = read('frontend/src/components/commerce-home/CommerceHome.tsx');
    expect(home).toContain('CommerceHeader');
    expect(home).toContain('CommerceHero');
    expect(read('frontend/src/app/Providers.tsx')).toContain('<SiteChrome>');
    const siteChrome = read('frontend/src/components/layout/SiteChrome.tsx');
    expect(siteChrome).toContain("import GlobalFooter from './GlobalFooter'");
    // The footer must be chosen by the template — MarketplaceFooter for an
    // active marketplace template, GlobalFooter otherwise. Asserted structurally
    // rather than as one frozen string: the chrome also forwards `shortLabels`,
    // and pinning the literal line made a cosmetic prop addition look like a
    // regression. What matters is the conditional and both branches.
    expect(siteChrome).toMatch(/active \? <MarketplaceFooter categories=\{categories\}[^>]*\/> : <GlobalFooter categories=\{categories\}[^>]*\/>/);
    const all = ['CommerceHome', 'CommerceHeader', 'CommerceNavigation', 'CommerceHero'].map(f => read(`frontend/src/components/commerce-home/${f}.tsx`)).join('\n');
    expect(all).not.toMatch(/amazon\.com|amazonaws|alexa|prime\s*logo|screenshot/i);
    expect(all).toContain('WINDELS');
  });

  it('renders the full commerce section hierarchy with admin-configurable order', () => {
    const home = read('frontend/src/components/commerce-home/CommerceHome.tsx');
    for (const section of [
      'hero', 'quickCards', 'liveNow', 'flashDeals', 'todaysDeals', 'shopByCategory', 'bestSellers',
      'trending', 'recommended', 'continueShopping', 'buyAgain', 'featuredVendors', 'shopLocal',
      'stories', 'creatorShopping', 'aiShopping', 'services', 'digital', 'food', 'agriculture',
      'giftCards', 'trust', 'delivery',
    ]) expect(home).toContain(section);
    expect(home).toContain('style={{ order: order(');
    expect(home).toContain('AnnouncementBar');
    // The cart drawer is rendered once for every homepage shell by SiteChrome
    // (shared chrome refactor); homepages must not mount a second drawer.
    expect(read('frontend/src/components/layout/SiteChrome.tsx')).toContain('<CartDrawer />');
    expect(home).not.toContain('<CartDrawer');
    expect(home).not.toContain('AIShoppingAssistant');
    expect(read('frontend/src/app/Providers.tsx')).toContain('GlobalAiAgentChat');
  });

  it('wires the required flagship features to real WMPC services', () => {
    const header = read('frontend/src/components/commerce-home/CommerceHeader.tsx');
    const hook = read('frontend/src/components/commerce-home/useCommerceHome.ts');
    expect(hook).toContain('useWalletBalance()');
    expect(hook).not.toContain("api.get('/wallet'");
    expect(header).toContain('/search/image');
    // Voice search runs through the shared search-page flow since the PR #222
    // merge: the header captures the transcript with webkitSpeechRecognition
    // (asserted below) and navigates with params.set('mode', 'voice'); the
    // real WMPC service call (api.post('/search/voice')) lives in the shared
    // VoiceSearchMode component. Asserted across both files so the flagship
    // stays wired end to end.
    expect(header).toContain("params.set('mode', 'voice')");
    expect(read('frontend/src/components/search/modes/VoiceSearchMode.tsx')).toContain("api.post('/search/voice'");
    expect(header).toContain('webkitSpeechRecognition');
    expect(header).toContain('NotificationBell');
    expect(header).toContain('setCartOpen');
    expect(header).toContain('MobileSearchOverlay');
    expect(hook).toContain('/livestreams');
    expect(hook).toContain('/storefront/recently-viewed');
    expect(hook).toContain('/orders');
    for (const endpoint of ['/storefront/feed', '/products/categories', '/announcements', '/storefront/homepage', '/search/trending', '/monetization/banners']) {
      expect(hook).toContain(endpoint);
    }
  });

  it('includes the mega menu, live tabs, vendor stories and story viewer', () => {
    const nav = read('frontend/src/components/commerce-home/CommerceNavigation.tsx');
    const live = read('frontend/src/components/commerce-home/LiveAndStories.tsx');
    expect(nav).toContain('All Categories');
    expect(nav).toContain("Today's Deals");
    expect(nav).toContain('Sell on WMPC');
    expect(nav).toContain('Become a Creator');
    expect(nav).toContain('Animals & Livestock');
    expect(nav).toContain('Local Marketplace');
    for (const tab of ['Live Now', 'Starting Soon', 'Popular', 'Following']) expect(live).toContain(tab);
    expect(live).toContain('StoryViewer');
    expect(live).toContain('Vendor Stories');
  });

  it('includes flash deals with countdown + progress, deals, AI shopping and product comparison', () => {
    const rails = read('frontend/src/components/commerce-home/CommerceRails.tsx');
    const ai = read('frontend/src/components/commerce-home/AIShoppingSection.tsx');
    expect(rails).toContain('Flash Sale');
    expect(rails).toContain('claimed');
    expect(rails).toContain('Buy Again');
    expect(rails).toContain('Continue Shopping');
    expect(rails).toContain('New Arrivals');
    expect(ai).toContain('Shop Smarter With Windels AI');
    expect(ai).toContain('Compare Products');
    expect(ai).toContain('COMPARE_ROWS');
    expect(ai).toContain('Find Best Deal');
    expect(ai).toContain('Find Nearby');
  });

  it('includes services, digital, food and agriculture marketplaces', () => {
    const sections = read('frontend/src/components/commerce-home/MarketplacesSections.tsx');
    for (const contract of ['Services You Can Book', 'Digital Products', 'Food Near You', 'Order Now', 'Agriculture &amp; Livestock', 'animal-livestock', 'moderation']) {
      expect(sections).toContain(contract);
    }
  });

  it('includes shop local, vendor spotlight, trust, delivery and payments sections', () => {
    const local = read('frontend/src/components/commerce-home/LocalAndVendors.tsx');
    const trust = read('frontend/src/components/commerce-home/CommerceTrust.tsx');
    expect(local).toContain('Shop Near You');
    expect(local).toContain('Open now');
    expect(local).toContain('Visit Store');
    expect(trust).toContain('Shop With Confidence on WMPC');
    expect(trust).toContain('Fast &amp; Reliable Delivery');
    expect(trust).toContain('Pay your way');
    expect(trust).toContain('Buyer Protection');
  });

  it('ships a dedicated mobile experience with six-item bottom navigation', () => {
    const mobile = read('frontend/src/components/commerce-home/MobileCommerceNav.tsx');
    for (const label of ['Home', 'Categories', 'Search', 'Live', 'Cart', 'Account']) expect(mobile).toContain(`'${label}'`);
    expect(mobile).toContain('safe-area-inset-bottom');
    expect(mobile).toContain('grid-cols-6');
    expect(mobile).toContain('role="dialog"');
    const header = read('frontend/src/components/commerce-home/CommerceHeader.tsx');
    expect(header).toContain('What are you looking for?');
    expect(header).toContain('Ask Windels AI');
  });

  it('lets admins configure commerce sections through the homepage manager', () => {
    const manager = read('frontend/src/components/storefront/HomepageManager.tsx');
    expect(manager).toContain('COMMERCE_SECTION_LABELS');
    expect(manager).toContain("Today's deals");
    expect(manager).toContain('agriculture: \'Agriculture & livestock\'');
    expect(manager).toContain('COMMERCE: \'Amazon-inspired commerce marketplace');
    const seed = read('backend/prisma/seed.ts');
    expect(seed).toContain("template: 'COMMERCE'");
  });

  it('includes the purpose-built commerce hero artwork', () => {
    for (const image of ['commerce-hero-deals.jpg', 'commerce-hero-fashion.jpg', 'commerce-hero-local.jpg']) {
      const file = path.join(root, 'frontend/public/images', image);
      expect(fs.existsSync(file)).toBe(true);
      expect(fs.statSync(file).size).toBeGreaterThan(10_000);
    }
  });
});
