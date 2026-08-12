#!/usr/bin/env node
// ============================================================
// WMPC — Appointments / Bookings / Courses / Learning
// read-posture probe (module 34)
//
// Proves the learning/booking read posture against real PG:
//   1. Vendor/customer appointments are the owner's OWN data.
//   2. Course chapters are a PUBLIC by-product-id mall preview.
//   3. Enrollments + course progress are the user's OWN data.
//   4. Tutorials / skill assessments / certification assessments
//      / AI-assistant logs are platform catalogs.
//   5. NULL-GUC reads return zero rows (the failure the wrappers
//      prevent). FORCE simulation on appointments / course_chapters
//      / course_enrollments / tutorials / assessments /
//      ai_learning_assistants. Foundation FORCE tables are NEVER
//      NO FORCE'd.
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
  DELETE FROM digital_course_progress WHERE id IN (9651, 9652);
  DELETE FROM digital_access WHERE id IN (9661, 9662);
  DELETE FROM digital_products WHERE id IN (9641, 9642);
  DELETE FROM assessments WHERE id IN (9631, 9632);
  DELETE FROM certification_programs WHERE id IN (9621, 9622);
  DELETE FROM ai_learning_assistants WHERE id IN (9611, 9612);
  DELETE FROM skill_assessments WHERE id IN (9591, 9592);
  DELETE FROM tutorials WHERE id IN (9581, 9582);
  DELETE FROM course_enrollments WHERE id IN (9571, 9572);
  DELETE FROM course_lessons WHERE id IN (9563, 9564);
  DELETE FROM course_chapters WHERE id IN (9561, 9562);
  DELETE FROM appointments WHERE id IN (9551, 9552);
  DELETE FROM products WHERE id IN (9541, 9542, 9543, 9544);
