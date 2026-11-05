import pg from '/home/user/WMPC/backend/node_modules/pg/lib/index.js';
const db = process.argv[2];
const c = new pg.Client({ connectionString: `postgresql://postgres@127.0.0.1:5433/${db}` }); await c.connect();
const r = await c.query(`SELECT
 (SELECT count(*)::int FROM refresh_tokens WHERE is_revoked=false AND token_hash !~ '^[0-9a-f]{64}$') legacy_live,
 (SELECT count(*)::int FROM refresh_tokens WHERE token_hash ~ '^[0-9a-f]{64}$') digest_rows,
 (SELECT count(*)::int FROM refresh_tokens WHERE token_hash ~ '^[0-9a-f]{64}$' AND is_revoked) digest_revoked,
 (SELECT md5(coalesce(string_agg(id::text||':'||token_hash||':'||is_revoked::text, ',' ORDER BY id),'')) FROM refresh_tokens WHERE token_hash ~ '^[0-9a-f]{64}$') digest_fp,
 (SELECT count(*)::int FROM _prisma_migrations) migrations,
 (SELECT left(checksum,12) FROM _prisma_migrations WHERE migration_name='20261105100000_refresh_token_sha256_lookup') refresh_ck`);
console.log(JSON.stringify(r.rows[0])); await c.end();
