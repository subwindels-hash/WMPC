-- Aggregate observations only. Never backfill a past day from current entitlement rows.
CREATE TABLE license_daily_observations (
 tenant_id integer NOT NULL REFERENCES tenants(id), seller_id integer NOT NULL REFERENCES users(id),
 product_id integer NOT NULL REFERENCES products(id), day date NOT NULL,
 observed_at timestamptz(3) NOT NULL, units integer NOT NULL CHECK(units>=0),
 holders integer NOT NULL CHECK(holders BETWEEN 0 AND units), usable integer NOT NULL CHECK(usable BETWEEN 0 AND units),
 active integer CHECK(active BETWEEN 0 AND usable), reporting integer CHECK(reporting BETWEEN 0 AND active),
 current_release text, adopted integer CHECK(adopted BETWEEN 0 AND reporting),
 PRIMARY KEY(tenant_id,product_id,day),
 CHECK(day=(observed_at AT TIME ZONE 'UTC')::date),
 CHECK(holders>=5 OR num_nonnulls(active,reporting,current_release,adopted)=0)
);
ALTER TABLE license_daily_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE license_daily_observations FORCE ROW LEVEL SECURITY;
CREATE POLICY license_tenant ON license_daily_observations USING(tenant_id=nullif(current_setting('app.tenant_id',true),'')::int);
GRANT SELECT,INSERT ON license_daily_observations TO wmpc_runtime;
CREATE TRIGGER immutable_observation BEFORE UPDATE OR DELETE ON license_daily_observations FOR EACH ROW EXECUTE FUNCTION license_guard_history();
CREATE INDEX support_cycle_cohorts ON license_support_cycles(tenant_id,license_id,coverage_end,notified_at DESC);
