-- Register the premium marketplace variant for existing installations.
-- It is intentionally inactive: admins can preview/configure/activate it using
-- the existing Homepage Manager without overriding the currently active site.
INSERT INTO "homepages" (
  "name", "template", "config", "is_active", "is_default", "is_archived", "created_at", "updated_at"
)
VALUES (
  'WMPC Premium Marketplace',
  'MARKETPLACE',
  '{"sections":[{"key":"hero","enabled":true,"order":10},{"key":"trust","enabled":true,"order":20},{"key":"popularCategories","enabled":true,"order":30},{"key":"featuredProducts","enabled":true,"order":40},{"key":"promotions","enabled":true,"order":50},{"key":"topVendors","enabled":true,"order":60},{"key":"announcements","enabled":true,"order":70}],"hero":{"eyebrow":"MEGA DEALS","heading":"Big Deals. Bigger Savings.","description":"Shop top products from trusted vendors and save more today.","ctaText":"Shop Now","ctaUrl":"/products","image":"/images/marketplace-hero-purple.jpg"}}'::jsonb,
  false,
  false,
  false,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("name") DO NOTHING;
