import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve('..');
const read = (relative: string) => fs.readFileSync(path.join(root, relative), 'utf8');

describe('WMPC premium marketplace homepage variant', () => {
  it('is a real component homepage, never a screenshot background', () => {
    const page = read('frontend/src/app/page.tsx');
    const home = read('frontend/src/components/marketplace-home/MarketplaceHome.tsx');
    expect(page).toContain('MarketplaceHome');
    expect(home).toContain('MarketplaceHeader');
    expect(home).toContain('MarketplaceHero');
    expect(home).toContain('FeaturedProducts');
    expect(home).not.toMatch(/b2d364ca|homepage-reference|screenshot/i);
  });

  it('contains every required desktop/mobile marketplace section', () => {
    const files = [
      'MarketplaceHome.tsx', 'MarketplaceHeader.tsx', 'MarketplaceHero.tsx', 'TrustAndCategories.tsx',
      'FeaturedMarketplace.tsx', 'PromotionsAndVendors.tsx', 'MobileMarketplaceNav.tsx',
    ].map(file => read(`frontend/src/components/marketplace-home/${file}`)).join('\n');
    for (const contract of [
      'Shop by Category', 'Big Deals', 'Live Now', 'Top Vendor Subscriptions', 'Fast Delivery',
      'Popular Categories', 'Featured Products', 'Go Live. Grow Faster.', 'Sell Digital Products',
      'Earn with Subscriptions', 'Customer Wallet', 'Top Rated Vendors', 'Announcements',
      'MobileCategoryScroller', 'MobileBottomNavigation', 'Image Search', 'Voice Search',
    ]) expect(files).toContain(contract);
  });

  it('loads existing WMPC systems instead of a disconnected homepage API', () => {
    const hook = read('frontend/src/components/marketplace-home/useMarketplaceHome.ts');
    for (const endpoint of ['/storefront/feed', '/products/categories', '/livestreams', '/announcements', '/storefront/homepage', '/wallet']) {
      expect(hook).toContain(endpoint);
    }
    const header = read('frontend/src/components/marketplace-home/MarketplaceHeader.tsx');
    expect(header).toContain('/search/image');
    expect(header).toContain("router.push(`/search?");
  });

  it('ships responsive mobile navigation and safe-area support', () => {
    const mobile = read('frontend/src/components/marketplace-home/MobileMarketplaceNav.tsx');
    for (const label of ['Home', 'Shop', 'Wallet', 'Orders', 'Menu']) expect(mobile).toContain(`'${label}'`);
    expect(mobile).toContain('safe-area-inset-bottom');
    expect(mobile).toContain('fixed inset-x-0 bottom-0');
  });

  it('registers MARKETPLACE as an admin-switchable, configurable template', () => {
    const schema = read('backend/prisma/schema.prisma');
    const migration = read('backend/prisma/migrations/20260811041500_marketplace_homepage_variant/migration.sql');
    const registration = read('backend/prisma/migrations/20260811041600_seed_marketplace_homepage_variant/migration.sql');
    const routes = read('backend/src/routes/storefront.routes.ts');
    const manager = read('frontend/src/components/storefront/HomepageManager.tsx');
    expect(schema).toContain('MARKETPLACE // premium WMPC marketplace');
    expect(migration).toContain("ADD VALUE IF NOT EXISTS 'MARKETPLACE'");
    expect(registration).toContain("'WMPC Premium Marketplace'");
    expect(registration).toContain('ON CONFLICT ("name") DO NOTHING');
    expect(routes).toContain("'/homepages/:id/config'");
    expect(manager).toContain('saveMarketplaceSections');
  });

  it('includes the optimized, purpose-built hero artwork', () => {
    const image = path.join(root, 'frontend/public/images/marketplace-hero-purple.jpg');
    expect(fs.existsSync(image)).toBe(true);
    expect(fs.statSync(image).size).toBeGreaterThan(10_000);
  });
});
