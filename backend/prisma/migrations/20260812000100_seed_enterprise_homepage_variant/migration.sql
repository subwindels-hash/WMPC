-- Register the enterprise marketplace variant for existing installations.
-- It is intentionally inactive: admins can preview/configure/activate it using
-- the existing Homepage Manager without overriding the currently active site.
INSERT INTO "homepages" (
  "name", "template", "config", "is_active", "is_default", "is_archived", "created_at", "updated_at"
)
VALUES (
  'WMPC Enterprise Marketplace',
  'ENTERPRISE',
  '{"sections":[{"key":"hero","enabled":true,"order":10},{"key":"quickCategories","enabled":true,"order":20},{"key":"flashSale","enabled":true,"order":30},{"key":"trending","enabled":true,"order":40},{"key":"popularCategories","enabled":true,"order":50},{"key":"recommended","enabled":true,"order":60},{"key":"liveShopping","enabled":true,"order":70},{"key":"bestSellers","enabled":true,"order":80},{"key":"newArrivals","enabled":true,"order":90},{"key":"popularStores","enabled":true,"order":100},{"key":"nearby","enabled":true,"order":110},{"key":"services","enabled":true,"order":120},{"key":"creators","enabled":true,"order":130},{"key":"videoShopping","enabled":true,"order":140},{"key":"digital","enabled":true,"order":150},{"key":"featuredVendors","enabled":true,"order":160},{"key":"giftCards","enabled":true,"order":170},{"key":"trust","enabled":true,"order":180},{"key":"reviews","enabled":true,"order":190},{"key":"discover","enabled":true,"order":200}],"hero":{"eyebrow":"WMPC ENTERPRISE MARKETPLACE","heading":"Big Deals. Great Products. One Marketplace.","description":"Discover products, services and businesses from across your community and beyond.","ctaText":"Shop Now","ctaSecondaryText":"Explore Deals","ctaSecondaryUrl":"/products?deals=1","ctaUrl":"/products","image":"/images/enterprise-hero-tech.jpg"}}'::jsonb,
  false,
  false,
  false,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("name") DO NOTHING;
