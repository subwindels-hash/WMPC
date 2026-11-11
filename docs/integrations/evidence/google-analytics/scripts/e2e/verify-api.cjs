// WMPC Google Analytics 4 — the server's rules against a real API and a real PostgreSQL.
// How to run it: ../../README.md ("The run against a real database").
//
// Real API (this branch), real PostgreSQL 17 (wmpc_verify) with the full schema and its row-level
// security. No browser. Google is not involved: the reporting service is pointed at the local
// stand-in in google-api-stand-in.cjs, which proves nothing about Google.
//
// What this answers that the unit tests cannot: do the queries run, does row-level security let the
// service read what it must read (and only that), and does what ends up stored match what the code
// asked for. Orders, products and medicine records are written straight into the verification
// database, because paying for an order needs a payment provider. Everything the integration itself
// does — settings, key, consent, screening, claims — goes through the API.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { connect } = require('./db.cjs');

const API = process.env.WMPC_API || 'http://127.0.0.1:5000/api/v1';
const STANDIN = process.env.WMPC_GOOGLE_API_STANDIN_URL || 'http://127.0.0.1:5099';
const OUT = process.env.WMPC_EVIDENCE || path.resolve(__dirname, '..', '..', 'real-database');
const FILE = process.env.WMPC_RESULTS_FILE || 'results.json';
// Set for a control run: one made against server code that was broken on purpose, to show that the
// checks notice. A control run is expected to fail; it writes no ledger file.
const CONTROL = process.env.WMPC_CONTROL || null;
const ID = 'G-VERIFY00001';      // placeholder: not a real Measurement ID
const OTHER_ID = 'G-VERIFY00002';
const PROPERTY = '123456789';    // placeholder: not a real property
const PASSWORD = 'Password123!'; // public demo-seed password
const A = { id: 1, email: 'customer@windels.test' };
const B = { id: 2, email: 'testcustomer@windels.test' };
const VENDOR_ID = 3;
const ADMIN = { id: 5, email: 'admin@windels.test' };
const SUPER = { id: 6, email: 'superadmin@windels.test' };
const TENANT = 1;

