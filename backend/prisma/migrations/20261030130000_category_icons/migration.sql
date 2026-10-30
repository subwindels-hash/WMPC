-- Optional administrator-selected emoji; NULL keeps the existing automatic icon.
ALTER TABLE "product_categories" ADD COLUMN IF NOT EXISTS "icon" TEXT;
