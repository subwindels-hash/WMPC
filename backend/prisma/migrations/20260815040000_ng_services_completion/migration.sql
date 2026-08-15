-- ============================================================
-- Nigerian services completion (session 35)
-- Flight search & multi-airline booking + virtual-number lifecycle
-- + international airtime. Additive enum values, three new
-- tenant-bound tables (RLS), and lifecycle columns on
-- nigerian_service_orders. Idempotent & reversible
-- (rollback: scripts/ng-services-completion-rollback.sql).
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'NigerianServiceType' AND e.enumlabel = 'INTERNATIONAL_AIRTIME') THEN
    ALTER TYPE "NigerianServiceType" ADD VALUE 'INTERNATIONAL_AIRTIME';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'ServiceProvider' AND e.enumlabel = 'RELOADLY') THEN
    ALTER TYPE "ServiceProvider" ADD VALUE 'RELOADLY';
  END IF;
END $$;

ALTER TABLE "nigerian_service_orders" ADD COLUMN IF NOT EXISTS "resource_expires_at" TIMESTAMP(3);
ALTER TABLE "nigerian_service_orders" ADD COLUMN IF NOT EXISTS "resource_suspended_at" TIMESTAMP(3);
ALTER TABLE "nigerian_service_orders" ADD COLUMN IF NOT EXISTS "resource_assigned_to" JSONB;
ALTER TABLE "nigerian_service_orders" ADD COLUMN IF NOT EXISTS "renewal_count" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "flight_airlines" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "country_code" TEXT NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "flight_airlines_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_airlines_code_key" ON "flight_airlines" ("code");
CREATE INDEX IF NOT EXISTS "flight_airlines_tenant_id_idx" ON "flight_airlines" ("tenant_id");

CREATE TABLE IF NOT EXISTS "flight_routes" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "airline_id" INTEGER NOT NULL,
  "origin" TEXT NOT NULL,
  "destination" TEXT NOT NULL,
  "flight_number_prefix" TEXT NOT NULL,
  "departure_times" JSONB NOT NULL DEFAULT '[]',
  "base_price" DECIMAL(12,2) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "flight_routes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_routes_airline_id_origin_destination_key" ON "flight_routes" ("airline_id", "origin", "destination");
CREATE INDEX IF NOT EXISTS "flight_routes_tenant_id_idx" ON "flight_routes" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_routes_origin_destination_is_active_idx" ON "flight_routes" ("origin", "destination", "is_active");

CREATE TABLE IF NOT EXISTS "flight_bookings" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "service_order_id" INTEGER,
  "airline_id" INTEGER NOT NULL,
  "flight_number" TEXT NOT NULL,
  "origin" TEXT NOT NULL,
  "destination" TEXT NOT NULL,
  "depart_at" TIMESTAMP(3) NOT NULL,
  "arrive_at" TIMESTAMP(3) NOT NULL,
  "cabin" TEXT NOT NULL DEFAULT 'ECONOMY',
  "price" DECIMAL(12,2) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "passengers" JSONB NOT NULL DEFAULT '[]',
  "pnr" TEXT,
  "ticket_number" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "flight_bookings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "flight_bookings_pnr_key" ON "flight_bookings" ("pnr");
CREATE UNIQUE INDEX IF NOT EXISTS "flight_bookings_ticket_number_key" ON "flight_bookings" ("ticket_number");
CREATE INDEX IF NOT EXISTS "flight_bookings_tenant_id_idx" ON "flight_bookings" ("tenant_id");
CREATE INDEX IF NOT EXISTS "flight_bookings_user_id_status_idx" ON "flight_bookings" ("user_id", "status");
CREATE INDEX IF NOT EXISTS "flight_bookings_depart_at_idx" ON "flight_bookings" ("depart_at");


ALTER TABLE "flight_airlines" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "flight_airlines" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "flight_routes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "flight_routes" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "flight_bookings" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "flight_bookings" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );


-- Airline partners + route network (deterministic sandbox inventory)

INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('APK', 'Air Peace', 'NG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('ARIK', 'Arik Air', 'NG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('DAN', 'Dana Air', 'NG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('IBOM', 'Ibom Air', 'NG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('MAX', 'Max Air', 'NG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('VJ', 'ValueJet', 'NG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('GFA', 'Green Africa Airways', 'NG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('UNK', 'United Nigeria Airlines', 'NG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('OVL', 'Overland Airways', 'NG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('AZM', 'Azman Air', 'NG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('RAN', 'Rano Air', 'NG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('NGE', 'NG Eagle', 'NG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('AER', 'Aero Contractors', 'NG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('ETD', 'Ethiopian Airlines', 'ET', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('EKR', 'Emirates', 'AE', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('QTR', 'Qatar Airways', 'QA', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('BAW', 'British Airways', 'GB', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('KLM', 'KLM Royal Dutch Airlines', 'NL', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('THY', 'Turkish Airlines', 'TR', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('MSR', 'EgyptAir', 'EG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('KQA', 'Kenya Airways', 'KE', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('AFR', 'Air France', 'FR', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('DLH', 'Lufthansa', 'DE', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('DAL', 'Delta Air Lines', 'US', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('UAL', 'United Airlines', 'US', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('VIR', 'Virgin Atlantic', 'GB', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('RWD', 'RwandAir', 'RW', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('SAA', 'South African Airways', 'ZA', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('ASK', 'ASKY Airlines', 'TG', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('RAM', 'Royal Air Maroc', 'MA', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;
INSERT INTO flight_airlines (code, name, country_code, is_active, created_at, updated_at)
VALUES ('ACA', 'Air Canada', 'CA', TRUE, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;

INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'ABV', 'AP', '["07:15","12:40","18:05"]'::jsonb, 78000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'APK'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'ABV', 'LOS', 'AP', '["09:10","15:30","21:00"]'::jsonb, 78000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'APK'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'PHC', 'AP', '["08:00","16:45"]'::jsonb, 62000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'APK'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'KAN', 'AP', '["06:30","13:20"]'::jsonb, 98000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'APK'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'ENU', 'AP', '["10:15","17:50"]'::jsonb, 69000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'APK'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'ABV', 'DJ', '["08:45","19:15"]'::jsonb, 71000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'DAN'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'PHC', 'DJ', '["07:40","14:10"]'::jsonb, 58000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'DAN'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'ABV', 'QI', '["07:00","11:20","16:30"]'::jsonb, 74000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'IBOM'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'ENU', 'QI', '["13:05"]'::jsonb, 66000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'IBOM'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'KAN', 'VM', '["09:30","20:10"]'::jsonb, 94000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'MAX'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'ABV', 'Q9', '["08:20","17:35"]'::jsonb, 70000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'GFA'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'ABV', 'PHC', 'UN', '["10:40"]'::jsonb, 88000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'UNK'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'ABV', 'W3', '["11:05","20:25"]'::jsonb, 76000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'ARIK'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'KAN', 'ABV', 'AZ', '["12:10"]'::jsonb, 83000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'AZM'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'PHC', 'AJ', '["15:20"]'::jsonb, 61000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'AER'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'ADD', 'ET', '["09:00","23:50"]'::jsonb, 520000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'ETD'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'DXB', 'EK', '["10:30","20:00"]'::jsonb, 890000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'EKR'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'DOH', 'QR', '["08:15","21:40"]'::jsonb, 810000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'QTR'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'LHR', 'BA', '["23:00"]'::jsonb, 1150000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'BAW'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'AMS', 'KL', '["22:45"]'::jsonb, 1020000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'KLM'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'IST', 'TK', '["02:10","14:00"]'::jsonb, 940000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'THY'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'CAI', 'MS', '["06:40"]'::jsonb, 610000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'MSR'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'NBO', 'KQ', '["05:50","12:30"]'::jsonb, 480000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'KQA'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'CDG', 'AF', '["23:10"]'::jsonb, 1080000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'AFR'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'FRA', 'LH', '["22:55"]'::jsonb, 1010000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'DLH'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'JFK', 'DL', '["21:30"]'::jsonb, 1380000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'DAL'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'LHR', 'VS', '["10:05"]'::jsonb, 1120000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'VIR'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'KGL', 'WB', '["11:50"]'::jsonb, 430000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'RWD'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'JNB', 'SA', '["19:20"]'::jsonb, 590000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'SAA'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'LFW', 'KP', '["07:55"]'::jsonb, 360000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'ASK'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'LOS', 'CMN', 'AT', '["05:30"]'::jsonb, 520000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'RAM'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'ABV', 'ADD', 'ET', '["13:40"]'::jsonb, 540000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'ETD'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'ABV', 'DXB', 'EK', '["15:25"]'::jsonb, 910000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'EKR'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'ABV', 'IST', 'TK', '["04:20"]'::jsonb, 960000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'THY'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;
INSERT INTO flight_routes (airline_id, origin, destination, flight_number_prefix, departure_times, base_price, currency, is_active, created_at, updated_at)
SELECT id, 'ABV', 'NBO', 'KQ', '["09:15"]'::jsonb, 495000, 'NGN', TRUE, NOW(), NOW()
FROM flight_airlines WHERE code = 'KQA'
ON CONFLICT (airline_id, origin, destination) DO NOTHING;

