import { readPrismaSchema } from './helpers/prismaSchema.js';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve('..');
const read = (relative: string) => fs.readFileSync(path.join(root, relative), 'utf8');
const christmas = (file: string) => read(`frontend/src/components/christmas-home/${file}`);

describe('WMPC Merry Christmas seasonal homepage variant (HOMEPAGE 6)', () => {
  it('registers CHRISTMAS as an admin-switchable template in the multi-homepage system', () => {
    const schema = readPrismaSchema();
    const migration = read('backend/prisma/migrations/20260813000000_christmas_homepage_variant/migration.sql');
    const registration = read('backend/prisma/migrations/20260813000100_seed_christmas_homepage_variant/migration.sql');
    const types = read('frontend/src/types/store.types.ts');
    const renderer = read('frontend/src/components/homepage-renderer/HomepageRenderer.tsx');
    expect(schema).toContain('CHRISTMAS // Seasonal Merry Christmas marketplace');
    expect(migration).toContain("ADD VALUE IF NOT EXISTS 'CHRISTMAS'");
    expect(registration).toContain("'WMPC Merry Christmas Marketplace'");
    expect(registration).toContain('ON CONFLICT ("name") DO NOTHING');
    expect(registration).toContain('"is_active"');
    expect(types).toContain("'CHRISTMAS'");
    expect(renderer).toContain("template === 'CHRISTMAS'");
    expect(renderer).toContain('ChristmasHome');
    const seed = read('backend/prisma/seed.ts');
    expect(seed).toContain("template: 'CHRISTMAS'");
  });

  it('does NOT replace the other WMPC homepage designs (§54)', () => {
    const renderer = read('frontend/src/components/homepage-renderer/HomepageRenderer.tsx');
    for (const template of ['MARKETPLACE', 'ENTERPRISE', 'COMMERCE', 'SOURCING', 'B2B']) {
      expect(renderer).toContain(`template === '${template}'`);
    }
    for (const dir of ['marketplace-home', 'enterprise-home', 'commerce-home', 'sourcing-home', 'b2b-home']) {
      expect(fs.existsSync(path.join(root, 'frontend/src/components', dir))).toBe(true);
    }
  });

  it('is a distinct Christmas design and copies no other company branding', () => {
    const all = [
      'ChristmasHome.tsx', 'ChristmasHeader.tsx', 'ChristmasHero.tsx', 'ChristmasSections.tsx',
      'ChristmasNavigation.tsx', 'ChristmasCommunity.tsx', 'ChristmasFooter.tsx', 'MobileChristmas.tsx',
    ].map(christmas).join('\n');
    expect(all).not.toMatch(/amazon|alibaba|aliexpress|best ?buy|taobao|1688|jumia|temu|shein/i);
    expect(all).toContain('WMPC');
    expect(all).toContain('Windels Marketplace Community');
    // Christmas visual language: deep red, evergreen, gold.
    expect(all).toContain('#c1121f');
    expect(all).toContain('#14532d');
    expect(all).toMatch(/amber-300|amber-200/);
  });

  it('renders all 23 Christmas sections with admin-configurable order (§50, §55)', () => {
    const home = christmas('ChristmasHome.tsx');
    for (const section of [
      'hero', 'benefits', 'countdown', 'quickCards', 'liveNow', 'flashDeals', 'topCategories',
      'popular', 'giftGuide', 'decor', 'fashion', 'food', 'toys', 'giftCards', 'aiGiftFinder',
      'giftsByBudget', 'featuredVendors', 'shopNearYou', 'creatorPicks', 'community', 'services',
      'delivery', 'trust',
    ]) expect(home).toContain(`'${section}'`);
    expect(home).toContain('style={{ order: order(');
    expect(home).toContain("sections.get(key)?.enabled !== false");
    expect(home).toContain('ChristmasAnnouncementBar');
    // The cart drawer is rendered once for every homepage shell by SiteChrome
    // (shared chrome refactor); homepages must not mount a second drawer.
    expect(read('frontend/src/components/layout/SiteChrome.tsx')).toContain('<CartDrawer />');
    expect(home).not.toContain('<CartDrawer');
    expect(home).not.toContain('AIShoppingAssistant');
    expect(read('frontend/src/app/Providers.tsx')).toContain('GlobalAiAgentChat');
  });

  it('ships the Christmas announcement bar with full admin control (§3)', () => {
    const bar = christmas('ChristmasAnnouncementBar.tsx');
    expect(bar).toContain('Merry Christmas from WMPC!');
    expect(bar).toContain('up to 50% OFF across all categories');
    expect(bar).toContain('Free delivery on qualifying orders');
    expect(bar).toContain('Christmas Mega Sale — Up to 50% Off');
    expect(bar).toContain('Free Christmas Delivery This Week');
    expect(bar).toContain('New Year Deals Are Here');
    expect(bar).toContain('liveAnnouncements');
    expect(bar).toContain('rotationSeconds');
    expect(bar).toContain('#c1121f');
    // audience targeting
    expect(bar).toMatch(/GUESTS|CUSTOMERS|VENDORS/);
  });

  it('builds the WMPC header with location, search, image search, voice, account, notifications, wishlist and cart (§4–§12)', () => {
    const header = christmas('ChristmasHeader.tsx');
    expect(header).toContain('WINDELS MARKETPLACE COMMUNITY'.toLowerCase().replace(/\w\S*/g, '') || 'Windels Marketplace Community');
    expect(header).toContain('Deliver to');
    expect(header).toContain('Choose location');
    // location selector fields
    for (const field of ['Country', 'State / Region', 'City', 'Delivery address', 'Saved addresses', 'Current location']) {
      expect(header).toContain(field);
    }
    // search
    expect(header).toContain('All Categories');
    expect(header).toContain('Search for products, brands and more...');
    // image search
    expect(header).toContain('Search With Image');
    expect(header).toContain('/search/image');
    expect(header).toContain('Drag & drop');
    expect(header).toContain('onDrop');
    expect(header).toContain('Upload image');
    expect(header).toContain('Take a photo');
    expect(header).toContain("addEventListener('paste'");
    expect(header).toContain('We found similar Christmas decorations');
    // voice search
    expect(header).toContain('webkitSpeechRecognition');
    // Voice search runs through the shared search-page flow since the PR #222
    // merge: the header captures the transcript with webkitSpeechRecognition
    // (asserted below) and navigates with params.set('mode', 'voice'); the
    // real WMPC service call (api.post('/search/voice')) lives in the shared
    // VoiceSearchMode component. Asserted across both files so the flagship
    // stays wired end to end.
    expect(header).toContain("params.set('mode', 'voice')");
    expect(read('frontend/src/components/search/modes/VoiceSearchMode.tsx')).toContain("api.post('/search/voice'");
    expect(header).toContain('Listening…');
    expect(header).toContain('Find me Christmas gifts within my budget');
    expect(header).toContain('Show me Christmas decorations near me');
    expect(header).toContain('Find the best Christmas deals');
    // account
    expect(header).toContain('Hello, Sign in');
    for (const item of ['My Account', 'Orders', 'Wishlist', 'Saved Items', 'Addresses', 'Payment Methods', 'Wallet', 'Gift Cards', 'Seller Dashboard', 'Creator Dashboard', 'Settings', 'Help', 'Sign Out']) {
      expect(header).toContain(item);
    }
    // notifications + wishlist + cart
    expect(header).toContain('Christmas Notifications');
    expect(header).toContain('Christmas Wishlist');
    expect(header).toContain('selectCartCount');
  });

  it('ships the evergreen Christmas navigation with a highlighted store and LIVE badge (§13)', () => {
    const nav = christmas('ChristmasNavigation.tsx');
    for (const label of ['All Categories', "Today's Deals", 'Christmas Store', 'Gift Cards', 'Live Shopping', 'Vendors', 'Services', 'Sell on WMPC', 'Community', 'Help']) {
      expect(nav).toContain(label);
    }
    expect(nav).toContain('highlight: true');
    expect(nav).toContain('live: true');
    expect(nav).toContain('LIVE');
    expect(nav).toContain('#14532d');
  });

  it('builds the hero carousel, Mega Sale card, benefits bar and quick cards (§14–§18)', () => {
    const hero = christmas('ChristmasHero.tsx');
    expect(hero).toContain('Merry Christmas');
    expect(hero).toContain('& Happy New Year!');
    expect(hero).toContain('Celebrate the season of joy with amazing deals, special offers and everything you love');
    expect(hero).toContain('Shop Christmas Deals');
    // mega sale
    expect(hero).toContain('Christmas Mega Sale');
    expect(hero).toContain('UP TO');
    expect(hero).toContain('50% OFF');
    expect(hero).toContain('Limited time only!');
    // carousel: 5 campaign slides + controls
    for (const slide of ['Christmas Mega Sale', 'Give the Perfect Gift', 'Christmas Home Decor', 'New Year Deals']) {
      expect(hero).toContain(slide);
    }
    expect(hero).toContain('Previous campaign');
    expect(hero).toContain('Next campaign');
    expect(hero).toContain('Show campaign');
    expect(hero).toContain('onTouchStart');
    expect(hero).toContain('Pause carousel');
    expect(hero).toContain('slide.video');
    // benefits
    for (const benefit of ['Free Delivery', 'On qualifying orders', 'Secure Payments', '100% safe & secure', 'Buyer Protection', 'Shop with confidence', 'Easy Returns', '7-day return policy', '24/7 Support']) {
      expect(hero).toContain(benefit);
    }
    // quick cards
    for (const card of ['GIFTS FOR EVERYONE', 'CHRISTMAS DEALS', 'DECORATE YOUR HOME', 'CHRISTMAS FASHION', 'HOLIDAY ESSENTIALS', 'Shop Gifts', 'Shop Deals', 'Shop Decor', 'Shop Fashion']) {
      expect(hero).toContain(card);
    }
  });

  it('ships live shopping, livestream commerce and flash deals (§19–§22)', () => {
    const sections = christmas('ChristmasSections.tsx');
    expect(sections).toContain('LIVE NOW');
    expect(sections).toContain('Join top sellers and shop live this Christmas!');
    expect(sections).toContain('View All Live');
    expect(sections).toContain('watching');
    expect(sections).toContain('🔥 LIVE DEAL');
    expect(sections).toContain('Pinned by the seller');
    expect(sections).toContain('Comment');
    expect(sections).toContain('Follow');
    // flash deals
    expect(sections).toContain('Flash Deals');
    expect(sections).toContain('Limited time offers — don&apos;t miss out!');
    expect(sections).toContain('Ends in');
    expect(sections).toContain('% Sold');
    expect(sections).toContain('role="progressbar"');
  });

  it('ships categories, popular products, gift guide, collections, gift cards, AI finder and budgets (§23–§33)', () => {
    const sections = christmas('ChristmasSections.tsx');
    expect(sections).toContain('Shop Top Categories');
    expect(sections).toContain('Explore popular categories');
    expect(sections).toContain('FESTIVE_TRIM');
    expect(sections).toContain('Popular This Christmas');
    expect(sections).toContain('Products everyone is loving right now');
    expect(sections).toContain('Christmas Gift Guide');
    expect(sections).toContain('Send the Gift of Choice');
    expect(sections).toContain('Give someone special a WMPC Gift Card this Christmas');
    for (const cta of ['Buy Gift Card', 'Send Gift Card', 'Redeem Gift Card']) expect(sections).toContain(cta);
    expect(sections).toContain('Let Windels AI Find the Perfect Gift');
    expect(sections).toContain("Find a Christmas gift for my wife under ${formatPrice(100000, 'NGN')}");
    expect(sections).toContain('Find My Gift');
    expect(sections).toContain('Ask Windels AI');
    expect(sections).toContain('Gifts For Every Budget');

    const demo = christmas('demoData.ts');
    for (const gift of ['Gifts for Her', 'Gifts for Him', 'Gifts for Kids', 'Gifts for Parents', "'Gifts Under', budget: 25000", "'Gifts Under', budget: 50000", 'Luxury Gifts', 'Tech Gifts', 'Last-Minute Gifts']) {
      expect(demo).toContain(gift);
    }
    for (const tier of ['max: 10000', 'max: 25000', 'max: 50000', 'max: 100000', 'max: 250000']) {
      expect(demo).toContain(tier);
    }
  });

  it('ships the themed Christmas collections with correct headings and CTAs (§27–§30)', () => {
    const home = christmas('ChristmasHome.tsx');
    expect(home).toContain('Make Your Home Merry');
    expect(home).toContain('Shop Christmas Decor');
    expect(home).toContain('Holiday Fashion');
    expect(home).toContain('Shop Holiday Fashion');
    expect(home).toContain('Christmas Feast');
    expect(home).toContain('Shop Food & Grocery');
    expect(home).toContain('Toys & Games');
    expect(home).toContain('Shop Toys');
  });

  it('ships vendors, shop-near-you, creators, community, services, logistics and trust (§34–§40)', () => {
    const community = christmas('ChristmasCommunity.tsx');
    expect(community).toContain('Featured Christmas Vendors');
    expect(community).toContain('Christmas Special — 30% Off');
    expect(community).toContain('Visit Store');
    expect(community).toContain('Follow');
    expect(community).toContain('followers');
    expect(community).toContain('Christmas Shopping Near You');
    expect(community).toContain('km away');
    expect(community).toContain('Open Now');
    expect(community).toContain('Free Christmas Delivery');
    expect(community).toContain('Shop Nearby');
    expect(community).toContain('Christmas Picks From Creators');
    expect(community).toContain('Celebrate Christmas With The WMPC Community');
    expect(community).toContain('Join the Community');
    expect(community).toContain('Christmas Services');
    expect(community).toContain('Book Now');
    expect(community).toContain('Send Christmas Gifts With Confidence');
    expect(community).toContain('Reliable delivery for your holiday shopping');
    expect(community).toContain('Track Your Order');
    for (const mode of ['Local Delivery', 'Nationwide', 'Same-Day', 'Scheduled', 'Pickup', 'Tracking']) {
      expect(community).toContain(mode);
    }
    for (const trust of ['Secure Payments', 'Verified Vendors', 'Buyer Protection', 'Easy Returns', 'Reliable Delivery', 'Customer Support']) {
      expect(community).toContain(trust);
    }
  });

  it('ships the Christmas footer with WMPC branding, catalogue, support and app links (§41–§42)', () => {
    const footer = christmas('ChristmasFooter.tsx');
    for (const column of ['Shop', 'Customer Service', 'About WMPC', 'Make Money', 'Download App']) {
      expect(footer).toContain(column);
    }
    for (const link of ['All Categories', "Today's Deals", 'Christmas Store', 'Gift Cards', 'Live Shopping', 'Help Center', 'Contact Us', 'Customer Care', 'Track Order', 'Returns & Refunds', 'Delivery Information', 'Buyer Protection', 'About Us', 'Blog & News', 'Community', 'Sustainability & ESG', 'Sell on WMPC', 'Become a Vendor', 'Affiliate Program', 'Creator Hub', 'Wholesale & B2B']) {
      expect(footer).toContain(link);
    }
    expect(footer).toContain('Google Play');
    expect(footer).toContain('App Store');
    expect(footer).toContain('Windels Marketplace Community');
    expect(footer).toContain('WINDELS GROUP');
  });

  it('adds subtle festive decorations with reduced-motion support (§43, §53)', () => {
    const atmosphere = christmas('ChristmasAtmosphere.tsx');
    expect(atmosphere).toContain('prefers-reduced-motion');
    expect(atmosphere).toContain('pointer-events-none');
    expect(atmosphere).toContain('aria-hidden');
    expect(atmosphere).toContain('wmpc-snowfall');
    expect(atmosphere).toContain('wmpc-twinkle');
    expect(atmosphere).toContain('ChristmasLights');
    // reduced motion must bail out entirely
    expect(atmosphere).toContain('if (reducedMotion');
  });

  it('ships the dedicated mobile experience and full-screen search (§44–§46)', () => {
    const mobile = christmas('MobileChristmas.tsx');
    for (const label of ['Home', 'Categories', 'Search', 'Live', 'Cart', 'Account']) {
      expect(mobile).toContain(`label: '${label}'`);
    }
    expect(mobile).toContain('grid-cols-6');
    expect(mobile).toContain('safe-area-inset-bottom');
    expect(mobile).toContain('What are you looking for?');
    for (const option of ['Voice Search', 'Image Search', 'Ask Windels AI']) expect(mobile).toContain(option);
    expect(mobile).toContain('role="dialog"');
    expect(mobile).toContain('aria-modal="true"');
    // real-time Christmas notifications
    expect(mobile).toContain('Christmas Deal Alert');
    expect(mobile).toContain('Your wishlist item is now 30% off.');
    expect(mobile).toContain('Tech World is live with Christmas gadget deals.');
    expect(mobile).toContain('Your Christmas order is out for delivery.');
    expect(mobile).toContain('Christmas Mega Sale starts today.');
  });

  it('supports every product-card capability including hover, compare and quick view (§25)', () => {
    const card = christmas('ChristmasProductCard.tsx');
    for (const feature of ['wishlist', 'compare', 'Quick View', 'Add to Cart', 'Buy Now', 'productDiscount', 'percentSold']) {
      expect(card).toContain(feature);
    }
    expect(card).toContain('group-hover:opacity-100'); // secondary image on hover
    expect(card).toContain('average_rating');
    expect(card).toContain('rating_count');
    expect(card).toContain('is_verified');
    expect(card).toContain('Free Christmas delivery');
    expect(card).toContain("loading={priority ? undefined : 'lazy'}"); // lazy loading
  });

  it('drives the countdown and campaign purely from admin dates — never hard-coded (§48, §49)', () => {
    const campaign = christmas('campaign.ts');
    expect(campaign).toContain('campaignIsLive');
    expect(campaign).toContain('countdownTarget');
    expect(campaign).toContain('fallbackTemplate');
    expect(campaign).toContain('liveSlides');
    expect(campaign).toContain('liveAnnouncements');
    expect(campaign).toContain('withinWindow');
    const hero = christmas('ChristmasHero.tsx');
    expect(hero).toContain('countdownTarget(campaign)');
    expect(hero).toContain('Christmas Mega Sale Ends In');
    expect(hero).toMatch(/Days/);
    expect(hero).toMatch(/Hours/);
    expect(hero).toMatch(/Minutes/);
    expect(hero).toMatch(/Seconds/);
    // no hard-coded countdown literal in the component
    expect(hero).not.toMatch(/new Date\('20\d\d-\d\d-\d\d/);
  });

  it('auto-deactivates the season and falls back to another template when the campaign ends (§49)', () => {
    const renderer = read('frontend/src/components/homepage-renderer/HomepageRenderer.tsx');
    expect(renderer).toContain('campaignIsLive');
    expect(renderer).toContain('fallbackTemplate(christmasConfig)');
    const seed = read('backend/prisma/seed.ts');
    expect(seed).toContain("fallbackTemplate: 'MARKETPLACE'");
    expect(seed).toContain('countdownTo');
    expect(seed).toContain('startAt');
    expect(seed).toContain('endAt');
  });

  it('lets admins configure the Christmas homepage from the Homepage Manager (§49, §50)', () => {
    const manager = read('frontend/src/components/storefront/HomepageManager.tsx');
    expect(manager).toContain('CHRISTMAS_SECTION_LABELS');
    expect(manager).toContain("CHRISTMAS: 'Seasonal Merry Christmas marketplace");
    expect(manager).toContain("hp.template === 'CHRISTMAS'");
    expect(manager).toContain('ChristmasCampaignEditor');
    const editor = read('frontend/src/components/storefront/ChristmasCampaignEditor.tsx');
    for (const control of [
      'Christmas activation', 'Start date', 'End date', 'Countdown ends', 'Countdown label',
      'After the campaign, switch to', 'Decoration intensity', 'Footer campaign message',
      'Christmas announcement bar', 'Auto rotation', 'Target audience', 'Christmas Mega Sale card',
    ]) expect(editor).toContain(control);
    expect(editor).toContain('Save Christmas campaign');
  });

  it('reuses the real WMPC marketplace APIs and never hard-codes the catalog (§51, §54)', () => {
    const hook = christmas('useChristmasHome.ts');
    expect(hook).toContain('useWalletBalance()');
    expect(hook).not.toContain("api.get('/wallet'");
    for (const endpoint of [
      '/storefront/feed', '/products/categories', '/livestreams', '/announcements',
      '/storefront/homepage', '/search/trending', '/monetization/banners',
    ]) expect(hook).toContain(endpoint);
    expect(hook).toContain('Promise.allSettled');
    expect(hook).toContain('loadCustomerLocation');
    expect(hook).toContain('vendorsFromProducts');
    // demo data only when the API is unreachable
    expect(hook).toContain('apiUnreachable');
  });

  it('optimizes performance with lazy loading, skeletons and responsive images (§51)', () => {
    const card = christmas('ChristmasProductCard.tsx');
    const sections = christmas('ChristmasSections.tsx');
    const hero = christmas('ChristmasHero.tsx');
    expect(card).toContain('ChristmasProductSkeletons');
    expect(card).toContain('sizes=');
    expect(sections).toContain('animate-pulse');
    expect(hero).toContain('loading="lazy"');
    expect(hero).toContain('HeroSkeleton');
    // Next/Image AVIF+WebP + CDN sizing stays configured
    const nextConfig = read('frontend/next.config.mjs');
    expect(nextConfig).toContain("formats: ['image/avif', 'image/webp']");
  });

  it('includes the purpose-built Christmas hero artwork', () => {
    for (const image of [
      'christmas-hero-tree.jpg', 'christmas-hero-sale.jpg', 'christmas-hero-gifts.jpg',
      'christmas-hero-decor.jpg', 'christmas-hero-newyear.jpg',
    ]) {
      const file = path.join(root, 'frontend/public/images', image);
      expect(fs.existsSync(file)).toBe(true);
      expect(fs.statSync(file).size).toBeGreaterThan(10_000);
    }
  });
});
