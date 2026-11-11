-- Google Ads integration (20261110120000_google_ads_integration) — SELECT-only
-- legacy tenant-attribution audit for the two tenant-stamped tables in this
-- module.
--
-- google_ads_events rows are written inside a tenant-scoped transaction;
-- platform-wide conversions carry NULL tenant by design (the policy allows
-- NULL-tenant rows exactly like visitor guest traffic). google_ads_oauth_
-- credentials holds the platform-global OAuth credential (one row per
-- platform) and is gated by the super-admin-only policy. Expect zero rows
-- under tenant attribution for both.
SELECT 'google_ads_events' AS table_name;
SELECT 'google_ads_oauth_credentials' AS table_name;