const checks = [];
let scenario = '';
function check(name, pass, detail) {
  checks.push({ scenario, name, pass: Boolean(pass), detail: detail === undefined ? null : detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  [${scenario}] ${name}`);
  if (!pass) console.log('       ', JSON.stringify(detail === undefined ? null : detail).slice(0, 900));
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function call(token, method, route, body) {
  const response = await fetch(API + route, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  // `data` is never null, so that a check on a refused request reads as "false", not as a crash.
  return { status: response.status, data: (json && json.data) || {}, raw: json, text, cacheControl: response.headers.get('cache-control') };
}
async function login(email) {
  const result = await call(null, 'POST', '/auth/login', { email, password: PASSWORD });
  if (!result.data.accessToken) throw new Error(`login failed for ${email}: ${result.status} ${result.text.slice(0, 200)}`);
  return result.data.accessToken;
}
const standIn = async (route, body) => (await fetch(STANDIN + route, body === undefined ? undefined : { method: 'POST', body: JSON.stringify(body) })).json();

(async () => {
  const db = await connect();
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];
  const all = async (sql, params) => (await db.query(sql, params)).rows;
  const ledger = () => all(`select id, tenant_id, user_id, role, entity_type, entity_id, metadata, created_at from audit_logs where action_type = 'google_analytics_event_released' order by id`);
  const audit = (action) => all('select id, tenant_id, user_id, entity_type, metadata from audit_logs where action_type = $1 order by id', [action]);

  if ((await ledger()).length !== 0) throw new Error('the verification database is not clean: run reset-db.cjs first');
  if (await one(`select 1 from platform_settings where key = 'google_analytics'`)) throw new Error('Google Analytics has been configured in this database before: run reset-db.cjs first');
  await standIn('/__reset', {});
  await standIn('/__mode', { pageChangesEnabled: false, activeUsers: 0, measurementId: ID });

  // ---- fixtures written straight into the database -------------------------------------------------
  const product = async (name, price) => (await one(
    `insert into products (vendor_id, name, slug, price, tenant_id) values ($1, $2, $3, $4, $5) returning id`,
    [VENDOR_ID, name, `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomBytes(3).toString('hex')}`, price, TENANT])).id;
  const kettle = await product('Verify Kettle', '2500.00');
  const lamp = await product('Verify Desk Lamp', '1200.00');
  const medicine = await product('Verify Pain Relief 500mg', '800.00');
  await db.query(`insert into healthcare_medicines (product_id, provider_id, medicine_type, tenant_id) values ($1, 1, 'OTC', $2)`, [medicine, TENANT]);
  // A medicine record that belongs to ANOTHER tenant: screening must still find it.
  const otherTenantMedicine = await product('Verify Other-Tenant Syrup', '900.00');
  const otherTenant = (await one(`insert into tenants (name, slug) values ('Verify Other Tenant', $1) returning id`, [`verify-other-${crypto.randomBytes(3).toString('hex')}`]).catch(() => null) || {}).id || null;
  if (otherTenant) await db.query(`insert into healthcare_medicines (product_id, provider_id, medicine_type, tenant_id) values ($1, 1, 'OTC', $2)`, [otherTenantMedicine, otherTenant]);

  let orderSeq = 0;
  const order = async (customer, lines, options = {}) => {
    orderSeq += 1;
    const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0).toFixed(2);
    const status = options.status || 'PAID';
    const paid = options.paid === false ? 'null' : options.paidAt ? `$7::timestamp` : `(now() at time zone 'utc')`;
    const params = [`GA-VERIFY-${Date.now()}-${orderSeq}`, customer, VENDOR_ID, total, Boolean(options.demo), TENANT];
    if (options.paidAt) params.push(options.paidAt);
    const id = (await one(
      `insert into orders (order_number, customer_id, vendor_id, subtotal, total_amount, payment_method, status, paid_at, currency, is_demo, tenant_id${options.cancelled ? ', cancelled_at' : ''})
       values ($1, $2, $3, $4, $4, 'WALLET', '${status}'::"OrderStatus", ${paid}, '${options.currency || 'NGN'}', $5, $6${options.cancelled ? `, (now() at time zone 'utc')` : ''}) returning id`, params)).id;
    for (const line of lines) {
      await db.query(`insert into order_items (order_id, product_id, product_name, quantity, unit_price, total_price, tenant_id) values ($1, $2, $3, $4, $5, $6, $7)`,
        [id, line.product, line.name, line.quantity, line.price.toFixed(2), (line.price * line.quantity).toFixed(2), TENANT]);
    }
    return { id, total: Number(total), number: params[0] };
  };
  const KETTLE = { product: kettle, name: 'Verify Kettle', price: 2500, quantity: 1 };
  const LAMP = { product: lamp, name: 'Verify Desk Lamp', price: 1200, quantity: 2 };
  const MEDICINE = { product: medicine, name: 'Verify Pain Relief 500mg', price: 800, quantity: 1 };
  const refund = async (orderId, amount, status) => (await one(
    `insert into refunds (order_id, amount, reason, status, tenant_id, updated_at) values ($1, $2, 'verification', '${status}'::"RefundStatus", $3, (now() at time zone 'utc')) returning id`, [orderId, amount, TENANT])).id;

  const admin = await login(ADMIN.email);
  const superAdmin = await login(SUPER.email);
  const a1 = await login(A.email);
  const b1 = await login(B.email);
  const claim = (token, device, measurementId = ID) => call(token, 'POST', '/analytics/google-analytics/events/claim', { measurementId, deviceConsent: device });
  const eventsOf = (answer) => (answer.data && answer.data.events) || [];

  // ====================================================================================================
  scenario = 'S1 off by default';
  {
    const config = await call(null, 'GET', '/analytics/google-analytics/config');
    check('an anonymous browser is told "off" and nothing else', config.status === 200 && JSON.stringify(config.data) === '{"enabled":false}', config.data);
    const view = await call(admin, 'GET', '/admin/google-analytics');
    check('the admin view starts switched off, with no Measurement ID and no key', view.status === 200 && view.data.enabled === false && view.data.active === false && view.data.measurementId === '' && view.data.credentials.configured === false, view.data);
    const screened = await call(null, 'GET', `/analytics/google-analytics/products/screen?ids=${kettle},${medicine}`);
    check('while off, the screening route answers "report none of these"', screened.status === 200 && JSON.stringify(screened.data.restricted) === JSON.stringify([kettle, medicine]), screened.data);
    const paid = await order(A.id, [KETTLE]);
    const answer = await claim(a1, { userId: A.id, grantedAt: new Date().toISOString(), policyVersion: 1 });
    check('while off, a claim releases nothing — a paid order notwithstanding', answer.status === 200 && answer.data.status === 'disabled' && eventsOf(answer).length === 0, { answer: answer.data, paid });
    check('…and nothing was written to the release ledger', (await ledger()).length === 0);
  }

  // ====================================================================================================
  scenario = 'S2 who may configure it, and what is accepted';
  {
    const anonymous = await call(null, 'GET', '/admin/google-analytics');
    const customer = await call(a1, 'GET', '/admin/google-analytics');
    check('the settings are refused without a sign-in (401) and to a customer (403)', anonymous.status === 401 && customer.status === 403, { anonymous: anonymous.status, customer: customer.status });
    const customerWrite = await call(a1, 'PUT', '/admin/google-analytics', { enabled: true, measurementId: ID, gtmContainerId: '', propertyId: PROPERTY });
    check('a customer cannot switch it on', customerWrite.status === 403, customerWrite.status);
    const wrongFormat = await call(admin, 'PUT', '/admin/google-analytics', { enabled: true, measurementId: 'UA-12345-1', gtmContainerId: '', propertyId: '' });
    check('a Universal Analytics id is refused', wrongFormat.status === 400, { status: wrongFormat.status, body: wrongFormat.raw });
    const noId = await call(admin, 'PUT', '/admin/google-analytics', { enabled: true, measurementId: '', gtmContainerId: '', propertyId: '' });
    check('it cannot be switched on without a Measurement ID', noId.status === 400, { status: noId.status, body: noId.raw });
    const extra = await call(admin, 'PUT', '/admin/google-analytics', { enabled: true, measurementId: ID, gtmContainerId: '', propertyId: PROPERTY, backfillHours: 72 });
    check('an unknown field (a look-back, for one) is refused', extra.status === 400, { status: extra.status });
    const container = await call(admin, 'PUT', '/admin/google-analytics', { enabled: true, measurementId: ID, gtmContainerId: 'GTM-VERIFY1', propertyId: PROPERTY });
    check('an ADMIN who is not a Super Admin cannot set a Tag Manager container', container.status === 403, { status: container.status, body: container.raw });
    const generic = await call(admin, 'PUT', '/admin/settings/google_analytics', { value: { enabled: true, measurementId: ID } });
    check('the generic settings route refuses the Google Analytics key', generic.status >= 400 && generic.status < 500, { status: generic.status, body: generic.raw });
    check('none of the refused requests stored anything', !(await one(`select 1 from platform_settings where key = 'google_analytics'`)));

    const before = Date.now();
    const saved = await call(admin, 'PUT', '/admin/google-analytics', { enabled: true, measurementId: ID.toLowerCase(), gtmContainerId: '', propertyId: PROPERTY });
    check('an ADMIN switches it on with a valid Measurement ID', saved.status === 200 && saved.data.enabled === true && saved.data.active === true && saved.data.measurementId === ID && saved.data.propertyId === PROPERTY, saved.data);
    check('the activation time is the server\'s "now"', saved.data && Math.abs(Date.parse(saved.data.activatedAt) - before) < 10_000, saved.data && saved.data.activatedAt);
    check('the status does not claim a connection nobody tested', saved.data && saved.data.trackingStatus === 'enabled_unverified', saved.data && saved.data.trackingStatus);
    const stored = await one(`select value from platform_settings where key = 'google_analytics'`);
    check('one settings row is stored, holding no secret', stored && stored.value.measurementId === ID && !/private|secret|token/i.test(JSON.stringify(stored.value)), stored);
    const rows = await audit('google_analytics_settings_update');
    check('the change is in the audit log, with who made it and what it was before', rows.length === 1 && rows[0].user_id === ADMIN.id && JSON.stringify(rows[0].metadata).includes(ID), rows);
    const config = await call(null, 'GET', '/analytics/google-analytics/config');
    check('an anonymous browser now learns four things — on, the Measurement ID, the container (none), the notice version — and no property id, key, status or time', config.status === 200 && config.data.enabled === true && config.data.measurementId === ID && JSON.stringify(Object.keys(config.data).sort()) === JSON.stringify(['consentVersion', 'enabled', 'gtmContainerId', 'measurementId']), config.data);
    const withContainer = await call(superAdmin, 'PUT', '/admin/google-analytics', { enabled: true, measurementId: ID, gtmContainerId: 'GTM-VERIFY1', propertyId: PROPERTY });
    const without = await call(superAdmin, 'PUT', '/admin/google-analytics', { enabled: true, measurementId: ID, gtmContainerId: '', propertyId: PROPERTY });
    check('a Super Admin can set a container, and remove it again', withContainer.status === 200 && withContainer.data.gtmContainerId === 'GTM-VERIFY1' && without.status === 200 && without.data.gtmContainerId === '', { set: withContainer.status, removed: without.status });
    check('the activation time did not move while the Measurement ID stayed the same', without.data && without.data.activatedAt === saved.data.activatedAt, { first: saved.data.activatedAt, now: without.data && without.data.activatedAt });
  }

  // ====================================================================================================
  scenario = 'S3 the key, "Test connection" and the reports (stand-in for Google)';
  {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
    const keyFile = JSON.stringify({ type: 'service_account', project_id: 'wmpc-verify', private_key_id: 'verify-key-id-7f3a', private_key: pem, client_email: 'wmpc-verify@wmpc-verify.iam.gserviceaccount.com', client_id: '100000000000000000001', token_uri: 'https://attacker.example/token' });
    const pemBody = pem.split('\n').slice(1, 4).join('');

    const noKey = await call(admin, 'POST', '/admin/google-analytics/test');
    check('"Test connection" without a key says so, and does not call it connected', noKey.status === 200 && noKey.data.outcome.ok === false && noKey.data.outcome.code === 'credentials_missing', noKey.data && noKey.data.outcome);
    const bad = await call(admin, 'PUT', '/admin/google-analytics/credentials', { serviceAccountJson: '{"type":"authorized_user"}' });
    check('a file that is not a service-account key is refused', bad.status === 400, bad.status);
    const customerKey = await call(a1, 'PUT', '/admin/google-analytics/credentials', { serviceAccountJson: keyFile });
    check('a customer cannot upload a key', customerKey.status === 403, customerKey.status);

    const stored = await call(admin, 'PUT', '/admin/google-analytics/credentials', { serviceAccountJson: keyFile });
    check('the key is accepted; the answer names the account and the last four characters of the key id', stored.status === 200 && stored.data.configured === true && stored.data.clientEmail === 'wmpc-verify@wmpc-verify.iam.gserviceaccount.com' && stored.data.keyIdTail === '7f3a', stored.data);
    check('the answer does not contain the key', !stored.text.includes(pemBody) && !/PRIVATE KEY/.test(stored.text));
    const view = await call(admin, 'GET', '/admin/google-analytics');
    check('…and neither does any later read of the settings, which shows the account and nothing more', view.status === 200 && view.data.credentials.configured === true && view.data.credentials.keyIdTail === '7f3a' && !view.text.includes(pemBody) && !/PRIVATE KEY|private_key/.test(view.text), view.data && view.data.credentials);
    const row = await one(`select key, encrypted_value, is_active from secret_entries where key = 'google_analytics_service_account'`);
    check('in the database the key is one vault row, encrypted: the stored value contains neither the key nor the account', Boolean(row) && row.is_active === true && !row.encrypted_value.includes(pemBody) && !row.encrypted_value.includes('wmpc-verify@') && !row.encrypted_value.includes('PRIVATE KEY'), row && { key: row.key, length: row.encrypted_value.length, sample: row.encrypted_value.slice(0, 40) });
    const everywhere = await one(`select (select count(*) from platform_settings where value::text like '%' || $1 || '%')::int settings, (select count(*) from audit_logs where metadata::text like '%' || $1 || '%')::int audit`, [pemBody]);
    check('the key is not in the settings table or in any audit row', everywhere.settings === 0 && everywhere.audit === 0, everywhere);
    const keyAudit = await audit('google_analytics_credentials_update');
    check('the upload is in the audit log', keyAudit.length === 1 && keyAudit[0].user_id === ADMIN.id, keyAudit);

    await standIn('/__reset', {});
    const tested = await call(admin, 'POST', '/admin/google-analytics/test');
    const asked = await standIn('/__requests');
    const token = asked.find((entry) => entry.path === '/oauth2/token');
    check('"Test connection" asked for a token with a signed assertion', Boolean(token) && token.grantType === 'urn:ietf:params:oauth:grant-type:jwt-bearer' && token.assertionHeader && token.assertionHeader.alg === 'RS256', token && { grantType: token.grantType, header: token.assertionHeader });
    const verified = Boolean(token) && crypto.createVerify('RSA-SHA256').update(token.signedBytes).verify(publicKey, Buffer.from(token.signature, 'base64url'));
    check('the assertion is signed with the uploaded key', verified);
    check('it asks for the read-only scope and nothing else, for an hour at most', Boolean(token) && token.assertionClaims.scope === 'https://www.googleapis.com/auth/analytics.readonly' && token.assertionClaims.lifetimeSeconds <= 3600 && token.assertionClaims.iss === 'wmpc-verify@wmpc-verify.iam.gserviceaccount.com' && token.assertionClaims.otherKeys.length === 0, token && token.assertionClaims);
    check('its audience is Google\'s own token endpoint — not the address written in the uploaded file', Boolean(token) && token.assertionClaims.aud === 'https://oauth2.googleapis.com/token', token && token.assertionClaims.aud);
    check('every other request carried the token and named only the property', asked.filter((entry) => entry.path !== '/oauth2/token').every((entry) => entry.authorization && entry.path.includes(PROPERTY)) && asked.length >= 4, asked.map((entry) => `${entry.method} ${entry.path}`));
    check('nothing sent to the stand-in names a person, an order or a product', !/windels\.test|Verify Kettle|GA-VERIFY|customer/i.test(JSON.stringify(asked.map((entry) => entry.body))), asked.map((entry) => entry.body));
    const stepOf = (answer, name) => ((answer.data && answer.data.steps) || []).find((step) => step.step === name) || {};
    check('the test reaches the property: key accepted, Data API answers, the Measurement ID is a stream of it, page-change tracking is off', tested.status === 200 && tested.data.outcome.ok === true && ['credentials', 'data_api', 'stream', 'page_change_tracking'].every((name) => stepOf(tested, name).ok === true) && tested.data.outcome.googlePageChangeTracking === false, tested.data && { outcome: tested.data.outcome, steps: tested.data.steps });
    check('…and the step about recent activity is marked as not met', stepOf(tested, 'realtime').ok === false, stepOf(tested, 'realtime'));
    check('with no recent activity it says "connected, no recent data" — not "receiving"', tested.data && tested.data.outcome.code === 'connected_no_recent_data', tested.data && tested.data.outcome);
    check('the answer is marked as coming from a stand-in', tested.data && tested.data.standIn === true, tested.data && tested.data.standIn);
    const afterTest = await call(admin, 'GET', '/admin/google-analytics');
    check('the result is stored with the settings and shown as the status: connected, not "receiving"', afterTest.data.trackingStatus === 'enabled_connected' && afterTest.data.verification.lastTestOk === true && afterTest.data.verification.streamMatched === true, { status: afterTest.data.trackingStatus, verification: afterTest.data.verification });
    check('each test is in the audit log (two so far: the one without a key, and this one)', (await audit('google_analytics_connection_test')).length === 2, (await audit('google_analytics_connection_test')).length);

    await standIn('/__mode', { pageChangesEnabled: true });
    const withPageChanges = await call(admin, 'POST', '/admin/google-analytics/test');
    check('when Google\'s own page-change tracking is on, that step fails and says what to switch off; the result is kept with the settings so that the card can keep warning', withPageChanges.status === 200 && withPageChanges.data.outcome.googlePageChangeTracking === true && stepOf(withPageChanges, 'page_change_tracking').ok === false && /browser history events/.test(stepOf(withPageChanges, 'page_change_tracking').message || '') && withPageChanges.data.settings.verification.googlePageChangeTracking === true, withPageChanges.data && { outcome: withPageChanges.data.outcome, step: stepOf(withPageChanges, 'page_change_tracking'), stored: withPageChanges.data.settings.verification });
    await standIn('/__mode', { pageChangesEnabled: false, activeUsers: 4 });
    const receiving = await call(admin, 'POST', '/admin/google-analytics/test');
    check('with activity on this stream in the last 30 minutes it reports that, and the status becomes "receiving"', receiving.status === 200 && receiving.data.outcome.ok === true && receiving.data.outcome.deliverySeen === true && receiving.data.settings.trackingStatus === 'enabled_receiving', receiving.data && { outcome: receiving.data.outcome, status: receiving.data.settings.trackingStatus });
    await standIn('/__mode', { measurementId: 'G-SOMEONEELSE1', activeUsers: 4 });
    const otherStream = await call(admin, 'POST', '/admin/google-analytics/test');
    check('when the Measurement ID is not a stream of the property, the test does not pass — activity on the other stream is not counted — and the status falls back to "not verified"', otherStream.status === 200 && otherStream.data.outcome.ok === false && otherStream.data.outcome.streamMatched === false && otherStream.data.outcome.deliverySeen === false && otherStream.data.settings.trackingStatus === 'enabled_unverified', otherStream.data && { outcome: otherStream.data.outcome, status: otherStream.data.settings.trackingStatus });
    await standIn('/__mode', { measurementId: ID, activeUsers: 0 });

    const report = await call(admin, 'GET', '/admin/google-analytics/report?days=7');
    check('the report is returned, marked as coming from a stand-in', report.status === 200 && report.data.available === true && report.data.standIn === true, report.data && { available: report.data.available, standIn: report.data.standIn, keys: Object.keys(report.data) });
    check('the report answer holds no key and no token', !/PRIVATE KEY|stand-in-[0-9a-f]{12}|access_token/.test(report.text));
    const customerReport = await call(a1, 'GET', '/admin/google-analytics/report?days=7');
    check('a customer cannot read the reports', customerReport.status === 403, customerReport.status);
    const badRange = await call(admin, 'GET', '/admin/google-analytics/report?days=365');
    check('a range that is not offered is refused', badRange.status === 400, badRange.status);
  }

  // ====================================================================================================
  scenario = 'S4 pharmacy screening against real records';
  {
    const screened = await call(null, 'GET', `/analytics/google-analytics/products/screen?ids=${kettle},${medicine},${lamp}`);
    check('of three products, exactly the one with a medicine record is restricted', screened.status === 200 && JSON.stringify(screened.data.restricted) === JSON.stringify([medicine]), screened.data);
    if (otherTenant) {
      const other = await call(null, 'GET', `/analytics/google-analytics/products/screen?ids=${otherTenantMedicine},${kettle}`);
      check('a medicine record that belongs to another tenant is found as well', other.status === 200 && JSON.stringify(other.data.restricted) === JSON.stringify([otherTenantMedicine]), other.data);
    }
    // Why the screening has a context of its own, and what its question to the database is worth —
    // shown on the database itself, as the role the API runs its queries under.
    const asSeenBy = async (context) => {
      // The same five settings the API gives every transaction; one it has no value for is set to ''.
      const settings = { 'app.tenant_id': '', 'app.user_id': '', 'app.platform_role': '', 'app.tenant_role': '', 'app.service_identity': '', ...context };
      await db.query('BEGIN');
      try {
        await db.query('SET LOCAL ROLE wmpc_runtime');
        for (const [key, value] of Object.entries(settings)) await db.query('select set_config($1, $2, true)', [key, value]);
        const seesAll = (await db.query('select app_is_super_admin() as sees_all')).rows[0].sees_all;
        const found = (await db.query('select product_id from healthcare_medicines where product_id = any($1::int[]) order by 1', [[medicine, otherTenantMedicine]])).rows.map((row) => row.product_id);
        return { seesAll, found };
      } finally { await db.query('ROLLBACK'); }
    };
    if (otherTenant) {
      const asCustomer = await asSeenBy({ 'app.tenant_id': String(TENANT), 'app.user_id': String(A.id) });
      check('the database hides the other tenant\'s medicine record from the customer\'s own context — with no error, just fewer rows', asCustomer.seesAll === false && JSON.stringify(asCustomer.found) === JSON.stringify([medicine]), asCustomer);
      const asScreening = await asSeenBy({ 'app.platform_role': 'SUPER_ADMIN', 'app.service_identity': 'googleAnalytics.healthScreening' });
      check('in the screening\'s context both records are visible, and the question the screening asks first is answered "yes"', asScreening.seesAll === true && JSON.stringify(asScreening.found) === JSON.stringify([medicine, otherTenantMedicine].sort((x, y) => x - y)), asScreening);
      const withoutRights = await asSeenBy({ 'app.service_identity': 'googleAnalytics.healthScreening' });
      check('with no rights at all the database shows neither record and answers that question "no" — which is what makes the screening refuse', withoutRights.seesAll === false && withoutRights.found.length === 0, withoutRights);
    }
    const unknown = await call(null, 'GET', '/analytics/google-analytics/products/screen?ids=987654321');
    check('an id with no medicine record is not restricted (it names nothing either)', unknown.status === 200 && unknown.data.restricted.length === 0, unknown.data);
    const malformed = await call(null, 'GET', `/analytics/google-analytics/products/screen?ids=${kettle};drop`);
    check('a malformed list is refused', malformed.status === 400, malformed.status);
    check('the answer may be cached by the browser for two minutes, not longer', /max-age=120/.test(screened.cacheControl || ''), screened.cacheControl);
  }

  // ====================================================================================================
  scenario = 'S5 consent comes first, and counts from then on';
  let pharmacyReleased = null;
  const released = [];   // { order, kind } in the order they must have been released
  const withheld = [];   // { order, why }
  let device1;
  let afterConsent;
  {
    const preExisting = (await all(`select id from orders where customer_id = $1 order by id`, [A.id])).map((row) => row.id);
    withheld.push(...preExisting.map((id) => ({ order: id, why: 'paid while Google Analytics was off' })));
    await pause(1100);
    const beforeConsent = await order(A.id, [KETTLE, LAMP]);
    withheld.push({ order: beforeConsent.id, why: 'paid before the account consented' });
    await pause(1100);

    device1 = { userId: A.id, grantedAt: new Date().toISOString(), policyVersion: 1 };
    const noAccount = await claim(a1, device1);
    check('a device opt-in without the account\'s consent releases nothing', noAccount.status === 200 && noAccount.data.status === 'consent_required' && noAccount.data.consent === 'none' && eventsOf(noAccount).length === 0, noAccount.data);
    const anonymous = await claim(null, device1);
    check('a claim without a sign-in is refused', anonymous.status === 401, anonymous.status);

    const granted = await call(a1, 'POST', '/consent-center/consents', { consentType: 'google_analytics_measurement', status: 'GRANTED', version: 1, source: 'user' });
    const consentRow = await one(`select id, tenant_id, status, version, granted_at from consent_records where user_id = $1 and consent_type = 'google_analytics_measurement' order by id desc limit 1`, [A.id]);
    check('the Consent Center records the analytics consent', granted.status === 201 && consentRow && consentRow.status === 'GRANTED' && consentRow.tenant_id === TENANT, { status: granted.status, row: consentRow });
    const others = await all(`select consent_type, status from consent_records where user_id = $1 and consent_type <> 'google_analytics_measurement'`, [A.id]);
    check('…and no other consent of this person was created or changed by it', others.length === 0, others);
    device1 = { userId: A.id, grantedAt: new Date().toISOString(), policyVersion: 1 };

    const missingDevice = await call(a1, 'POST', '/analytics/google-analytics/events/claim', { measurementId: ID });
    check('a claim without the device\'s own opt-in is refused outright', missingDevice.status === 400, missingDevice.status);
    const someoneElse = await claim(a1, { userId: B.id, grantedAt: device1.grantedAt, policyVersion: 1 });
    check('an opt-in given on this device by somebody else does not count', someoneElse.status === 200 && someoneElse.data.status === 'consent_required' && someoneElse.data.consent === 'device_required', someoneElse.data);
    const future = await claim(a1, { userId: A.id, grantedAt: new Date(Date.now() + 3_600_000).toISOString(), policyVersion: 1 });
    check('an opt-in dated in the future does not count', future.status === 200 && future.data.status === 'consent_required', future.data);
    const smuggled = await call(a1, 'POST', '/analytics/google-analytics/events/claim', { measurementId: ID, deviceConsent: device1, orderId: beforeConsent.id, value: 1, since: '2020-01-01T00:00:00.000Z' });
    check('a claim that tries to name an order, a value or a start date is refused', smuggled.status === 400, smuggled.status);

    const first = await claim(a1, device1);
    check('with both consents in place, the orders paid before them are still not released', first.status === 200 && first.data.status === 'ok' && first.data.consent === 'granted' && eventsOf(first).length === 0, first.data);
    check('the claim answer is not to be cached', /no-store/.test(first.cacheControl || ''), first.cacheControl);

    await pause(1100);
    afterConsent = await order(A.id, [KETTLE, LAMP]);
    const second = await claim(a1, device1);
    const event = eventsOf(second)[0];
    check('an order paid after consent is released: one purchase', eventsOf(second).length === 1 && event.event === 'purchase', second.data);
    check('value and currency are the stored order\'s', event && event.value === afterConsent.total && event.currency === 'NGN', event);
    check('the transaction id is a digest — not the order number, not the order id', event && /^wmpc\./.test(event.transactionId) && !event.transactionId.includes(afterConsent.number) && event.transactionId !== String(afterConsent.id), event && event.transactionId);
    check('the items are the stored lines, with product id, name, price and quantity', event && Array.isArray(event.items) && event.items.length === 2 && event.items[0].itemId === String(kettle) && event.items[0].itemName === 'Verify Kettle' && event.items[0].price === 2500 && event.items[1].itemName === 'Verify Desk Lamp' && event.items[1].quantity === 2, event && event.items);
    check('the store name comes from the vendor\'s profile, which the customer\'s own database rights can read', event && event.items.every((item) => item.itemBrand === 'Demo Vendor Store'), event && event.items);
    check('nothing in the event identifies the customer', event && !/windels\.test|customer|user|email|phone|address/i.test(JSON.stringify(event)), event);
    released.push({ order: afterConsent.id, kind: 'purchase' });

    const third = await claim(a1, device1);
    check('asking again releases nothing: each event once', third.status === 200 && eventsOf(third).length === 0, third.data);

    // A second device of the same person, opted in later.
    await pause(1100);
    const a2 = await login(A.email);
    const device2 = { userId: A.id, grantedAt: new Date().toISOString(), policyVersion: 1 };
    const onSecond = await claim(a2, device2);
    check('a second device that opted in later gets nothing for that order either', onSecond.status === 200 && eventsOf(onSecond).length === 0, onSecond.data);
    const betweenDevices = await order(A.id, [KETTLE]);
    const earlierDevice = { userId: A.id, grantedAt: new Date(Date.now() + 1500).toISOString(), policyVersion: 1 };
    await pause(2600);
    const lateDevice = await claim(a2, earlierDevice);
    check('an order paid before THIS device opted in is not released to it', lateDevice.status === 200 && eventsOf(lateDevice).length === 0, { answer: lateDevice.data, order: betweenDevices.id });
    const firstDeviceAgain = await claim(a1, device1);
    check('…but is released to the device that had opted in before it was paid', eventsOf(firstDeviceAgain).length === 1 && eventsOf(firstDeviceAgain)[0].value === betweenDevices.total, firstDeviceAgain.data);
    released.push({ order: betweenDevices.id, kind: 'purchase' });

    // Orders that are not completed sales, and pharmacy orders.
    const pending = await order(A.id, [KETTLE], { status: 'PENDING', paid: false });
    const cancelled = await order(A.id, [KETTLE], { status: 'CANCELLED', cancelled: true });
    const demo = await order(A.id, [KETTLE], { demo: true });
    const pharmacyOnly = await order(A.id, [MEDICINE]);
    const mixed = await order(A.id, [KETTLE, MEDICINE]);
    const fulfilment = await order(A.id, [LAMP]);
    await db.query(`insert into healthcare_pharmacy_orders (order_uid, order_id, provider_id, tenant_id) values ($1, $2, 1, $3)`, [`verify-${crypto.randomBytes(4).toString('hex')}`, fulfilment.id, TENANT]);
    const refundPending = await order(A.id, [LAMP]);
    await refund(refundPending.id, '100.00', 'PENDING');
    const refundRejected = await order(A.id, [LAMP]);
    await refund(refundRejected.id, '100.00', 'REJECTED');
    withheld.push({ order: pending.id, why: 'not paid' }, { order: cancelled.id, why: 'cancelled' }, { order: demo.id, why: 'demo order' }, { order: pharmacyOnly.id, why: 'pharmacy product' }, { order: mixed.id, why: 'contains a pharmacy product' }, { order: fulfilment.id, why: 'the pharmacy holds a fulfilment record for it' }, { order: refundPending.id, why: 'a refund is in progress' });
    const mixedBag = await claim(a1, device1);
    const got = eventsOf(mixedBag);
    check('of eight further orders only one is released: the one whose refund was rejected', got.length === 1 && got[0].event === 'purchase' && got[0].value === refundRejected.total, { events: got, orders: { pending: pending.id, cancelled: cancelled.id, demo: demo.id, pharmacyOnly: pharmacyOnly.id, mixed: mixed.id, fulfilment: fulfilment.id, refundPending: refundPending.id, refundRejected: refundRejected.id } });
    check('no released event names the pharmacy product', !JSON.stringify(got).includes('Pain Relief'), got);
    released.push({ order: refundRejected.id, kind: 'purchase' });
    const directScreen = await all(`select order_id from order_items where order_id = any($1::int[]) and product_id = $2`, [[pharmacyOnly.id, mixed.id], medicine]);
    check('(the two pharmacy orders really do hold the medicine as a line)', directScreen.length === 2, directScreen);
  }

  // ====================================================================================================
  scenario = 'S6 refunds';
  {
    const completed = await refund(afterConsent.id, '1200.00', 'COMPLETED');
    const answer = await claim(a1, device1);
    const event = eventsOf(answer)[0];
    check('a completed refund of a reported purchase is released: one refund', eventsOf(answer).length === 1 && event.event === 'refund' && event.value === 1200 && event.currency === 'NGN', answer.data);
    const purchaseRow = (await ledger()).find((row) => row.entity_type === 'order' && row.entity_id === afterConsent.id);
    check('it carries the same transaction id as the purchase it reverses', event && purchaseRow && event.transactionId === purchaseRow.metadata.transactionId, { refund: event && event.transactionId, purchase: purchaseRow && purchaseRow.metadata.transactionId });
    released.push({ refund: completed, order: afterConsent.id, kind: 'refund' });
    const unreported = (withheld.find((item) => item.why === 'paid before the account consented')).order;
    await refund(unreported, '500.00', 'COMPLETED');
    const pharmacyRefund = (withheld.find((item) => item.why === 'pharmacy product')).order;
    await refund(pharmacyRefund, '800.00', 'COMPLETED');
    const none = await claim(a1, device1);
    check('a refund of a purchase that was never reported, and a refund of a pharmacy order, are not released', none.status === 200 && eventsOf(none).length === 0, none.data);
  }

  // ====================================================================================================
  scenario = 'S7 withdrawal, and allowing again';
  {
    const revoked = await call(a1, 'POST', '/consent-center/consents', { consentType: 'google_analytics_measurement', status: 'REVOKED', version: 1, source: 'user' });
    const during = await order(A.id, [KETTLE]);
    withheld.push({ order: during.id, why: 'paid while consent was withdrawn' });
    const refused = await claim(a1, device1);
    check('after withdrawal a claim releases nothing, although the device still presents its opt-in', revoked.status === 201 && refused.status === 200 && refused.data.status === 'consent_required' && refused.data.consent === 'withdrawn' && eventsOf(refused).length === 0, refused.data);
    await pause(1100);
    const again = await call(a1, 'POST', '/consent-center/consents', { consentType: 'google_analytics_measurement', status: 'GRANTED', version: 1, source: 'user' });
    const device3 = { userId: A.id, grantedAt: new Date().toISOString(), policyVersion: 1 };
    const afterAgain = await claim(a1, device3);
    check('allowing again does not release the order paid during the withdrawal', again.status === 201 && afterAgain.status === 200 && afterAgain.data.consent === 'granted' && eventsOf(afterAgain).length === 0, afterAgain.data);
    const oldOptIn = await claim(a1, device1);
    check('…not even to a device presenting the opt-in from before the withdrawal', oldOptIn.status === 200 && eventsOf(oldOptIn).length === 0, oldOptIn.data);
    await pause(1100);
    const fresh = await order(A.id, [LAMP]);
    const next = await claim(a1, device3);
    check('the next order is released as usual', eventsOf(next).length === 1 && eventsOf(next)[0].value === fresh.total, next.data);
    released.push({ order: fresh.id, kind: 'purchase' });
    device1 = device3;
  }

  // ====================================================================================================
  scenario = 'S8 another person';
  {
    const bOrder = await order(B.id, [KETTLE]);
    withheld.push({ order: bOrder.id, why: 'customer B never consented' });
    const withAs = await claim(b1, device1);
    check('customer B, presenting customer A\'s opt-in, gets nothing', withAs.status === 200 && withAs.data.status === 'consent_required' && eventsOf(withAs).length === 0, withAs.data);
    const own = await claim(b1, { userId: B.id, grantedAt: new Date().toISOString(), policyVersion: 1 });
    check('customer B, with a device opt-in but no account consent, gets nothing', own.status === 200 && own.data.status === 'consent_required' && own.data.consent === 'none', own.data);
    const aAsks = await claim(a1, device1);
    check('customer A is never handed customer B\'s order', eventsOf(aAsks).length === 0, aAsks.data);
    // Advertising consent is a different permission.
    await call(b1, 'POST', '/consent-center/consents', { consentType: 'advertising_measurement', status: 'GRANTED', version: 1, source: 'user' });
    await call(b1, 'POST', '/consent-center/consents', { consentType: 'marketing', status: 'GRANTED', version: 1, source: 'user' });
    const advertisingOnly = await claim(b1, { userId: B.id, grantedAt: new Date().toISOString(), policyVersion: 1 });
    check('advertising and marketing consent do not stand in for analytics consent', advertisingOnly.status === 200 && advertisingOnly.data.status === 'consent_required' && advertisingOnly.data.consent === 'none' && eventsOf(advertisingOnly).length === 0, advertisingOnly.data);
  }

  // ====================================================================================================
  scenario = 'S9 another Measurement ID';
  {
    const wrongId = await claim(a1, device1, OTHER_ID);
    check('a browser that loaded another Measurement ID is released nothing', wrongId.status === 200 && wrongId.data.status === 'measurement_id_mismatch' && eventsOf(wrongId).length === 0, wrongId.data);
    const waiting = await order(A.id, [KETTLE]);
    withheld.push({ order: waiting.id, why: 'paid before the site was pointed at another Measurement ID' });
    await pause(1100);
    const switched = await call(admin, 'PUT', '/admin/google-analytics', { enabled: true, measurementId: OTHER_ID, gtmContainerId: '', propertyId: PROPERTY });
    check('pointing the site at another Measurement ID discards the last test result', switched.status === 200 && switched.data.measurementId === OTHER_ID && switched.data.verification.lastTestOk !== true && switched.data.trackingStatus === 'enabled_unverified', { status: switched.data.trackingStatus, verification: switched.data.verification });
    const newProperty = await claim(a1, device1, OTHER_ID);
    check('the new property is not sent an order paid before it was configured', newProperty.status === 200 && newProperty.data.status === 'ok' && eventsOf(newProperty).length === 0, newProperty.data);
    const oldProperty = await claim(a1, device1, ID);
    check('…and the old one gets nothing any more', oldProperty.status === 200 && oldProperty.data.status === 'measurement_id_mismatch', oldProperty.data);
    await pause(1100);
    const afterSwitch = await order(A.id, [LAMP], { currency: 'GHS' });
    const next = await claim(a1, device1, OTHER_ID);
    check('an order paid afterwards goes to the new one, in the currency stored on the order', eventsOf(next).length === 1 && eventsOf(next)[0].value === afterSwitch.total && eventsOf(next)[0].currency === 'GHS', next.data);
    released.push({ order: afterSwitch.id, kind: 'purchase', measurementId: OTHER_ID });
  }

  // ====================================================================================================
  scenario = 'S10 what ended up in the database';
  {
    const rows = await ledger();
    const purchases = rows.filter((row) => row.entity_type === 'order');
    const refunds = rows.filter((row) => row.entity_type === 'refund');
    const expectedPurchases = released.filter((item) => item.kind === 'purchase').map((item) => item.order);
    check(`the release ledger holds ${released.length} rows: one for each event released above, none twice`, rows.length === released.length && new Set(rows.map((row) => `${row.entity_type}:${row.entity_id}`)).size === rows.length, rows.map((row) => `${row.entity_type}:${row.entity_id}`));
    check('the purchases in it are exactly the orders released, in the order they were paid', JSON.stringify(purchases.map((row) => row.entity_id)) === JSON.stringify(expectedPurchases), { ledger: purchases.map((row) => row.entity_id), expected: expectedPurchases });
    check('the one refund in it is the completed refund of a reported purchase', refunds.length === 1 && refunds[0].entity_id === released.find((item) => item.kind === 'refund').refund, refunds.map((row) => row.entity_id));
    check('not one of the withheld orders has a row', withheld.every((item) => !purchases.some((row) => row.entity_id === item.order)), withheld);
    check('every row is stamped with the customer\'s tenant and the customer', rows.every((row) => row.tenant_id === TENANT && row.user_id === A.id && row.role === 'CUSTOMER'), rows.map((row) => ({ tenant: row.tenant_id, user: row.user_id, role: row.role })));
    check('every row records the Measurement ID it was released to', rows.every((row) => row.metadata.measurementId === (released.find((item) => item.measurementId && item.order === row.entity_id) ? OTHER_ID : ID)), rows.map((row) => row.metadata.measurementId));
    check('every row records the two consents it relied on', rows.every((row) => row.metadata.consent && row.metadata.consent.type === 'google_analytics_measurement' && row.metadata.consent.account.recordId > 0 && row.metadata.consent.device.grantedAt && row.metadata.consent.effectiveFrom), rows[0] && rows[0].metadata.consent);
    check('no row holds a name, an e-mail address, an order number or an item name', !/windels\.test|GA-VERIFY|Verify Kettle|Verify Desk Lamp|Demo Customer/i.test(JSON.stringify(rows.map((row) => row.metadata))), rows[0] && rows[0].metadata);
    const times = await all(
      `select a.entity_id, o.paid_at, (a.metadata->'consent'->>'effectiveFrom') effective_from,
              o.paid_at >= ((a.metadata->'consent'->>'effectiveFrom')::timestamptz at time zone 'utc') after_consent
         from audit_logs a join orders o on o.id = a.entity_id
        where a.action_type = 'google_analytics_event_released' and a.entity_type = 'order' order by a.id`);
    check('every released order was paid on or after the consent moment written in its own row', times.length === purchases.length && times.every((row) => row.after_consent === true), times);
    const refundTimes = await all(
      `select a.entity_id, r.updated_at, r.updated_at >= ((a.metadata->'consent'->>'effectiveFrom')::timestamptz at time zone 'utc') after_consent
         from audit_logs a join refunds r on r.id = a.entity_id
        where a.action_type = 'google_analytics_event_released' and a.entity_type = 'refund'`);
    check('…and so was the refund', refundTimes.length === 1 && refundTimes[0].after_consent === true, refundTimes);
    // Counted in the database from the pharmacy's own records, not from this script's notes: how many
    // released orders hold a medicine or have a pharmacy fulfilment record, and how many released
    // refunds belong to such an order. Anything but 0 is a disclosure.
    pharmacyReleased = (await one(
      `select count(*)::int n from audit_logs a
        where a.action_type = 'google_analytics_event_released'
          and ((a.entity_type = 'order' and (exists (select 1 from order_items i join healthcare_medicines m on m.product_id = i.product_id where i.order_id = a.entity_id)
                                             or exists (select 1 from healthcare_pharmacy_orders p where p.order_id = a.entity_id)))
            or (a.entity_type = 'refund' and exists (select 1 from refunds r join order_items i on i.order_id = r.order_id join healthcare_medicines m on m.product_id = i.product_id where r.id = a.entity_id)))`)).n;
    check('counted from the pharmacy\'s own records: no released order holds a medicine or has a pharmacy fulfilment record, and no released refund belongs to one', pharmacyReleased === 0, { pharmacyOrdersAndRefundsReleased: pharmacyReleased });
    const consents = await all(`select user_id, consent_type, status from consent_records order by id`);
    check('consent records at the end: A\'s analytics consent granted; B has advertising and marketing, and no analytics consent', consents.some((row) => row.user_id === A.id && row.consent_type === 'google_analytics_measurement' && row.status === 'GRANTED') && !consents.some((row) => row.user_id === B.id && row.consent_type === 'google_analytics_measurement'), consents);

    fs.mkdirSync(OUT, { recursive: true });
    if (!CONTROL) fs.writeFileSync(path.join(OUT, 'release-ledger.json'), `${JSON.stringify({ released, withheld, rows: rows.map((row) => ({ id: row.id, tenantId: row.tenant_id, userId: row.user_id, role: row.role, entityType: row.entity_type, entityId: row.entity_id, metadata: row.metadata })), paidAtAgainstConsent: times }, null, 1)}\n`);
  }

  // ====================================================================================================
  scenario = 'S11 switched off';
  {
    const off = await call(admin, 'PUT', '/admin/google-analytics', { enabled: false, measurementId: OTHER_ID, gtmContainerId: '', propertyId: PROPERTY });
    const config = await call(null, 'GET', '/analytics/google-analytics/config');
    check('switched off: an anonymous browser is again told "off" and nothing else', off.status === 200 && off.data.active === false && JSON.stringify(config.data) === '{"enabled":false}', config.data);
    const waiting = await order(A.id, [KETTLE]);
    const answer = await claim(a1, device1, OTHER_ID);
    check('…and a claim releases nothing', answer.status === 200 && answer.data.status === 'disabled' && eventsOf(answer).length === 0, { answer: answer.data, order: waiting.id });
    const removed = await call(admin, 'DELETE', '/admin/google-analytics/credentials');
    const row = await one(`select 1 from secret_entries where key = 'google_analytics_service_account'`);
    check('removing the key deletes the vault row', removed.status === 200 && removed.data.configured === false && !row, { status: removed.status, row: Boolean(row) });
    check('settings changes in the audit log: one per save', (await audit('google_analytics_settings_update')).length === 5, (await audit('google_analytics_settings_update')).length);
  }

  await db.end();
  const passed = checks.filter((item) => item.pass).length;
  const result = { ranAt: new Date().toISOString(), api: API, database: 'wmpc_verify (PostgreSQL, full schema, row-level security on)', google: 'NOT INVOLVED — reporting requests went to the local stand-in', measurementIds: [ID, OTHER_ID], control: CONTROL, total: checks.length, passed, failed: checks.length - passed, pharmacyOrdersAndRefundsReleased: pharmacyReleased, checks };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, FILE), `${JSON.stringify(result, null, 1)}\n`);
  console.log(`\n${passed}/${checks.length} checks passed`);
  process.exit(passed === checks.length ? 0 : 1);
})().catch((error) => { console.error(error); process.exit(1); });
