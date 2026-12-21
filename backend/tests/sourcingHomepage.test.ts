import { readPrismaSchema } from './helpers/prismaSchema.js';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve('..');
const read = (relative: string) => fs.readFileSync(path.join(root, relative), 'utf8');

describe('WMPC sourcing marketplace homepage variant (HOMEPAGE 4)', () => {
  it('registers SOURCING as an admin-switchable template in the multi-homepage system', () => {
    const schema = readPrismaSchema();
    const migration = read('backend/prisma/migrations/20260812030000_sourcing_homepage_variant/migration.sql');
    const registration = read('backend/prisma/migrations/20260812030100_seed_sourcing_homepage_variant/migration.sql');
    const types = read('frontend/src/types/store.types.ts');
    const renderer = read('frontend/src/components/homepage-renderer/HomepageRenderer.tsx');
    expect(schema).toContain('SOURCING  // 1688-inspired wholesale/sourcing homepage');
    expect(migration).toContain("ADD VALUE IF NOT EXISTS 'SOURCING'");
    expect(registration).toContain("'WMPC Sourcing Marketplace'");
    expect(registration).toContain('ON CONFLICT ("name") DO NOTHING');
    expect(types).toContain("'SOURCING'");
    expect(renderer).toContain("template === 'SOURCING'");
    expect(renderer).toContain('SourcingHome');
  });

  it('is a real component homepage with original WMPC branding — no 1688 assets', () => {
    const home = read('frontend/src/components/sourcing-home/SourcingHome.tsx');
    expect(home).toContain('SourcingHeader');
    expect(home).toContain('SourcingHero');
    expect(read('frontend/src/app/Providers.tsx')).toContain('<SiteChrome>');
    const siteChrome = read('frontend/src/components/layout/SiteChrome.tsx');
    expect(siteChrome).toContain("import GlobalFooter from './GlobalFooter'");
    // The footer must be chosen by the template — MarketplaceFooter for an
    // active marketplace template, GlobalFooter otherwise. Asserted structurally
    // rather than as one frozen string: the chrome also forwards `shortLabels`,
    // and pinning the literal line made a cosmetic prop addition look like a
    // regression. What matters is the conditional and both branches.
    expect(siteChrome).toMatch(/active \? <MarketplaceFooter categories=\{categories\}[^>]*\/> : <GlobalFooter categories=\{categories\}[^>]*\/>/);
    const all = ['SourcingHome', 'SourcingHeader', 'SourcingHero', 'SourcingSections'].map(f => read(`frontend/src/components/sourcing-home/${f}.tsx`)).join('\n');
    expect(all).not.toMatch(/1688\.com|alibaba|taobao|screenshot/i);
    expect(all).toContain('WINDELS');
  });

  it('renders the full sourcing section hierarchy with admin-configurable order', () => {
    const home = read('frontend/src/components/sourcing-home/SourcingHome.tsx');
    for (const section of [
      'quickServices', 'flashSale', 'liveNow', 'trending', 'wholesale', 'manufacturers',
      'verifiedSellers', 'newArrivals', 'dealsByCategory', 'recommended', 'nearby',
      'globalSourcing', 'creators', 'sellerCta', 'promoBanner',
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

  it('builds the 3-column hero: category sidebar with mega fly-out, carousel and account panel', () => {
    const hero = read('frontend/src/components/sourcing-home/SourcingHero.tsx');
    expect(hero).toContain('CategorySidebar');
    expect(hero).toContain('All Categories');
    expect(hero).toContain('Women\'s Fashion');
    expect(hero).toContain('Animals & Pets');
    expect(hero).toContain('SourcingCarousel');
    expect(hero).toContain('AccountPanel');
    expect(hero).toContain('Welcome to Windels Marketplace Community');
    expect(hero).toContain('Become a Seller');
    expect(hero).toContain('xl:grid-cols-[215px_minmax(0,1fr)_270px]');
  });

  it('ships image + voice + AI search visible inside the search bar', () => {
    const header = read('frontend/src/components/sourcing-home/SourcingHeader.tsx');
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
    expect(header).toContain('Ask Windels AI');
    expect(header).toContain('Search products, brands, vendors, manufacturers, categories, services');
    expect(header).toContain('CurrencySelector');
    expect(header).toContain('LanguageSelector');
  });

  it('includes wholesale direct, manufacturer discovery, verified sellers and global sourcing', () => {
    const sections = read('frontend/src/components/sourcing-home/SourcingSections.tsx');
    for (const contract of [
      'Wholesale Direct', 'MOQ', 'Buy Wholesale', 'Contact Supplier', 'Request Quote',
      'Find a Manufacturer', 'Production capacity', 'Response rate', 'View Factory',
      'Verified Sellers', 'Visit Store', 'Deals by Category', 'Global Sourcing', 'Explore All Markets',
    ]) expect(sections).toContain(contract);
  });

  it('supports multi-currency and multi-language preferences', () => {
    const prefs = read('frontend/src/components/sourcing-home/preferences.ts');
    for (const code of ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'AED', 'CNY']) expect(prefs).toContain(code);
    for (const lang of ['en', 'fr', 'ar', 'pt', 'es', 'zh']) expect(prefs).toContain(lang);
    expect(prefs).toContain('wmpc:currency');
    expect(prefs).toContain('wmpc:lang');
    expect(prefs).toContain('formatMoney');
  });

  it('includes quick services, seller CTA and promotion banner', () => {
    const hero = read('frontend/src/components/sourcing-home/SourcingHero.tsx');
    const sections = read('frontend/src/components/sourcing-home/SourcingSections.tsx');
    for (const service of ['Verified Sellers', 'Wholesale Deals', 'Flash Sales', 'Secure Payments', 'Livestream Shopping', 'Become a Seller']) expect(hero).toContain(service);
    expect(hero).toContain('Marketplace promotions, managed by admins');
    expect(sections).toContain('Start Selling on Windels');
    expect(sections).toContain('Reach customers locally and globally');
  });

  it('ships a dedicated mobile experience with central AI search button', () => {
    const mobile = read('frontend/src/components/sourcing-home/MobileSourcingNav.tsx');
    for (const label of ['Home', 'Categories', 'Live', 'AI Search', 'Cart', 'Account']) expect(mobile).toContain(`'${label}'`);
    expect(mobile).toContain('safe-area-inset-bottom');
    expect(mobile).toContain('role="dialog"');
    expect(mobile).toContain('grid-cols-6');
    expect(mobile).toContain('/search?ai=1');
  });

  it('lets admins configure sourcing sections through the homepage manager', () => {
    const manager = read('frontend/src/components/storefront/HomepageManager.tsx');
    expect(manager).toContain('SOURCING_SECTION_LABELS');
    expect(manager).toContain('wholesale: \'Wholesale direct\'');
    expect(manager).toContain('globalSourcing: \'Global sourcing\'');
    expect(manager).toContain('SOURCING: \'1688-inspired sourcing marketplace');
    const seed = read('backend/prisma/seed.ts');
    expect(seed).toContain("template: 'SOURCING'");
  });

  it('includes the purpose-built sourcing hero artwork', () => {
    for (const image of ['sourcing-hero-sale.jpg', 'sourcing-hero-wholesale.jpg', 'sourcing-hero-live.jpg']) {
      const file = path.join(root, 'frontend/public/images', image);
      expect(fs.existsSync(file)).toBe(true);
      expect(fs.statSync(file).size).toBeGreaterThan(10_000);
    }
  });
});
