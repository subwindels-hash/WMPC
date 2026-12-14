-- Disposable test fixture only, outside Prisma history. The launcher owns a
-- private PostgreSQL cluster; even the parent indexes die with that cluster.
DO $$ BEGIN
  IF current_database() <> 'wmpc_license_sandbox' OR current_setting('app.registry_lab', true) IS DISTINCT FROM 'disposable' THEN
    RAISE EXCEPTION 'Not the registry lab';
  END IF;
END $$;
CREATE SCHEMA registry_lab;
CREATE UNIQUE INDEX lab_user_key ON public.users(tenant_id,id);
CREATE UNIQUE INDEX lab_org_key ON public.organizations(tenant_id,id);
CREATE UNIQUE INDEX lab_product_key ON public.products(tenant_id,id);

CREATE TABLE registry_lab.apps (
  tenant_id integer NOT NULL REFERENCES public.tenants(id),
  id uuid NOT NULL,
  slug text NOT NULL CHECK (slug ~ '^[a-z][a-z0-9-]{2,23}$'),
  environment text NOT NULL DEFAULT 'SANDBOX' CHECK (environment='SANDBOX'),
  owner_id integer,
  org_id integer,
  product_id integer NOT NULL,
  seq integer NOT NULL DEFAULT 1 CHECK (seq>0),
  PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,slug),
  CHECK (num_nonnulls(owner_id,org_id)=1),
  FOREIGN KEY(tenant_id,owner_id) REFERENCES public.users(tenant_id,id),
  FOREIGN KEY(tenant_id,org_id) REFERENCES public.organizations(tenant_id,id),
  FOREIGN KEY(tenant_id,product_id) REFERENCES public.products(tenant_id,id)
);
CREATE TABLE registry_lab.revisions (
  tenant_id integer NOT NULL,
  app_id uuid NOT NULL,
  revision integer NOT NULL CHECK(revision>0),
  author_id integer NOT NULL,
  representative_id integer NOT NULL,
  member_id integer,
  seller_id integer NOT NULL,
  sdk text NOT NULL CHECK(sdk IN ('typescript','python','php','java','dotnet')),
  digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
  PRIMARY KEY(tenant_id,app_id,revision),
  FOREIGN KEY(tenant_id,app_id) REFERENCES registry_lab.apps(tenant_id,id),
  FOREIGN KEY(tenant_id,author_id) REFERENCES public.users(tenant_id,id),
  FOREIGN KEY(tenant_id,representative_id) REFERENCES public.users(tenant_id,id),
  FOREIGN KEY(tenant_id,seller_id) REFERENCES public.users(tenant_id,id),
  CHECK(seller_id<>representative_id)
);
CREATE TABLE registry_lab.events (
  tenant_id integer NOT NULL,
  app_id uuid NOT NULL,
  seq integer NOT NULL CHECK(seq>0),
  revision integer NOT NULL,
  actor_id integer NOT NULL,
  action text NOT NULL,
  state text NOT NULL,
  token uuid NOT NULL,
  request_digest text NOT NULL CHECK(request_digest ~ '^[a-f0-9]{64}$'),
  run_id uuid,
  profile text,
  passed_checks integer,
  worker_closed boolean,
  recorded_at timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant_id,app_id,seq),
  UNIQUE(tenant_id,actor_id,action,token),
  FOREIGN KEY(tenant_id,actor_id) REFERENCES public.users(tenant_id,id),
  FOREIGN KEY(tenant_id,app_id,revision) REFERENCES registry_lab.revisions(tenant_id,app_id,revision),
  CHECK (CASE WHEN action='ATTEST' THEN
    profile IS NOT NULL AND profile IN ('LOCAL_HTTPS','MODELED') AND passed_checks IS NOT DISTINCT FROM 9 AND worker_closed IS TRUE
    ELSE num_nonnulls(profile,passed_checks,worker_closed)=0 END),
  CHECK ((action='REGISTER')=(seq=1)),
  CHECK ((action IN ('ATTEST','SUBMIT','APPROVE'))=(run_id IS NOT NULL)),
  CHECK ((action IN ('REGISTER','EDIT','RETURN','WITHDRAW','REOPEN') AND state='DRAFT') OR
    (action,state) IN (('CONSENT','CONSENTED'),('ATTEST','READY'),('SUBMIT','SUBMITTED'),
                       ('APPROVE','APPROVED'),('SUSPEND','SUSPENDED'),('REVOKE','REVOKED')))
);
CREATE UNIQUE INDEX one_attestation ON registry_lab.events(tenant_id,run_id) WHERE action='ATTEST';
CREATE UNIQUE INDEX one_decision ON registry_lab.events(tenant_id,app_id,revision) WHERE action IN ('APPROVE','RETURN');
ALTER TABLE registry_lab.apps ADD FOREIGN KEY(tenant_id,id,seq)
  REFERENCES registry_lab.events(tenant_id,app_id,seq) DEFERRABLE INITIALLY DEFERRED;