`);

await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES (9541, 9101, 'M34 Book T1', 'm34-book-t1', 5000, 'NGN', 'ACTIVE', 0, '{}', 0, 0, 0, now(), now(), 'BOOKING', 1),
         (9542, 9102, 'M34 Book T2', 'm34-book-t2', 6000, 'NGN', 'ACTIVE', 0, '{}', 0, 0, 0, now(), now(), 'BOOKING', 2),
         (9543, 9101, 'M34 Course T1', 'm34-course-t1', 15000, 'NGN', 'ACTIVE', 0, '{}', 0, 0, 0, now(), now(), 'COURSE', 1),
         (9544, 9102, 'M34 Course T2', 'm34-course-t2', 18000, 'NGN', 'ACTIVE', 0, '{}', 0, 0, 0, now(), now(), 'COURSE', 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('products seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO appointments (id, product_id, vendor_id, customer_id, slot_start, slot_end, timezone, status, reminder_sent, created_at, updated_at, tenant_id)
  VALUES (9551, 9541, 9101, 9101, now() + interval '1 day', now() + interval '1 day 1 hour', 'Africa/Lagos', 'CONFIRMED', false, now(), now(), 1),
         (9552, 9542, 9102, 9102, now() + interval '2 days', now() + interval '2 days 1 hour', 'Africa/Lagos', 'CONFIRMED', false, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('appointments seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO course_chapters (id, product_id, title, position, description, created_at, tenant_id)
  VALUES (9561, 9543, 'M34 Ch T1', 0, 'intro t1', now(), 1),
         (9562, 9544, 'M34 Ch T2', 0, 'intro t2', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('chapters seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO course_enrollments (id, product_id, user_id, progress_pct, completed_lessons, is_completed, enrolled_at, tenant_id)
  VALUES (9571, 9543, 9101, 10, 0, false, now(), 1),
         (9572, 9544, 9102, 20, 0, false, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('enrollments seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO tutorials (id, title, audience, category, content_url, duration_min, is_active, created_at, tenant_id)
  VALUES (9581, 'M34 Tut T1', 'vendor', 'onboarding', 'https://example.com/t1', 12, true, now(), 1),
         (9582, 'M34 Tut T2', 'vendor', 'onboarding', 'https://example.com/t2', 15, true, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('tutorials seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO skill_assessments (id, title, skill, questions, passing_score, attempts, pass_count, is_active, created_at, tenant_id)
  VALUES (9591, 'M34 Skill T1', 'payments', '[]', 70, 0, 0, true, now(), 1),
         (9592, 'M34 Skill T2', 'payments', '[]', 70, 0, 0, true, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('skill assessments seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO ai_learning_assistants (id, user_id, query, response, context, created_at, tenant_id)
  VALUES (9611, 9101, 'how do I enroll?', 'buy then enroll', '{}', now(), 1),
         (9612, 9102, 'where is my course?', 'open chapters', '{}', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('ai assistants seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO certification_programs (id, name, description, modules, passing_score, is_active, created_at, updated_at, tenant_id)
  VALUES (9621, 'm34-prog-t1', 't1 cert', '[]', 70, true, now(), now(), 1),
         (9622, 'm34-prog-t2', 't2 cert', '[]', 70, true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('programs seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO assessments (id, program_id, title, questions, passing_score, duration_min, created_at, tenant_id)
  VALUES (9631, 9621, 'M34 Assess T1', '[]', 70, 60, now(), 1),
         (9632, 9622, 'M34 Assess T2', '[]', 70, 60, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('assessments seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO digital_products (id, product_id, file_url, created_at, updated_at, tenant_id)
  VALUES (9641, 9543, 'https://example.com/c1.zip', now(), now(), 1),
         (9642, 9544, 'https://example.com/c2.zip', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('digital products seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO digital_course_progress (id, user_id, digital_product_id, progress_pct, completed, last_position, updated_at, tenant_id)
  VALUES (9651, 9101, 9641, 25, false, 'lesson-1', now(), 1),
         (9652, 9102, 9642, 40, false, 'lesson-2', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('progress seed skipped:', e.message.slice(0, 90)));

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

const ownAppts = `SELECT id FROM appointments WHERE vendor_id = 9101 ORDER BY id`;
const ownEnroll = `SELECT id FROM course_enrollments WHERE user_id = 9101 ORDER BY id`;
const ownProgress = `SELECT id FROM digital_course_progress WHERE user_id = 9101 ORDER BY id`;
const chapters = `SELECT id FROM course_chapters WHERE id IN (9561, 9562) ORDER BY id`;
const tutorials = `SELECT id FROM tutorials WHERE id IN (9581, 9582) ORDER BY id`;
const skills = `SELECT id FROM skill_assessments WHERE id IN (9591, 9592) ORDER BY id`;
const assessments = `SELECT id FROM assessments WHERE id IN (9631, 9632) ORDER BY id`;
const assistants = `SELECT id FROM ai_learning_assistants WHERE id IN (9611, 9612) ORDER BY id`;

let r = await asRole([ownAppts, ownEnroll, ownProgress], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN appointments + enrollments + progress',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1,
  `appts=${JSON.stringify(r[0].rows.map((x) => x.id))} enroll=${JSON.stringify(r[1].rows.map((x) => x.id))} progress=${JSON.stringify(r[2].rows.map((x) => x.id))}`);

r = await asRole([ownAppts, chapters, tutorials, assessments]);
record('NULL-GUC read sees NO appointment/chapter/tutorial/assessment rows (guardrail — user reads must use record-derived tenant; public/catalog reads must use the platform context)',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0 && r[3].rows.length === 0,
  `appts=${r[0].rows.length} chapters=${r[1].rows.length} tuts=${r[2].rows.length} assess=${r[3].rows.length}`);

r = await asRole([chapters, tutorials, skills, assessments, assistants], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' chapters + tutorials + skills + assessments + assistant logs',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2 && r[4].rows.length === 2,
  `chapters=${r[0].rows.length} tuts=${r[1].rows.length} skills=${r[2].rows.length} assess=${r[3].rows.length} ai=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE appointments FORCE ROW LEVEL SECURITY;
  ALTER TABLE course_chapters FORCE ROW LEVEL SECURITY;
  ALTER TABLE course_enrollments FORCE ROW LEVEL SECURITY;
  ALTER TABLE digital_course_progress FORCE ROW LEVEL SECURITY;
  ALTER TABLE tutorials FORCE ROW LEVEL SECURITY;
  ALTER TABLE skill_assessments FORCE ROW LEVEL SECURITY;
  ALTER TABLE assessments FORCE ROW LEVEL SECURITY;
  ALTER TABLE ai_learning_assistants FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownAppts, ownEnroll], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN appointments + enrollments',
  r[0].rows.length === 1 && r[1].rows.length === 1,
  `appts=${r[0].rows.length} enroll=${r[1].rows.length}`);

r = await asRole([chapters, tutorials, assessments, assistants], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' learning/catalog rows',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2,
  `chapters=${r[0].rows.length} tuts=${r[1].rows.length} assess=${r[2].rows.length} ai=${r[3].rows.length}`);

r = await asRole([`SELECT id FROM appointments WHERE vendor_id = 9101`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 appointments under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([ownAppts, chapters, tutorials, assessments]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0 && r[3].rows.length === 0,
  `appts=${r[0].rows.length} chapters=${r[1].rows.length} tuts=${r[2].rows.length} assess=${r[3].rows.length}`);

await admin.query(`
  ALTER TABLE appointments NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE course_chapters NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE course_enrollments NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE digital_course_progress NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE tutorials NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE skill_assessments NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE assessments NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE ai_learning_assistants NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`LEARNING READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
