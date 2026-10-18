-- Customers, vendors and delivery users choose their country when they register.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "country_code" CHAR(2);