-- Each write advances the root by one. State and version are read from the
-- pointed-to event, never from an independently mutable status column.
CREATE FUNCTION registry_lab.advance() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous registry_lab.events%ROWTYPE;
BEGIN
  IF NEW.seq=1 THEN
    IF NEW.revision<>1 THEN RAISE EXCEPTION 'Invalid first revision'; END IF;
  ELSE
    SELECT e.* INTO STRICT previous FROM registry_lab.apps a JOIN registry_lab.events e
      ON (e.tenant_id,e.app_id,e.seq)=(a.tenant_id,a.id,a.seq)
      WHERE (a.tenant_id,a.id,a.seq)=(NEW.tenant_id,NEW.app_id,NEW.seq-1) FOR UPDATE OF a;
    IF previous.state='REVOKED' OR NEW.revision<>previous.revision+(NEW.state='DRAFT')::integer
       OR (previous.state='SUSPENDED' AND NEW.action NOT IN ('REOPEN','REVOKE'))
       OR (NEW.action IN ('SUBMIT','APPROVE') AND NEW.run_id IS DISTINCT FROM previous.run_id)
       OR (NEW.action NOT IN ('SUSPEND','REVOKE','EDIT') AND (previous.state,NEW.action) NOT IN
           (('DRAFT','CONSENT'),('CONSENTED','ATTEST'),('READY','SUBMIT'),('SUBMITTED','APPROVE'),
            ('SUBMITTED','RETURN'),('SUBMITTED','WITHDRAW'),('SUSPENDED','REOPEN')))
       OR (NEW.action='EDIT' AND previous.state='SUBMITTED') THEN
      RAISE EXCEPTION 'Invalid registry transition';
    END IF;
    UPDATE registry_lab.apps SET seq=NEW.seq WHERE tenant_id=NEW.tenant_id AND id=NEW.app_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER advance BEFORE INSERT ON registry_lab.events FOR EACH ROW EXECUTE FUNCTION registry_lab.advance();
CREATE FUNCTION registry_lab.check_head() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM registry_lab.apps a WHERE a.tenant_id=NEW.tenant_id AND a.id=NEW.id AND a.seq=
       (SELECT max(seq) FROM registry_lab.events WHERE tenant_id=a.tenant_id AND app_id=a.id)) THEN
    RAISE EXCEPTION 'Invalid registry head';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER valid_head AFTER INSERT OR UPDATE ON registry_lab.apps
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION registry_lab.check_head();

-- A failed edit cannot leave a stranded successor blocking the next revision.
CREATE FUNCTION registry_lab.check_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT FROM registry_lab.apps a JOIN registry_lab.events e
      ON (a.tenant_id,a.id)=(e.tenant_id,e.app_id)
    WHERE (a.tenant_id,a.id,e.revision)=(NEW.tenant_id,NEW.app_id,NEW.revision)
      AND e.state='DRAFT' AND e.actor_id=NEW.author_id
      AND ((a.org_id IS NOT NULL AND NEW.member_id IS NOT NULL)
           OR (a.owner_id=NEW.representative_id AND NEW.member_id IS NULL))
  ) THEN RAISE EXCEPTION 'Unbound revision'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER bound_revision AFTER INSERT ON registry_lab.revisions
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION registry_lab.check_revision();

GRANT USAGE ON SCHEMA registry_lab TO wmpc_runtime;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['apps','revisions','events'] LOOP
    EXECUTE format('ALTER TABLE registry_lab.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE registry_lab.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE POLICY scoped ON registry_lab.%I USING (tenant_id=nullif(current_setting(''app.tenant_id'',true),'''')::integer) WITH CHECK (tenant_id=nullif(current_setting(''app.tenant_id'',true),'''')::integer)',t);
    EXECUTE format('REVOKE ALL ON registry_lab.%I FROM wmpc_runtime',t);
    EXECUTE format('GRANT SELECT,INSERT ON registry_lab.%I TO wmpc_runtime',t);
  END LOOP;
END $$;
GRANT UPDATE(seq) ON registry_lab.apps TO wmpc_runtime;
