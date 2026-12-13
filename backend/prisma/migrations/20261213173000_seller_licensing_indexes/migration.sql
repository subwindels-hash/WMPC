-- Partial indexes avoid growing the legacy inventory and unrelated audit paths.
CREATE INDEX managed_seller_product_page ON license_keys (tenant_id, seller_id, digital_product_id, id DESC)
  WHERE base_line_id IS NOT NULL;
CREATE INDEX managed_license_event_page ON audit_logs (tenant_id, entity_id, id DESC)
  WHERE entity_type = 'license';
CREATE INDEX managed_release_page ON product_versions (tenant_id, seller_id, digital_product_id, created_at DESC, id DESC);
