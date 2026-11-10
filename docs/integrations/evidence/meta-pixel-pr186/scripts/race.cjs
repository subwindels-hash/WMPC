// WMPC Meta Pixel — race check (PR #186). How to run it: ../README.md
//
// Question: if many claims for the same account arrive at the same instant, from more than one
// session, is each conversion handed out exactly once?
//
// Real API, real PostgreSQL (wmpc_verify). No browser and no request to Meta: this checks only the
// server's "release once" rule under concurrency. Run reset-db.cjs first.
//
// Consent is prospective only, so the order of set-up matters: the account consent and both devices'
// opt-ins are given FIRST, and every order is paid afterwards. One extra order is paid BEFORE consent;
// it must never be handed out, however many claims arrive.
const fs = require('fs');
const path = require('path');
const { connect } = require('./db.cjs');

const API = process.env.WMPC_API || 'http://127.0.0.1:5000/api/v1';
const OUT = process.env.WMPC_EVIDENCE || path.resolve(__dirname, '..');
const PIXEL_ID = '123456789012345'; // placeholder: not a real Pixel
const PASSWORD = 'Password123!';    // public demo-seed password
const A = { id: 1, email: 'customer@windels.test' };
const ADMIN = 'admin@windels.test';
const VENDOR_ID = 3;
const ORDERS = 12;       // conversions waiting
const CLAIMS = 40;       // claims fired together in each round
const ROUNDS = 3;

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
  if (!pass) console.log('      ', JSON.stringify(detail).slice(0, 600));
}
async function call(token, method, route, body) {
  const response = await fetch(API + route, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await response.json(); } catch { /* empty */ }
  return { status: response.status, data: json && json.data, raw: json };
}
async function login(email) {
  const result = await call(null, 'POST', '/auth/login', { email, password: PASSWORD });
  if (!result.data || !result.data.accessToken) throw new Error(`login failed for ${email}: ${result.status}`);
  return result.data.accessToken;
}

