-- Rename the seeded department without changing its ID, slug, children or products.
-- Leave any administrator-customized label untouched.
BEGIN;
SELECT set_config('app.platform_role', 'SUPER_ADMIN', true);
UPDATE "product_categories"
SET "name" = 'More Finds', "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'additional-marketplace-departments'
  AND "name" = 'Additional Marketplace Departments';
COMMIT;
