-- Register the commerce homepage variant for existing installations.
-- It is intentionally inactive: admins can preview/configure/activate it using
-- the existing Homepage Manager without overriding the currently active site.
INSERT INTO "homepages" (
  "name", "template", "config", "is_active", "is_default", "is_archived", "created_at", "updated_at"
)
VALUES (
  'WMPC Marketplace Commerce',
  'COMMERCE',
  '{"sections":[{"key":"hero","enabled":true,"order":10},{"key":"quickCards","enabled":true,"order":20},{"key":"liveNow","enabled":true,"order":30},{"key":"flashDeals","enabled":true,"order":40},{"key":"todaysDeals","enabled":true,"order":50},{"key":"shopByCategory","enabled":true,"order":60},{"key":"bestSellers","enabled":true,"order":70},{"key":"trending","enabled":true,"order":80},{"key":"recommended","enabled":true,"order":90},{"key":"continueShopping","enabled":true,"order":100},{"key":"buyAgain","enabled":true,"order":110},{"key":"featuredVendors","enabled":true,"order":120},{"key":"shopLocal","enabled":true,"order":130},{"key":"stories","enabled":true,"order":140},{"key":"creatorShopping","enabled":true,"order":150},{"key":"aiShopping","enabled":true,"order":160},{"key":"services","enabled":true,"order":170},{"key":"digital","enabled":true,"order":180},{"key":"food","enabled":true,"order":190},{"key":"agriculture","enabled":true,"order":200},{"key":"giftCards","enabled":true,"order":210},{"key":"trust","enabled":true,"order":220},{"key":"delivery","enabled":true,"order":230}],"hero":{"eyebrow":"BIG MARKETPLACE SALE","heading":"Save More. Shop More.","description":"Everything you need — products, services, food, local vendors and live shopping in one marketplace.","ctaText":"Shop Now","ctaUrl":"/products","image":"/images/commerce-hero-deals.jpg"}}'::jsonb,
  false,
  false,
  false,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("name") DO NOTHING;
