ALTER TABLE ticket_replies ADD CONSTRAINT reply_participant UNIQUE(tenant_id,ticket_id,author_id,id);
CREATE TABLE ticket_attachments (
  id uuid PRIMARY KEY,
  tenant_id integer NOT NULL,
  ticket_id uuid NOT NULL,
  author_id integer NOT NULL REFERENCES users(id),
  reply_id uuid,
  mime_type text NOT NULL CHECK(mime_type IN ('image/png','image/jpeg','image/webp','image/avif')),
  sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),
  size integer NOT NULL CHECK(size BETWEEN 1 AND 5242880),
  scan_state text NOT NULL CHECK(scan_state IN ('CLEAN','TEST_ONLY')),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  FOREIGN KEY(tenant_id,ticket_id) REFERENCES support_tickets(tenant_id,public_id),
  FOREIGN KEY(tenant_id,ticket_id,author_id,reply_id) REFERENCES ticket_replies(tenant_id,ticket_id,author_id,id)
);
CREATE INDEX ticket_files ON ticket_attachments(tenant_id,ticket_id,reply_id);
ALTER TABLE ticket_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_attachments FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON ticket_attachments USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);
CREATE FUNCTION license_ticket_participant() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM support_tickets t JOIN license_keys k ON k.id=t.license_id AND k.tenant_id=t.tenant_id
     JOIN digital_products d ON d.id=k.digital_product_id AND d.tenant_id=t.tenant_id
     JOIN products p ON p.id=d.product_id AND p.tenant_id=t.tenant_id
     WHERE t.tenant_id=NEW.tenant_id AND t.public_id=NEW.ticket_id AND t.status IN ('OPEN','IN_PROGRESS')
       AND (NEW.author_id=t.user_id OR (NEW.author_id=k.seller_id AND p.vendor_id=k.seller_id))) THEN
    RAISE EXCEPTION 'Invalid participant or case' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER reply_author BEFORE INSERT ON ticket_replies FOR EACH ROW EXECUTE FUNCTION license_ticket_participant();
CREATE TRIGGER file_author BEFORE INSERT ON ticket_attachments FOR EACH ROW EXECUTE FUNCTION license_ticket_participant();
CREATE TRIGGER immutable_ticket_file BEFORE UPDATE OF id,tenant_id,ticket_id,author_id,mime_type,sha256,size,scan_state,created_at
  ON ticket_attachments FOR EACH ROW EXECUTE FUNCTION license_guard_history();
CREATE TRIGGER immutable_link BEFORE UPDATE OR DELETE ON ticket_attachments FOR EACH ROW WHEN (OLD.reply_id IS NOT NULL)
  EXECUTE FUNCTION license_guard_history();
