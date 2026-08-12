#!/usr/bin/env node
// ============================================================
// WMPC — Blog / CMS / Page Builder read-posture probe (module 32)
//
// Proves the blog + page-builder + CMS read posture against real PG:
//   1. Public blog categories/posts are marketplace data: platform
//      context sees every tenant's rows; a NULL GUC returns zero.
//   2. Published pages + landing pages + FAQ are public CMS surfaces.
//   3. FORCE simulation on blog_categories / blog_posts / pages /
//      page_blocks / landing_pages / faq_items.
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
  DELETE FROM page_blocks WHERE id IN (9461, 9462);
  DELETE FROM pages WHERE id IN (9451, 9452);
  DELETE FROM blog_posts WHERE id IN (9441, 9442);
  DELETE FROM blog_categories WHERE id IN (9431, 9432);
  DELETE FROM landing_pages WHERE id IN (9471, 9472);
  DELETE FROM faq_items WHERE id IN (9481, 9482);
`);

await admin.query(`
  INSERT INTO blog_categories (id, name, slug, created_at, tenant_id)
  VALUES (9431, 'M32 Cat T1', 'm32-cat-t1', now(), 1),
         (9432, 'M32 Cat T2', 'm32-cat-t2', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('blog categories seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO blog_posts (id, author_id, category_id, title, slug, body, tags, status, is_featured, views, created_at, updated_at, tenant_id)
  VALUES (9441, 9101, 9431, 'M32 Post T1', 'm32-post-t1', 'hello t1', '{}', 'PUBLISHED', false, 0, now(), now(), 1),
         (9442, 9102, 9432, 'M32 Post T2', 'm32-post-t2', 'hello t2', '{}', 'PUBLISHED', false, 0, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('blog posts seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO pages (id, slug, title, status, template, created_by, created_at, updated_at, tenant_id)
  VALUES (9451, 'm32-page-t1', 'M32 Page T1', 'PUBLISHED', 'DEFAULT', 9101, now(), now(), 1),
         (9452, 'm32-page-t2', 'M32 Page T2', 'PUBLISHED', 'DEFAULT', 9102, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('pages seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO page_blocks (id, page_id, type, config, position, tenant_id)
  VALUES (9461, 9451, 'TEXT', '{}', 0, 1),
         (9462, 9452, 'TEXT', '{}', 0, 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('page blocks seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO landing_pages (id, slug, title, blocks, template, status, created_at, updated_at, tenant_id)
  VALUES (9471, 'm32-land-t1', 'M32 Land T1', '[]', 'DEFAULT', 'PUBLISHED', now(), now(), 1),
         (9472, 'm32-land-t2', 'M32 Land T2', '[]', 'DEFAULT', 'PUBLISHED', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('landing pages seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO faq_items (id, question, answer, category, "order", is_published, created_at, tenant_id)
  VALUES (9481, 'M32 Q T1', 'A1', 'general', 0, true, now(), 1),
         (9482, 'M32 Q T2', 'A2', 'general', 1, true, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('faq seed skipped:', e.message.slice(0, 90)));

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

const cats = `SELECT id FROM blog_categories WHERE id IN (9431, 9432) ORDER BY id`;
const posts = `SELECT id FROM blog_posts WHERE id IN (9441, 9442) ORDER BY id`;
const ownPost = `SELECT id FROM blog_posts WHERE author_id = 9101 ORDER BY id`;
const pages = `SELECT id FROM pages WHERE id IN (9451, 9452) ORDER BY id`;
const lands = `SELECT id FROM landing_pages WHERE id IN (9471, 9472) ORDER BY id`;
const faqs = `SELECT id FROM faq_items WHERE id IN (9481, 9482) ORDER BY id`;

let r = await asRole([ownPost], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN blog posts', r[0].rows.length === 1, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([cats, posts, pages]);
record('NULL-GUC read sees NO blog/page rows (guardrail — public listings must use the platform context)',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0,
  `cats=${r[0].rows.length} posts=${r[1].rows.length} pages=${r[2].rows.length}`);

r = await asRole([cats, posts, pages, lands, faqs], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' blog + pages + landing + FAQ (mall CMS)',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2 && r[4].rows.length === 2,
  `cats=${r[0].rows.length} posts=${r[1].rows.length} pages=${r[2].rows.length} lands=${r[3].rows.length} faqs=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE blog_categories FORCE ROW LEVEL SECURITY;
  ALTER TABLE blog_posts FORCE ROW LEVEL SECURITY;
  ALTER TABLE pages FORCE ROW LEVEL SECURITY;
  ALTER TABLE page_blocks FORCE ROW LEVEL SECURITY;
  ALTER TABLE landing_pages FORCE ROW LEVEL SECURITY;
  ALTER TABLE faq_items FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownPost], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN blog posts', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

r = await asRole([cats, posts, pages, lands, faqs], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' blog + pages + landing + FAQ',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2 && r[4].rows.length === 2,
  `cats=${r[0].rows.length} posts=${r[1].rows.length} pages=${r[2].rows.length} lands=${r[3].rows.length} faqs=${r[4].rows.length}`);

r = await asRole([`SELECT id FROM blog_posts WHERE author_id = 9101`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 blog posts under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([cats, posts, pages, lands, faqs]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0 && r[3].rows.length === 0 && r[4].rows.length === 0,
  `cats=${r[0].rows.length} posts=${r[1].rows.length} pages=${r[2].rows.length} lands=${r[3].rows.length} faqs=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE blog_categories NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE blog_posts NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE pages NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE page_blocks NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE landing_pages NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE faq_items NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`BLOG/CMS READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
