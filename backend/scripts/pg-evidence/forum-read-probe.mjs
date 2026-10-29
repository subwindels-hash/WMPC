#!/usr/bin/env node
// ============================================================
// WMPC — Forum / Community discussions read-posture probe (module 31)
//
// Proves the forum + paid-community discussion read posture against real PG:
//   1. Public forum categories/topics/posts are marketplace data:
//      platform context (SUPER_ADMIN GUC) sees every tenant's rows;
//      a NULL GUC returns zero rows.
//   2. SQL-level community tenant visibility only. This historical probe
//      does NOT establish HTTP access: communityAccess.service now enforces
//      publication, membership, ban and paid-order gates before reads.
//      See tests/assistantReleaseSecurityDb.test.ts for actual HTTP proof.
//   3. FORCE simulation on forum_categories / forum_topics /
//      forum_posts / community_members / community_posts.
// ============================================================

import pg from 'pg';

const appUrl = process.env.DATABASE_URL;
const adminUrl = process.env.PG_ADMIN_URL;
if (!appUrl || !adminUrl) {
  console.error('DATABASE_URL and PG_ADMIN_URL are required');
  process.exit(1);
}

const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
const app = new pg.Client({ connectionString: appUrl });
await app.connect();

const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

await admin.query(`
  INSERT INTO roles (id, name, created_at, updated_at)
  VALUES (1, 'VENDOR', now(), now())
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('roles seed skipped:', e.message.slice(0, 80)));
await admin.query(`
  INSERT INTO users (id, email, password_hash, first_name, last_name, role_id,
    account_status, email_verified, two_factor_enabled, created_at, updated_at, tenant_id)
  VALUES
    (9101, 'wallet-t1@example.com', 'x', 'W', 'One', 1, 'ACTIVE', true, false, now(), now(), 1),
    (9102, 'wallet-t2@example.com', 'x', 'W', 'Two', 1, 'ACTIVE', true, false, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('users seed skipped:', e.message.slice(0, 80)));

await admin.query(`
  DELETE FROM community_posts WHERE id IN (9421, 9422);
  DELETE FROM community_members WHERE id IN (9411, 9412);
  DELETE FROM forum_posts WHERE id IN (9391, 9392);
  DELETE FROM forum_topics WHERE id IN (9381, 9382);
  DELETE FROM forum_categories WHERE id IN (9371, 9372);
  DELETE FROM products WHERE id IN (9401, 9402);
`);

await admin.query(`
  INSERT INTO forum_categories (id, name, slug, description, sort_order, created_at, updated_at, tenant_id)
  VALUES (9371, 'M31 Cat T1', 'm31-cat-t1', 't1', 0, now(), now(), 1),
         (9372, 'M31 Cat T2', 'm31-cat-t2', 't2', 1, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('categories seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO forum_topics (id, category_id, author_id, title, slug, body, view_count, reply_count, is_pinned, is_locked, created_at, updated_at, tenant_id)
  VALUES (9381, 9371, 9101, 'M31 Topic T1', 'm31-topic-t1', 'hello t1', 0, 0, false, false, now(), now(), 1),
         (9382, 9372, 9102, 'M31 Topic T2', 'm31-topic-t2', 'hello t2', 0, 0, false, false, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('topics seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO forum_posts (id, topic_id, author_id, body, created_at, updated_at, tenant_id)
  VALUES (9391, 9381, 9101, 'reply t1', now(), now(), 1),
         (9392, 9382, 9102, 'reply t2', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('posts seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES (9401, 9101, 'M31 Community T1', 'm31-community-t1', 0, 'NGN', 'ACTIVE', 0, '{}', 0, 0, 0, now(), now(), 'COMMUNITY', 1),
         (9402, 9102, 'M31 Community T2', 'm31-community-t2', 0, 'NGN', 'ACTIVE', 0, '{}', 0, 0, 0, now(), now(), 'COMMUNITY', 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('products seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO community_members (id, product_id, user_id, role, joined_at, is_banned, tenant_id)
  VALUES (9411, 9401, 9101, 'OWNER', now(), false, 1),
         (9412, 9402, 9102, 'OWNER', now(), false, 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('members seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO community_posts (id, product_id, author_id, title, body, is_pinned, is_locked, likes, created_at, updated_at, tenant_id)
  VALUES (9421, 9401, 9101, 't1', 'community hello t1', false, false, 0, now(), now(), 1),
         (9422, 9402, 9102, 't2', 'community hello t2', false, false, 0, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('community posts seed skipped:', e.message.slice(0, 90)));

async function asRole(statements, gucs = {}) {
  await app.query('BEGIN');
  await app.query('SET LOCAL ROLE "wmpc_runtime"');
  for (const [k, v] of Object.entries(gucs)) await app.query(`SET LOCAL ${k} = '${v}'`);
  const out = [];
  try {
    for (const st of statements) out.push(await app.query(st));
    await app.query('COMMIT');
    return out;
  } catch (e) {
    await app.query('ROLLBACK').catch(() => {});
    throw e;
  }
}

const cats = `SELECT id FROM forum_categories WHERE id IN (9371, 9372) ORDER BY id`;
const topics = `SELECT id FROM forum_topics WHERE id IN (9381, 9382) ORDER BY id`;
const posts = `SELECT id FROM forum_posts WHERE id IN (9391, 9392) ORDER BY id`;
const ownTopic = `SELECT id FROM forum_topics WHERE author_id = 9101 ORDER BY id`;
const members = `SELECT id FROM community_members WHERE id IN (9411, 9412) ORDER BY id`;
const cposts = `SELECT id FROM community_posts WHERE id IN (9421, 9422) ORDER BY id`;

let r = await asRole([ownTopic], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN forum topics', r[0].rows.length === 1, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([cats, topics, posts]);
record('NULL-GUC read sees NO forum rows (guardrail — public listings must use the platform context)',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0,
  `cats=${r[0].rows.length} topics=${r[1].rows.length} posts=${r[2].rows.length}`);

r = await asRole([cats, topics, posts, members, cposts], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' forum + community discussion rows (mall)',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2 && r[4].rows.length === 2,
  `cats=${r[0].rows.length} topics=${r[1].rows.length} posts=${r[2].rows.length} members=${r[3].rows.length} cposts=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE forum_categories FORCE ROW LEVEL SECURITY;
  ALTER TABLE forum_topics FORCE ROW LEVEL SECURITY;
  ALTER TABLE forum_posts FORCE ROW LEVEL SECURITY;
  ALTER TABLE community_members FORCE ROW LEVEL SECURITY;
  ALTER TABLE community_posts FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownTopic], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN forum topics', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

r = await asRole([cats, topics, posts, members, cposts], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' forum + community discussion rows',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2 && r[4].rows.length === 2,
  `cats=${r[0].rows.length} topics=${r[1].rows.length} posts=${r[2].rows.length} members=${r[3].rows.length} cposts=${r[4].rows.length}`);

r = await asRole([`SELECT id FROM forum_topics WHERE author_id = 9101`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 forum topics under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([cats, topics, posts, members, cposts]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0 && r[3].rows.length === 0 && r[4].rows.length === 0,
  `cats=${r[0].rows.length} topics=${r[1].rows.length} posts=${r[2].rows.length} members=${r[3].rows.length} cposts=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE forum_categories NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE forum_topics NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE forum_posts NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE community_members NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE community_posts NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`FORUM READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
