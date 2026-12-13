-- Null preserves the original signed bytes for releases without a matrix.
ALTER TABLE product_versions ADD COLUMN compatibility jsonb,
  ADD CONSTRAINT compatibility_object CHECK (compatibility IS NULL OR jsonb_typeof(compatibility)='object');
CREATE TRIGGER preserve_compatibility BEFORE UPDATE OF compatibility ON product_versions
  FOR EACH ROW EXECUTE FUNCTION license_guard_history();
