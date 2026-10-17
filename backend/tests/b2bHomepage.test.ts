import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve('..');
const read = (relative: string) => fs.readFileSync(path.join(root, relative), 'utf8');

describe('WMPC B2B/B2C global marketplace homepage variant (HOMEPAGE 5)', () => {
  it('registers B2B as an admin-switchable template in the multi-homepage system', () => {
    const schema = read('backend/prisma/schema.prisma');
    const migration = read('backend/prisma/migrations/20260812040000_b2b_homepage_variant/migration.sql');
    const registration = read('backend/prisma/migrations/20260812040100_seed_b2b_homepage_variant/migration.sql');
    const types = read('frontend/src/types/store.types.ts');
    const renderer = read('frontend/src/components/homepage-renderer/HomepageRenderer.tsx');
    expect(schema).toContain('B2B      // Alibaba-inspired B2B/B2C global marketplace');
    expect(migration).toContain("ADD VALUE IF NOT EXISTS 'B2B'");
    expect(registration).toContain("'WMPC Global B2B Marketplace'");
    expect(registration).toContain('ON CONFLICT ("name") DO NOTHING');
    expect(types).toContain("'B2B'");
    expect(renderer).toContain("template === 'B2B'");
    expect(renderer).toContain('B2BHome');
  });

  it('is a real component homepage with original WMPC branding — no Alibaba assets', () => {
    const home = read('frontend/src/components/b2b-home/B2BHome.tsx');
    expect(home).toContain('B2BHeader');
    expect(home).toContain('B2BHero');
    expect(read('frontend/src/app/Providers.tsx')).toContain('<SiteChrome>');
    expect(read('frontend/src/components/layout/SiteChrome.tsx')).toContain('<GlobalFooter />');
    const all = ['B2BHome', 'B2BHeader', 'B2BHero', 'B2BSections', 'B2BNavigation'].map(f => read(`frontend/src/components/b2b-home/${f}.tsx`)).join('\n');
    expect(all).not.toMatch(/alibaba\.com|aliexpress|taobao|1688|screenshot/i);
    expect(all).toContain('WINDELS');
  });

  it('renders the full B2B section hierarchy with admin-configurable order', () => {
    const home = read('frontend/src/components/b2b-home/B2BHome.tsx');
    for (const section of [
      'hero', 'quickLinks', 'flashDeals', 'liveShopping', 'categoriesForYou', 'trending', 'topDeals',
      'newArrivals', 'verifiedVendors', 'manufacturers', 'wholesale', 'rfq', 'shopWithPhoto',
      'voiceShopping', 'shopNearYou', 'shopNigeria', 'bestSellers', 'inspiration', 'liveNow',
      'services', 'recommended', 'frequentlySearched', 'trust', 'appPromo',
    ]) expect(home).toContain(section);
    expect(home).toContain('style={{ order: order(');
    expect(home).toContain('AnnouncementBar');
    expect(home).toContain('CartDrawer');
    expect(home).not.toContain('AIShoppingAssistant');
    expect(read('frontend/src/app/Providers.tsx')).toContain('GlobalAiAgentChat');
  });

  it('builds the utility bar and multimodal search with tabs, image, voice and AI', () => {
    const header = read('frontend/src/components/b2b-home/B2BHeader.tsx');
    expect(header).toContain('UtilityBar');
    expect(header).toContain('Welcome to Windels Marketplace Community');
    expect(header).toContain('Become a Manufacturer');
    expect(header).toContain('Affiliate Program');
    expect(header).toContain('Track Order');
    expect(header).toContain('SEARCH_TABS');
    for (const tab of ['AI Search', 'Products', 'Vendors', 'Services', 'Livestreams']) expect(header).toContain(tab);
    expect(header).toContain('/search/image');
    expect(header).toContain('/search/voice');
    expect(header).toContain('webkitSpeechRecognition');
    expect(header).toContain('onPaste');
    expect(header).toContain('Image pasted');
    expect(header).toContain('Join Free');
  });

  it('includes flash deals, live shopping, categories, vendors, manufacturers and wholesale', () => {
    const home = read('frontend/src/components/b2b-home/B2BHome.tsx');
    const nav = read('frontend/src/components/b2b-home/B2BNavigation.tsx');
    expect(home).toContain('FlashDeals');
    expect(home).toContain('LiveTabsSection');
    expect(home).toContain('VerifiedSellers');
    expect(home).toContain('Manufacturers');
    expect(home).toContain('WholesaleDirect');
    expect(home).toContain('CategoriesForYou');
    expect(nav).toContain('All Categories');
    expect(nav).toContain('RFQ');
    expect(nav).toContain('Solar Products');
  });

  it('ships the RFQ sourcing form with a documented backend seam', () => {
    const sections = read('frontend/src/components/b2b-home/B2BSections.tsx');
    expect(sections).toContain('Need Something Custom?');
    expect(sections).toContain('Post Your Request');
    expect(sections).toContain('/marketplace/rfq');
    expect(sections).toContain('wmpc:rfq-drafts');
    expect(sections).toContain('Target price');
    expect(sections).toContain('Delivery location');
    expect(sections).toContain('Deadline');
  });

  it('includes shop-with-photo, voice shopping, inspiration, frequently searched and shop Nigeria', () => {
    const sections = read('frontend/src/components/b2b-home/B2BSections.tsx');
    for (const contract of [
      'Shop With a Photo', 'Try Image Search', 'Just Ask WMPC', 'Try Voice Search',
      'Explore Product Inspiration', 'Frequently Searched', 'Shop Nigeria', 'Made in Nigeria',
      'Take the Marketplace With You', 'Download for Android',
    ]) expect(sections).toContain(contract);
  });

  it('keeps trust, services, recommendations and mobile sections', () => {
    const home = read('frontend/src/components/b2b-home/B2BHome.tsx');
    expect(home).toContain('CommerceTrust');
    expect(home).toContain('ServicesSection');
    expect(home).toContain('RecommendedSection');
    expect(home).toContain('CreatorSection');
  });

  it('ships a dedicated mobile experience with central AI search button', () => {
    const mobile = read('frontend/src/components/b2b-home/MobileB2BNav.tsx');
    for (const label of ['Home', 'Categories', 'Live', 'AI Search', 'Cart', 'Account']) expect(mobile).toContain(`'${label}'`);
    expect(mobile).toContain('safe-area-inset-bottom');
    expect(mobile).toContain('role="dialog"');
    expect(mobile).toContain('grid-cols-6');
  });

  it('lets admins configure B2B sections through the homepage manager', () => {
    const manager = read('frontend/src/components/storefront/HomepageManager.tsx');
    expect(manager).toContain('B2B_SECTION_LABELS');
    expect(manager).toContain('rfq: \'Request for quotation\'');
    expect(manager).toContain('B2B: \'Alibaba-inspired B2B/B2C global marketplace');
    expect(manager).toContain("hp.template === 'B2B'");
    const seed = read('backend/prisma/seed.ts');
    expect(seed).toContain("template: 'B2B'");
  });

  it('includes the purpose-built B2B hero artwork', () => {
    for (const image of ['b2b-hero-deals.jpg', 'b2b-hero-live.jpg', 'b2b-hero-sourcing.jpg']) {
      const file = path.join(root, 'frontend/public/images', image);
      expect(fs.existsSync(file)).toBe(true);
      expect(fs.statSync(file).size).toBeGreaterThan(10_000);
    }
  });
});
