-- Closing an unanswered ticket is not evidence that it was resolved. Remember
-- actual resolutions even when CRM or the seller subsequently closes it.
ALTER TABLE support_tickets ADD COLUMN was_resolved boolean NOT NULL DEFAULT false;
CREATE FUNCTION record_case_resolution() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.was_resolved := OLD.was_resolved OR OLD.status='RESOLVED' OR NEW.status='RESOLVED';
  RETURN NEW;
END $$;
CREATE TRIGGER record_resolution BEFORE UPDATE OF status,was_resolved ON support_tickets
  FOR EACH ROW WHEN (NEW.license_id IS NOT NULL) EXECUTE FUNCTION record_case_resolution();

CREATE TABLE support_ratings (
  id serial PRIMARY KEY,
  tenant_id integer NOT NULL,
  ticket_id uuid NOT NULL,
  customer_id integer NOT NULL REFERENCES users(id),
  seller_id integer NOT NULL REFERENCES users(id),
  digital_product_id integer NOT NULL REFERENCES digital_products(id),
  response integer NOT NULL CHECK(response BETWEEN 1 AND 5),
  resolution integer NOT NULL CHECK(resolution BETWEEN 1 AND 5),
  knowledge integer NOT NULL CHECK(knowledge BETWEEN 1 AND 5),
  experience integer NOT NULL CHECK(experience BETWEEN 1 AND 5),
  response_seconds integer CHECK(response_seconds >= 0),
  note text CHECK(length(note) BETWEEN 1 AND 500),
  review text NOT NULL DEFAULT 'NONE' CHECK(review IN ('NONE','PENDING','ACCEPTED','DECLINED','APPEALED','FINAL')),
  reviewer integer REFERENCES users(id),
  revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
  created_at timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  CHECK((review='NONE')=(note IS NULL)),
  CHECK(customer_id<>seller_id),
  UNIQUE(tenant_id,ticket_id),
  FOREIGN KEY(tenant_id,ticket_id) REFERENCES support_tickets(tenant_id,public_id)
);
CREATE INDEX rating_summary ON support_ratings(tenant_id,digital_product_id,seller_id,customer_id);
CREATE INDEX rating_queue ON support_ratings(tenant_id,review,id);
ALTER TABLE support_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_ratings FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON support_ratings USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::integer);
CREATE FUNCTION guard_case_rating() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF EXISTS (SELECT FROM support_tickets t JOIN license_keys k ON k.tenant_id=t.tenant_id AND k.id=t.license_id
      WHERE t.tenant_id=NEW.tenant_id AND t.public_id=NEW.ticket_id AND t.user_id=NEW.customer_id
      AND (t.status='RESOLVED' OR (t.status='CLOSED' AND t.was_resolved))
      AND k.seller_id=NEW.seller_id AND k.assigned_to_user_id=NEW.customer_id AND k.digital_product_id=NEW.digital_product_id
      AND k.status='ASSIGNED' AND k.suspended_by IS NULL AND k.base_line_id IS NOT NULL) THEN RETURN NEW; END IF;
  ELSIF TG_OP='UPDATE' AND NEW.revision=OLD.revision+1 AND
    (NEW.id,NEW.tenant_id,NEW.ticket_id,NEW.customer_id,NEW.seller_id,NEW.digital_product_id,NEW.created_at,NEW.response_seconds)
    IS NOT DISTINCT FROM (OLD.id,OLD.tenant_id,OLD.ticket_id,OLD.customer_id,OLD.seller_id,OLD.digital_product_id,OLD.created_at,OLD.response_seconds) THEN
    IF (NEW.response,NEW.resolution,NEW.knowledge,NEW.experience,NEW.note) IS NOT DISTINCT FROM
       (OLD.response,OLD.resolution,OLD.knowledge,OLD.experience,OLD.note) OR clock_timestamp()<OLD.created_at+interval '48 hours' THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'Invalid support rating' USING ERRCODE='23514';
END $$;
CREATE TRIGGER guard_rating BEFORE INSERT OR UPDATE OR DELETE ON support_ratings FOR EACH ROW EXECUTE FUNCTION guard_case_rating();
