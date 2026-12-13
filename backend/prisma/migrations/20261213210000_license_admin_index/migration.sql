-- The staff queue spans sellers, unlike the existing per-product dashboard.
CREATE INDEX managed_staff_page ON license_keys(tenant_id,id DESC) WHERE base_line_id IS NOT NULL;
