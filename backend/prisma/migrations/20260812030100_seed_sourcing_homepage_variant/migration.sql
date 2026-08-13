-- Register the sourcing marketplace variant for existing installations.
-- It is intentionally inactive: admins can preview/configure/activate it using
-- the existing Homepage Manager without overriding the currently active site.
INSERT INTO "homepages" (
  "name", "template", "config", "is_active", "is_default", "is_archived", "created_at", "updated_at"
)
VALUES (
  'WMPC Sourcing Marketplace',
  'SOURCING',
  '{"sections":[{"key":"quickServices","enabled":true,"order":10},{"key":"flashSale","enabled":true,"order":20},{"key":"liveNow","enabled":true,"order":30},{"key":"trending","enabled":true,"order":40},{"key":"wholesale","enabled":true,"order":50},{"key":"manufacturers","enabled":true,"order":60},{"key":"verifiedSellers","enabled":true,"order":70},{"key":"newArrivals","enabled":true,"order":80},{"key":"dealsByCategory","enabled":true,"order":90},{"key":"recommended","enabled":true,"order":100},{"key":"nearby","enabled":true,"order":110},{"key":"globalSourcing","enabled":true,"order":120},{"key":"creators","enabled":true,"order":130},{"key":"sellerCta","enabled":true,"order":140},{"key":"promoBanner","enabled":true,"order":150}],"hero":{"eyebrow":"WINDELS MARKETPLACE MEGA SALE","heading":"Millions of products. Incredible prices.","description":"Wholesale, retail, live shopping and verified sellers — one marketplace community.","ctaText":"Shop Now","ctaUrl":"/products","image":"/images/sourcing-hero-sale.jpg"}}'::jsonb,
  false,
  false,
  false,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("name") DO NOTHING;
