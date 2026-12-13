-- The immutable ISSUE change is the first ownership event, not a second
-- copy of the purchase. The unique (tenant, unit, sequence) and ISSUE checks
-- enforce one initial interval. No later holder is legal in this release.
-- Run as the caller: the view owner must never bypass managed-unit RLS.
CREATE VIEW license_ownership_history WITH (security_invoker=true) AS
 SELECT c.tenant_id,c.license_id,c.sequence AS epoch,c.id AS source_change_id,
        c.kind AS cause,c.created_at AS recorded_at,k.purchased_at AS effective_from,
        NULL::timestamptz AS effective_until,NULL::integer AS predecessor_epoch,
        'USER'::text AS holder_type,k.assigned_to_user_id AS holder_id,
        l.customer_id AS payer_id,l.id AS line_id,l.order_id,k.unit_ordinal
 FROM license_changes c
 JOIN license_keys k ON k.tenant_id=c.tenant_id AND k.id=c.license_id
 JOIN license_lines l ON l.tenant_id=k.tenant_id AND l.id=k.base_line_id
    AND l.digital_product_id=k.digital_product_id AND l.seller_id=k.seller_id
 WHERE c.sequence=1 AND c.kind='ISSUE' AND k.assigned_to_user_id=l.customer_id
    AND k.unit_ordinal BETWEEN 1 AND l.units AND k.purchased_at IS NOT NULL;
GRANT SELECT ON license_ownership_history TO wmpc_runtime;

-- Every existing binding and delivery predates transfers and therefore
-- belongs to epoch 1. FKs validate the corresponding immutable issue fact.
ALTER TABLE license_activations ADD COLUMN ownership_epoch integer NOT NULL DEFAULT 1 CHECK (ownership_epoch=1),
 ADD CONSTRAINT activation_owner_epoch FOREIGN KEY (tenant_id,license_id,ownership_epoch)
 REFERENCES license_changes(tenant_id,license_id,sequence);
ALTER TABLE product_download_records ADD COLUMN ownership_epoch integer NOT NULL DEFAULT 1 CHECK (ownership_epoch=1),
 ADD CONSTRAINT delivery_owner_epoch FOREIGN KEY (tenant_id,license_id,ownership_epoch)
 REFERENCES license_changes(tenant_id,license_id,sequence);
-- Pre-migration and non-unit receipts have no unit reference. Never infer
-- one from resource_id: it may identify a ticket, version, draft or grant.
ALTER TABLE license_requests ADD COLUMN license_id integer, ADD COLUMN ownership_epoch integer,
 ADD CONSTRAINT request_owner_shape CHECK ((license_id IS NULL AND ownership_epoch IS NULL) OR
   (license_id IS NOT NULL AND ownership_epoch IS NOT NULL AND ownership_epoch=1)),
 ADD CONSTRAINT request_owner_epoch FOREIGN KEY (tenant_id,license_id,ownership_epoch)
 REFERENCES license_changes(tenant_id,license_id,sequence);
