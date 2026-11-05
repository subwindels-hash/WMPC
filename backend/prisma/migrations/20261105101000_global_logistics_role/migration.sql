-- Kept separate from the enum addition: PostgreSQL cannot use a newly added
-- enum value until the transaction that added it has committed.
INSERT INTO "roles" ("name", "description", "created_at", "updated_at")
VALUES ('LOGISTICS_COUNTRY_ADMIN', 'Country-scoped global logistics registry', NOW(), NOW())
ON CONFLICT ("name") DO NOTHING;
