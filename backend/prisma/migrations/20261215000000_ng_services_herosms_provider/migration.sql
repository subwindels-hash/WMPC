-- ============================================================
-- Nigerian services — HeroSMS provider enum value.
-- Additive enum value only (OTP receipt + virtual number
-- activations). Idempotent: the DO block checks pg_enum so a
-- replay against a database that already has the label is a
-- no-op. No table, column or RLS policy changes.
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'ServiceProvider' AND e.enumlabel = 'HEROSMS') THEN
    ALTER TYPE "ServiceProvider" ADD VALUE 'HEROSMS';
  END IF;
END $$;
