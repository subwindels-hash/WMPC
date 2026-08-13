-- Register the B2B/B2C global marketplace variant for existing installations.
-- It is intentionally inactive: admins can preview/configure/activate it using
-- the existing Homepage Manager without overriding the currently active site.
INSERT INTO "homepages" (
  "name", "template", "config", "is_active", "is_default", "is_archived", "created_at", "updated_at"
)
VALUES (
  'WMPC Global B2B Marketplace',
  'B2B',
  '{"sections":[{"key":"hero","enabled":true,"order":10},{"key":"quickLinks","enabled":true,"order":20},{"key":"flashDeals","enabled":true,"order":30},{"key":"liveShopping","enabled":true,"order":40},{"key":"categoriesForYou","enabled":true,"order":50},{"key":"trending","enabled":true,"order":60},{"key":"topDeals","enabled":true,"order":70},{"key":"newArrivals","enabled":true,"order":80},{"key":"verifiedVendors","enabled":true,"order":90},{"key":"manufacturers","enabled":true,"order":100},{"key":"wholesale","enabled":true,"order":110},{"key":"rfq","enabled":true,"order":120},{"key":"shopWithPhoto","enabled":true,"order":130},{"key":"aiAssistant","enabled":true,"order":140},{"key":"voiceShopping","enabled":true,"order":150},{"key":"shopNearYou","enabled":true,"order":160},{"key":"shopNigeria","enabled":true,"order":170},{"key":"bestSellers","enabled":true,"order":180},{"key":"inspiration","enabled":true,"order":190},{"key":"liveNow","enabled":true,"order":200},{"key":"services","enabled":true,"order":210},{"key":"recommended","enabled":true,"order":220},{"key":"frequentlySearched","enabled":true,"order":230},{"key":"trust","enabled":true,"order":240},{"key":"appPromo","enabled":true,"order":250}],"hero":{"eyebrow":"BIG MARKETPLACE DEALS","heading":"Save more on products from verified WMPC vendors.","description":"Buy, sell and source globally — wholesale, retail, live shopping and AI search in one marketplace community.","ctaText":"Shop Now","ctaUrl":"/products","image":"/images/b2b-hero-deals.jpg"}}'::jsonb,
  false,
  false,
  false,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("name") DO NOTHING;