(async () => {
  const db = await connect();
  const ledger = async () => (await db.query(
    `select entity_id from audit_logs where action_type = 'meta_pixel_conversion_released' order by id`)).rows.map((row) => row.entity_id);
  const before = await ledger();
  if (before.length !== 0) throw new Error('the verification database is not clean: run reset-db.cjs first');

  const admin = await login(ADMIN);
  const enabled = await call(admin, 'PUT', '/admin/meta-pixel', { enabled: true, pixelId: PIXEL_ID, events: { sign_up: false, lead: false, purchase: true, booking: false } });
  if (enabled.status !== 200) throw new Error(`could not enable the Pixel: ${enabled.status}`);

  const insertOrder = async (number, total) => (await db.query(
    `insert into orders (order_number, customer_id, vendor_id, subtotal, total_amount, payment_method, status, paid_at, currency, is_demo, tenant_id)
     values ($1, $2, $3, $4, $4, 'WALLET', 'PAID'::"OrderStatus", (now() at time zone 'utc'), 'NGN', false, 1) returning id`,
    [number, A.id, VENDOR_ID, total])).rows[0].id;
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // Paid after the Pixel was switched on, but BEFORE the customer allowed: must never be handed out.
  await pause(1100);
  const beforeConsent = await insertOrder(`RACE-${Date.now()}-before-consent`, '999.00');
  await pause(1100);

  // Two sessions for the same customer: two devices. Each device has ONE fixed opt-in time, as a real
  // browser has (the time "Allow" was clicked), and both opt-ins are given before any order below is paid.
  const sessions = [await login(A.email), await login(A.email)];
  const granted = await call(sessions[0], 'POST', '/consent-center/consents', { consentType: 'advertising_measurement', status: 'GRANTED', version: 1, source: 'user' });
  if (granted.status >= 300) throw new Error(`could not record consent: ${granted.status}`);
  const optedInAt = sessions.map(() => new Date().toISOString());
  const deviceConsent = (session = 0) => ({ userId: A.id, grantedAt: optedInAt[session], policyVersion: 1 });
  await pause(1100);

  const rounds = [];
  const everyOrder = [];
  for (let round = 1; round <= ROUNDS; round += 1) {
    const orderIds = [];
    for (let i = 0; i < ORDERS; i += 1) {
      orderIds.push(await insertOrder(`RACE-${Date.now()}-${round}-${i}`, `${1000 + i}.00`));
    }
    everyOrder.push(...orderIds);

    const started = Date.now();
    const answers = await Promise.all(Array.from({ length: CLAIMS }, (_, i) =>
      call(sessions[i % sessions.length], 'POST', '/analytics/meta-pixel/conversions/claim', { pixelId: PIXEL_ID, deviceConsent: deviceConsent(i % sessions.length) })));
    const elapsedMs = Date.now() - started;

    const statuses = {};
    for (const answer of answers) statuses[answer.status] = (statuses[answer.status] || 0) + 1;
    const events = answers.flatMap((answer) => (answer.data && answer.data.events) || []);
    const ids = events.map((event) => event.eventId);
    const withEvents = answers.filter((answer) => answer.data && answer.data.events && answer.data.events.length > 0).length;
    const rows = (await ledger()).filter((id) => orderIds.includes(id));
    const summary = { round, orders: ORDERS, claims: CLAIMS, elapsedMs, httpStatuses: statuses, eventsHandedOut: events.length, distinctEventIds: new Set(ids).size, claimsThatGotEvents: withEvents, ledgerRows: rows.length, distinctLedgerOrders: new Set(rows).size };
    rounds.push(summary);

    check(`round ${round}: all ${CLAIMS} simultaneous claims were answered normally`, answers.every((answer) => answer.status === 200 && answer.data && answer.data.status === 'ok' && answer.data.consent === 'granted'), statuses);
    check(`round ${round}: ${ORDERS} conversions were handed out in total — not more, not fewer`, events.length === ORDERS, summary);
    check(`round ${round}: no event id was handed out twice`, new Set(ids).size === ids.length, summary);
    check(`round ${round}: every event is a purchase with the stored order value`, events.every((event) => event.event === 'purchase' && event.currency === 'NGN' && event.value >= 1000 && event.value < 1000 + ORDERS), events.slice(0, 3));
    check(`round ${round}: the release ledger has exactly one row per order`, rows.length === ORDERS && new Set(rows).size === ORDERS, summary);
    check(`round ${round}: the order paid before consent was not handed out to any of the ${CLAIMS} claims`, !(await ledger()).includes(beforeConsent) && !events.some((event) => event.value === 999), { beforeConsent });
  }

  const again = await call(sessions[1], 'POST', '/analytics/meta-pixel/conversions/claim', { pixelId: PIXEL_ID, deviceConsent: deviceConsent(1) });
  check('a later claim gets nothing: everything was already released', again.status === 200 && again.data.status === 'ok' && again.data.events.length === 0, again.data);
  const all = await ledger();
  check('ledger in total: one row for each order paid after consent, none twice, none missing', all.length === everyOrder.length && new Set(all).size === all.length && everyOrder.every((id) => all.includes(id)), { rows: all.length, orders: everyOrder.length });
  check('the order paid before consent is still unreleased at the end', !all.includes(beforeConsent), { beforeConsent, rows: all.length });
  const stamped = (await db.query(
    `select count(*)::int as n, count(*) filter (where o.paid_at >= (a.metadata->'consent'->>'effectiveFrom')::timestamptz at time zone 'utc')::int as after_consent
       from audit_logs a join orders o on o.id = a.entity_id where a.action_type = 'meta_pixel_conversion_released' and a.entity_type = 'order'`)).rows[0];
  check('every released order was paid on or after the consent moment written in its release record', stamped.n === everyOrder.length && stamped.after_consent === stamped.n, stamped);

  await call(admin, 'PUT', '/admin/meta-pixel', { enabled: false, pixelId: PIXEL_ID, events: { sign_up: false, lead: false, purchase: true, booking: false } });
  await db.end();

  const passed = checks.filter((item) => item.pass).length;
  const result = { ranAt: new Date().toISOString(), database: 'wmpc_verify', api: API, sessions: sessions.length, consent: 'prospective only: account consent and both device opt-ins precede every counted order', orderPaidBeforeConsent: beforeConsent, total: checks.length, passed, failed: checks.length - passed, rounds, checks };
  fs.writeFileSync(path.join(OUT, 'race-results.json'), `${JSON.stringify(result, null, 1)}\n`);
  console.log(`\n${passed}/${checks.length} checks passed`);
  process.exit(passed === checks.length ? 0 : 1);
})().catch((error) => { console.error(error); process.exit(1); });
