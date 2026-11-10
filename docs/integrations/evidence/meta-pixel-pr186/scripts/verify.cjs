// WMPC Meta Pixel — real-browser verification (PR #186). How to run it: ../README.md
//
// Chromium, driven by Playwright, against the real website (production build) and the real API on a
// SEPARATE database (wmpc_verify, a copy of the clean demo database). Customers act through the site's
// own pages: sign-in form, consent prompt, Privacy page, admin settings screen. Orders, appointments
// and one refund status are placed directly in the verification database, because paying for an order
// needs a payment provider; refunds and sourcing requests go through the real API.
//
// Meta's hosts are not reachable from the verification sandbox. connect.facebook.net is answered with
// the labelled stand-in in fbevents-stand-in.js and facebook.com/tr is answered locally, so nothing
// leaves the machine. Every request a page makes to a Meta host is logged, whichever code made it.
//
// Consent is prospective only (owner decision of 2026-11-10): nothing dated before the customer allowed
// is ever reported. Most scenarios therefore come in two halves — activity BEFORE "Allow", which must stay
// unreported, and the same kind of activity AFTER it, which is reported if it is a verified conversion.
//
// This proves what WMPC asks Meta's library to do and when. It proves nothing about Meta's own library
// or about what Meta records: that needs the Events Manager test in
// docs/integrations/meta-pixel-events-manager-runbook.md.
const h = require('./harness.cjs');
const { connect } = require('./db.cjs');

const API = process.env.WMPC_API || 'http://127.0.0.1:5000/api/v1';
const PIXEL_ID = '123456789012345'; // placeholder: not a real Pixel
const PASSWORD = 'Password123!';    // public demo-seed password
const A = { id: 1, email: 'customer@windels.test' };
const B = { id: 2, email: 'testcustomer@windels.test' };
const VENDOR_ID = 3;
const data = { orders: {}, rfqs: {}, appointments: {}, users: {}, sets: {}, refunds: {} };
let db;

async function call(token, method, path, body) {
  const response = await fetch(API + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await response.json(); } catch { /* empty */ }
  return { status: response.status, data: json && json.data, error: json && json.error, raw: json };
}
async function login(email) {
  const result = await call(null, 'POST', '/auth/login', { email, password: PASSWORD });
  if (!result.data || !result.data.accessToken) throw new Error(`login failed for ${email}: ${result.status}`);
  return result.data.accessToken;
}
let orderSeq = 0;
async function insertOrder(label, { customer = A.id, status = 'PAID', paidHoursAgo = 0, paid = true, total = '1000.00', currency = 'NGN', demo = false, cancelled = false }) {
  orderSeq += 1;
  const { rows } = await db.query(
    `insert into orders (order_number, customer_id, vendor_id, subtotal, total_amount, payment_method, status, paid_at, currency, is_demo, tenant_id, cancelled_at)
     values ($1, $2, $3, $4, $4, 'WALLET', $5::"OrderStatus",
             case when $6::boolean then (now() at time zone 'utc') - make_interval(hours => $7::int) else null end,
             $8, $9, 1,
             case when $10::boolean then (now() at time zone 'utc') else null end)
     returning id`,
    [`VERIFY-${Date.now()}-${orderSeq}`, customer, VENDOR_ID, total, status, paid, paidHoursAgo, currency, demo, cancelled],
  );
  data.orders[label] = { id: rows[0].id, customer, status, total: Number(total), currency, demo, cancelled, paid, paidHoursAgo };
  return rows[0].id;
}
/** The same eight kinds of order, once before consent (tag O) and once after it (tag P). */
async function orderSet(tag, when, token, totals) {
  const label = (n, text) => `${tag}${n} ${text} (${when})`;
  const labels = {
    paid: label(1, 'paid'), pending: label(2, 'pending, never paid'), cancelled: label(3, 'cancelled'), refunded: label(4, 'refunded'),
    demo: label(5, 'demo order marked paid'), refundRequested: label(6, 'paid, refund requested through the real API'),
    cancelTime: label(7, 'paid but carries a cancellation time'), delivered: label(8, 'delivered, refund request rejected'),
  };
  await insertOrder(labels.paid, { total: totals.paid, currency: 'NGN' });
  await insertOrder(labels.pending, { status: 'PENDING', paid: false, total: '999999.00' });
  await insertOrder(labels.cancelled, { status: 'CANCELLED', total: '4000.00' });
  await insertOrder(labels.refunded, { status: 'REFUNDED', total: '5000.00' });
  await insertOrder(labels.demo, { demo: true, total: '6000.00' });
  await insertOrder(labels.refundRequested, { total: '7000.00' });
  await insertOrder(labels.cancelTime, { cancelled: true, total: '8000.00' });
  await insertOrder(labels.delivered, { status: 'DELIVERED', total: totals.delivered, currency: 'USD' });
  const requested = await call(token, 'POST', '/refunds', { orderId: data.orders[labels.refundRequested].id, reason: 'verification: refund in progress' });
  const rejected = await call(token, 'POST', '/refunds', { orderId: data.orders[labels.delivered].id, reason: 'verification: refund that is turned down' });
  if (rejected.data && rejected.data.id) await db.query(`update refunds set status = 'REJECTED' where id = $1`, [rejected.data.id]);
  const refundRows = (await db.query('select id, order_id, status::text as status, tenant_id from refunds order by id')).rows;
  const refunds = {
    requested: refundRows.find((row) => row.order_id === data.orders[labels.refundRequested].id) || null,
    rejected: refundRows.find((row) => row.order_id === data.orders[labels.delivered].id) || null,
  };
  if (!refunds.requested || !refunds.rejected) throw new Error(`refund set-up failed (${tag}): ${requested.status} ${rejected.status}`);
  data.sets[tag] = { labels, refunds };
  data.refunds[tag] = refunds;
  return data.sets[tag];
}
// Times are compared as text in one fixed UTC format, so the result does not depend on this machine's time zone.
const ISO = `'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`;
const consentTimes = async (userId) => (await db.query(
  `select id, status, to_char(granted_at, ${ISO}) as granted_at, to_char(revoked_at, ${ISO}) as revoked_at from consent_records where user_id = $1 and consent_type = 'advertising_measurement' order by id desc limit 1`, [userId])).rows[0] || null;
const paidTimes = async (ids) => (await db.query(`select id, to_char(paid_at, ${ISO}) as paid_at from orders where id = any($1::int[]) order by id`, [ids])).rows;
const laterOf = (a, b) => (a > b ? a : b);
const released = async () => (await db.query(
  `select id, user_id, tenant_id, entity_type, entity_id, metadata from audit_logs where action_type = 'meta_pixel_conversion_released' order by id`)).rows;
const releasedOrderIds = async () => (await released()).filter((row) => row.entity_type === 'order').map((row) => row.entity_id);
const consentRows = async (userId) => (await db.query(
  'select id, consent_type, status, version, source, granted_at, revoked_at, tenant_id from consent_records where user_id = $1 order by id', [userId])).rows;

async function waitFor(predicate, timeout = 30000, step = 250) {
  const end = Date.now() + timeout;
  for (;;) {
    const value = await predicate();
    if (value) return value;
    if (Date.now() > end) return null;
    await h.sleep(step);
  }
}
const claims = (device, since = 0) => h.apiCalls(device, /conversions\/claim$/, since);
const consentWrites = (device, since = 0) => h.apiCalls(device, /consent-center\/consents$/, since).filter((entry) => entry.method === 'POST');
const consentReads = (device, since = 0) => h.apiCalls(device, /consent-center\/consents$/, since).filter((entry) => entry.method === 'GET');
const scriptRequests = (device, since = 0) => h.metaRequests(device, since).filter((entry) => /connect\.facebook\.net/.test(entry.url));
const beacons = (device, since = 0) => h.metaRequests(device, since).filter((entry) => /facebook\.com\/tr/.test(entry.url));
const answered = (list) => list.filter((entry) => entry.done && entry.status !== null);
const waitClaim = (device, since, timeout = 45000) => waitFor(() => (answered(claims(device, since)).length ? answered(claims(device, since)) : null), timeout);

/** A finished device: close its browser profile (its network log and errors are kept). */
async function retire(device) { try { await device.context.close(); } catch { /* ignore */ } }

async function scenario(name, run) {
  h.setScenario(name);
  try { await run(); } catch (error) {
    // Later scenarios build on earlier ones: stop at the first one that cannot finish.
    h.check('scenario ran to the end', false, String(error && error.stack ? error.stack.split('\n').slice(0, 4).join(' | ') : error));
    for (const device of allDevices) { try { await device.page.screenshot({ path: `${h.OUT}/screenshots/ABORT-${device.label}.jpg`, type: 'jpeg', quality: 50 }); } catch { /* ignore */ } }
    h.save({ aborted: name });
    console.log('ABORTED at', name);
    process.exit(3);
  }
}

const CONTROL = 'control-browser (deliberate violations, excluded from totals)';
const allDevices = [];
const newDevice = h.newDevice;
h.newDevice = async (...args) => { const device = await newDevice(...args); allDevices.push(device); return device; };

(async () => {
  require('fs').mkdirSync(require('path').join(h.OUT, 'screenshots'), { recursive: true });
  db = await connect();
  const browser = await h.launch();
  const version = browser.version();
  const adminToken = await login('admin@windels.test');
  const tokenA = await login(A.email);
  const tokenB = await login(B.email);

  // ------------------------------------------------------------------ C0
  await scenario('C0 Control: the instruments do detect a violation when there is one', async () => {
    // Most checks below assert that something did NOT happen. This control makes the forbidden things
    // happen on purpose (by injecting them into a page from the test, not through WMPC code) and
    // confirms that each detector fires. The control browser is excluded from the totals.
    const control = await h.newDevice(browser, CONTROL);
    await h.goto(control, '/');
    await h.settle(control, 3000);
    await control.page.evaluate(() => {
      const fbq = function stub() { if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments); else fbq.queue.push(arguments); };
      fbq.queue = []; fbq.loaded = true; window.fbq = fbq;
      fbq('init', '999999999999999');
      fbq('track', 'PageView');
      const script = document.createElement('script');
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(script);
      new Image().src = 'https://tracker.example.invalid/pixel.gif';
    });
    await waitFor(() => beacons(control).length > 0, 15000);
    await h.settle(control, 1500);
    const state = await h.pageState(control);
    h.check('control: a request for Meta\'s script is detected', scriptRequests(control).length === 1, control.meta.map((entry) => entry.url));
    h.check('control: an event sent to facebook.com/tr is detected, with its name', beacons(control).length === 1 && beacons(control)[0].query.ev === 'PageView', beacons(control).map((entry) => entry.query));
    h.check('control: fbq on the page, the script tag and the _fbp cookie are detected', state.fbqDefined && state.metaScriptTags.length === 1 && state.cookies.includes('_fbp') && state.standIn !== null, { fbq: state.fbqDefined, tags: state.metaScriptTags, cookies: state.cookies });
    h.check('control: a request to any other third party is detected', control.thirdParty.some((entry) => /tracker\.example\.invalid/.test(entry.url)), control.thirdParty);
    await retire(control);
  });

  // ------------------------------------------------------------------ S0
  await scenario('S0 Pixel not enabled (the default)', async () => {
    const config = await call(null, 'GET', '/analytics/meta-pixel/config');
    h.check('public configuration says disabled and carries nothing else', JSON.stringify(config.data) === '{"enabled":false}', config.data);
    const visitor = await h.newDevice(browser, 'visitor-before-enable');
    await h.goto(visitor, '/');
    await h.settle(visitor, 5000);
    const state = await h.pageState(visitor);
    const asked = h.apiCalls(visitor, /meta-pixel\/config$/);
    h.check('the page is running (not just served): it asked the server for the Pixel configuration and was told "disabled"', asked.length >= 1 && asked.every((entry) => JSON.stringify(entry.answer) === '{"enabled":false}'), asked);
    h.check('no consent prompt', !(await h.promptVisible(visitor, 1500)));
    h.check('no request to any Meta host', visitor.meta.length === 0, visitor.meta);
    h.check('no fbq, no Meta script tag, no _fbp cookie', !state.fbqDefined && state.metaScriptTags.length === 0 && !state.cookies.includes('_fbp'), state);
    h.check('no request to any other third party', visitor.thirdParty.length === 0, visitor.thirdParty.slice(0, 5));
    await h.shot(visitor, 'S0-pixel-off-home');
    await retire(visitor);
  });

  // An order paid before the Pixel is switched on: must never be reported (no replay of history).
  await insertOrder('O9 paid two hours before the Pixel was switched on', { paidHoursAgo: 2, total: '12000.00' });

  // ------------------------------------------------------------------ S1
  let admin; let blockedDevice;
  await scenario('S1 Admin switches the Pixel on in the admin screen (sign-up, purchase, booking; lead left off)', async () => {
    admin = await h.newDevice(browser, 'admin-browser');
    await h.signIn(admin, 'admin@windels.test', PASSWORD, '/admin/login');
    await h.goto(admin, '/dashboard/admin/settings');
    const page = admin.page;
    await page.locator('#meta-pixel-id').waitFor({ state: 'visible' });
    await page.locator('#meta-pixel-id').scrollIntoViewIfNeeded();
    await h.shot(admin, 'S1-admin-settings-before');
    await page.locator('#meta-pixel-id').fill(PIXEL_ID);
    const turnOn = async (id) => { const sw = page.locator(`#${id}`); if ((await sw.getAttribute('aria-checked')) !== 'true') await sw.click(); };
    const turnOff = async (id) => { const sw = page.locator(`#${id}`); if ((await sw.getAttribute('aria-checked')) === 'true') await sw.click(); };
    await turnOn('meta-pixel-enabled');
    await turnOn('meta-pixel-event-sign_up');
    await turnOn('meta-pixel-event-purchase');
    await turnOn('meta-pixel-event-booking');
    await turnOff('meta-pixel-event-lead');
    const since = h.now();
    await page.getByRole('button', { name: 'Save Meta Pixel settings' }).click();
    const put = await waitFor(() => h.apiCalls(admin, /admin\/meta-pixel$/, since).find((entry) => entry.method === 'PUT' && entry.done), 30000);
    h.check('settings saved through the admin screen (PUT 200)', put && put.status === 200, put);
    h.check('the request carries only enabled, pixelId and the four event switches', put && JSON.stringify(Object.keys(put.body).sort()) === '["enabled","events","pixelId"]' && JSON.stringify(Object.keys(put.body.events).sort()) === '["booking","lead","purchase","sign_up"]', put && put.body);
    await page.getByText('Active — loads for visitors who allow marketing measurement').waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
    await page.locator('#meta-pixel-id').scrollIntoViewIfNeeded();
    await h.shot(admin, 'S1-admin-settings-saved');
    const config = await call(null, 'GET', '/analytics/meta-pixel/config');
    h.check('public configuration: enabled, three events on, lead off, consent notice version 1',
      config.data && config.data.enabled === true && config.data.pixelId === PIXEL_ID && config.data.consentVersion === 1
      && config.data.events.sign_up && config.data.events.purchase && config.data.events.booking && config.data.events.lead === false, config.data);
    h.check('public configuration has exactly four fields (no token, no secret, no activation times)',
      JSON.stringify(Object.keys(config.data).sort()) === '["consentVersion","enabled","events","pixelId"]', Object.keys(config.data));
    const rejected = await call(adminToken, 'PUT', '/admin/meta-pixel', { enabled: true, pixelId: PIXEL_ID, events: { sign_up: true, lead: false, purchase: true, booking: true }, accessToken: 'not-a-real-token' });
    h.check('the API refuses a settings body that carries an access token (400)', rejected.status === 400, rejected.status);
    const valid = { enabled: true, pixelId: PIXEL_ID, events: { sign_up: true, lead: false, purchase: true, booking: true } };
    const backfillAttempts = [];
    for (const extra of [{ backfill: true }, { historicalBackfill: true }, { lookbackHours: 72 }, { conversionWindowHours: 72 }, { conversionMaxAgeHours: 8760 }, { prospectiveConsentOnly: false }]) {
      backfillAttempts.push([Object.keys(extra)[0], (await call(adminToken, 'PUT', '/admin/meta-pixel', { ...valid, ...extra })).status]);
    }
    h.check('there is no backfill to switch on: the API refuses every backfill, look-back or window field (400)', backfillAttempts.every(([, status]) => status === 400), backfillAttempts);
    const view = await call(adminToken, 'GET', '/admin/meta-pixel');
    h.check('the admin view states the rule: prospective consent only, and a maximum age of 72 hours', view.status === 200 && view.data.prospectiveConsentOnly === true && view.data.conversionMaxAgeHours === 72 && view.data.enabled === true, view.data);
    // The Meta Pixel card only: the nearest block that holds both the Pixel ID field and its Save button.
    const card = page.locator('xpath=//*[@id="meta-pixel-id"]/ancestor::*[.//button[contains(normalize-space(.), "Save Meta Pixel settings")]][1]');
    const screenText = (await card.innerText()).replace(/\s+/g, ' ');
    const signUpNote = (await page.locator('[data-testid="meta-pixel-event-limitation-sign_up"]').innerText().catch(() => '')).replace(/\s+/g, ' ');
    h.check('the admin screen says that nothing from before consent is sent, and that Sign Up is currently never sent',
      /Nothing from before either moment is ever sent, and there is no setting that changes this\./.test(screenText) && /^Currently never sent\./.test(signUpNote) && !/backfill|look-?back|last 3 days/i.test(screenText), { signUpNote });
    data.adminSignUpNote = signUpNote;
    const asCustomer = await call(tokenA, 'PUT', '/admin/meta-pixel', { enabled: false, pixelId: '', events: { sign_up: false, lead: false, purchase: false, booking: false } });
    h.check('a customer cannot change the settings (403)', asCustomer.status === 403, asCustomer.status);
    h.check('the admin\'s own browser made no request to Meta', admin.meta.length === 0, admin.meta);
    const stored = (await db.query("select value from platform_settings where key = 'meta_pixel'")).rows;
    h.check('what is stored for the Pixel contains no credential', stored.length === 1 && !/token|secret|key/i.test(JSON.stringify(Object.keys(stored[0].value))), stored.map((row) => Object.keys(row.value)));
  });

  // Conversions and non-conversions for customer A, created AFTER activation but BEFORE customer A allows
  // anything. Under the previous rule the paid and the delivered order would have been reported once
  // customer A allowed. Under prospective-only consent none of these may ever be reported.
  await h.sleep(1200);
  const rfqOld = await call(tokenA, 'POST', '/marketplace/rfq', { productName: 'Verification RFQ (before consent, before Lead was enabled)', quantity: '10' });
  const lastRfq = async () => { const { rows } = await db.query('select id from marketplace_rfqs where user_id = $1 order by id desc limit 1', [A.id]); return rows[0] ? rows[0].id : null; };
  if (rfqOld.status >= 300) throw new Error(`could not create the first sourcing request: ${rfqOld.status}`);
  data.rfqs.beforeLeadEnabled = await lastRfq();
  await orderSet('O', 'before customer A allowed', tokenA, { paid: '15000.50', delivered: '19.99' });

  // ------------------------------------------------------------------ S2
  await scenario('S2 Visitor who is not signed in: asked first, nothing before the answer, "No thanks" is kept', async () => {
    const visitor = await h.newDevice(browser, 'visitor-says-no');
    await h.goto(visitor, '/');
    h.check('the consent prompt is shown', await h.promptVisible(visitor, 30000));
    await h.settle(visitor, 4000);
    let state = await h.pageState(visitor);
    h.check('before any answer: no request to any Meta host', visitor.meta.length === 0, visitor.meta);
    h.check('before any answer: no fbq, no script tag, no Meta cookie, nothing stored', !state.fbqDefined && state.metaScriptTags.length === 0 && !state.cookies.some((name) => /^_fb/.test(name)) && state.consent === null, state);
    const text = (await h.prompt(visitor).innerText()).replace(/\s+/g, ' ');
    h.check('the notice names Meta, the four actions, value and currency and "this device only", and says that only what happens after "Allow" is shared',
      /Meta Pixel/.test(text) && /sign up/.test(text) && /sourcing request/.test(text) && /pay for an order/.test(text) && /confirm a booking/.test(text)
      && /Only what you do after you choose Allow is shared; nothing you did before is\./.test(text) && /order value and currency/.test(text) && /this device only/.test(text) && /Nothing is shared unless you choose Allow/.test(text), text);
    h.check('the notice promises no look-back', !/last 3 days|three days|72 hours/i.test(text), text);
    data.noticeText = text;
    await h.shot(visitor, 'S2-visitor-prompt');
    await h.goto(visitor, '/privacy');
    await h.settle(visitor, 3000);
    h.check('browsing on without answering: still no request to Meta', visitor.meta.length === 0, visitor.meta);
    const policyText = (await visitor.page.locator('body').innerText()).replace(/\s+/g, ' ');
    h.check('the Privacy Policy and the preference card on it state the same rule, and no look-back',
      /Only actions you take after you allow it are shared\. Nothing you did before is reported, and if you withdraw and later allow it again, nothing from before the new permission is reported\./.test(policyText)
      && /Only what you do after allowing it is shared; nothing from before is\./.test(policyText) && !/three days|last 3 days|72 hours/i.test(policyText), null);
    await visitor.page.locator('section[aria-label="Marketing measurement preference"]').scrollIntoViewIfNeeded().catch(() => {});
    await h.shot(visitor, 'S2-privacy-page-before-answer');
    await h.goto(visitor, '/');
    await h.promptVisible(visitor, 30000);
    await h.prompt(visitor).getByRole('button', { name: 'No thanks' }).click();
    await h.settle(visitor, 3000);
    state = await h.pageState(visitor);
    h.check('"No thanks": the prompt closes and the answer is stored with its time and notice version',
      !(await h.promptVisible(visitor, 1000)) && state.consent && state.consent.subjects.anon.status === 'denied' && state.consent.subjects.anon.policyVersion === 1 && !Number.isNaN(Date.parse(state.consent.subjects.anon.at)), state.consent);
    await h.goto(visitor, '/');
    await h.settle(visitor, 5000);
    h.check('after reload: not asked again', !(await h.promptVisible(visitor, 1500)));
    h.check('after "No thanks": no request to Meta, ever', visitor.meta.length === 0, visitor.meta);
    h.check('no consent or claim request was sent for the visitor', claims(visitor).length === 0 && consentWrites(visitor).length === 0 && consentReads(visitor).length === 0);
    await retire(visitor);
  });

  // ------------------------------------------------------------------ S3
  let shared;
  await scenario('S3 Visitor allows; then an account signs in on the same browser — a yes is personal', async () => {
    shared = await h.newDevice(browser, 'shared-browser');
    await h.goto(shared, '/');
    await h.promptVisible(shared, 30000);
    const since = h.now();
    await h.prompt(shared).getByRole('button', { name: 'Allow' }).click();
    await waitFor(() => scriptRequests(shared, since).length > 0, 20000);
    await h.settle(shared, 4000);
    let state = await h.pageState(shared);
    h.check('after "Allow": Meta\'s script is requested once', scriptRequests(shared).length === 1, scriptRequests(shared));
    h.check('the library is initialised for the configured Pixel with automatic events switched off',
      state.standIn && JSON.stringify(state.standIn.calls) === JSON.stringify([['set', 'autoConfig', false, PIXEL_ID], ['init', PIXEL_ID]]), state.standIn && state.standIn.calls);
    h.check('no PageView and no other event is sent for a visitor', state.standIn && state.standIn.sent.length === 0 && beacons(shared).length === 0, beacons(shared));
    h.check('no claim and no Consent Center request for a visitor who is not signed in', claims(shared).length === 0 && consentWrites(shared).length === 0 && consentReads(shared).length === 0);
    await h.shot(shared, 'S3-visitor-allowed');

    const sinceSignIn = h.now();
    await h.signIn(shared, A.email);
    h.check('the account is asked for itself: the prompt is shown again', await h.promptVisible(shared, 30000));
    await h.settle(shared, 6000);
    state = await h.pageState(shared);
    h.check('the visitor\'s yes is not used for the account: no claim, no consent stored for the account', claims(shared, sinceSignIn).length === 0 && consentWrites(shared, sinceSignIn).length === 0, { claims: claims(shared, sinceSignIn), writes: consentWrites(shared, sinceSignIn) });
    h.check('nothing is sent to Meta for the account that has not answered', beacons(shared, sinceSignIn).length === 0 && (!state.standIn || state.standIn.sent.length === 0), beacons(shared, sinceSignIn));
    h.check('a library still on the page is told to stop, or is not on the page at all', !state.standIn || state.standIn.consent === 'revoked', state.standIn && { consent: state.standIn.consent, calls: state.standIn.calls });
    h.check('Meta\'s cookie set for the visitor is removed once the browser is used by an account that has not answered', !state.cookies.includes('_fbp') && !state.cookies.includes('_fbc'), state.cookies);
    data.s3LibraryOnPageAfterSignIn = Boolean(state.standIn);
    h.check('nothing has been released for this account so far', (await released()).length === 0, await released());
    await h.shot(shared, 'S3-account-asked-again');
  });

  // ------------------------------------------------------------------ S4
  let laptop;
  await scenario('S4 Customer A, device 1 (laptop): nothing before consent; "Allow" releases nothing from before it; afterwards only verified, admin-enabled conversions', async () => {
    laptop = await h.newDevice(browser, 'A-laptop');
    await h.signIn(laptop, A.email);
    h.check('the prompt is shown to the signed-in customer', await h.promptVisible(laptop, 30000));
    await h.settle(laptop, 6000);
    let state = await h.pageState(laptop);
    h.check('before consent: no request to Meta, no fbq', laptop.meta.length === 0 && !state.fbqDefined, laptop.meta);
    h.check('before consent: no claim, no Consent Center request', claims(laptop).length === 0 && consentWrites(laptop).length === 0 && consentReads(laptop).length === 0);
    h.check('before consent: nothing released on the server', (await released()).length === 0);
    await h.shot(laptop, 'S4-A-laptop-prompt');

    const since = h.now();
    await h.prompt(laptop).getByRole('button', { name: 'Allow' }).click();
    const firstClaim = await waitClaim(laptop, since);
    await h.settle(laptop, 2500);
    state = await h.pageState(laptop);
    const write = consentWrites(laptop, since)[0];
    h.check('"Allow" is stored on the account as its own consent type, with the notice version',
      write && write.status < 300 && JSON.stringify(write.body) === JSON.stringify({ consentType: 'advertising_measurement', status: 'GRANTED', version: 1, source: 'user' }), write);
    const steps = h.log.filter((entry) => entry.device === 'A-laptop' && entry.t >= since && (entry.kind === 'meta' || /consents$|claim$/.test(entry.path || '')));
    const step = (test) => steps.find(test);
    const stored = step((entry) => entry.kind === 'api' && entry.method === 'POST' && /consents$/.test(entry.path));
    const read = step((entry) => entry.kind === 'api' && entry.method === 'GET' && /consents$/.test(entry.path));
    const script = step((entry) => entry.kind === 'meta' && /connect\.facebook\.net/.test(entry.url));
    const claimed = step((entry) => entry.kind === 'api' && /claim$/.test(entry.path));
    const timeline = { consentStored: stored && [stored.t, stored.tResponse], accountConsentRead: read && [read.t, read.tResponse], metaScriptRequested: script && script.t, claim: claimed && [claimed.t, claimed.tResponse] };
    h.check('order on the wire: consent stored and answered → account consent read and answered → only then Meta\'s script → then the claim (ms since start; [sent, answered])',
      stored && read && script && claimed && stored.tResponse <= read.t && read.tResponse <= script.t && script.t <= claimed.t, timeline);
    data.s4Timeline = timeline;
    const claim = firstClaim && firstClaim[0];
    const deviceRecord = state.consent && state.consent.subjects[`u:${A.id}`];
    h.check('the claim carries only the Pixel ID and this device\'s own opt-in (account, time, notice version)',
      claim && JSON.stringify(Object.keys(claim.body).sort()) === '["deviceConsent","pixelId"]' && claim.body.pixelId === PIXEL_ID
      && JSON.stringify(Object.keys(claim.body.deviceConsent).sort()) === '["grantedAt","policyVersion","userId"]'
      && claim.body.deviceConsent.userId === A.id && claim.body.deviceConsent.policyVersion === 1 && deviceRecord && claim.body.deviceConsent.grantedAt === deviceRecord.at, claim && claim.body);

    // ---- Prospective only: everything above was paid BEFORE this "Allow".
    const before = data.sets.O;
    h.check('PROSPECTIVE ONLY: the first claim after "Allow" is answered "ok, consent granted" and releases NOTHING — the paid order and the delivered order from before consent stay unreported',
      claim && claim.answer && claim.answer.status === 'ok' && claim.answer.consent === 'granted' && claim.answer.events.length === 0, claim && claim.answer);
    h.check('nothing is recorded as released, and nothing is sent to facebook.com/tr', (await released()).length === 0 && beacons(laptop, since).length === 0 && state.standIn && state.standIn.sent.length === 0, { released: (await released()).length, sent: state.standIn && state.standIn.sent });
    h.check('Meta\'s library is loaded and initialised, but is handed no event of any kind', state.standIn && !/Purchase|Lead|CompleteRegistration|PageView|Schedule/.test(JSON.stringify(state.standIn.calls)) && scriptRequests(laptop).length === 1 && laptop.meta.length === 1, state.standIn && state.standIn.calls);
    const reachBack = await call(tokenA, 'POST', '/analytics/meta-pixel/conversions/claim', { pixelId: PIXEL_ID, deviceConsent: { userId: A.id, grantedAt: new Date(Date.now() - 60 * 3600000).toISOString(), policyVersion: 1 } });
    h.check('API: a browser that states an opt-in time 60 hours in the past cannot reach back before the account\'s recorded consent — nothing is released',
      reachBack.status === 200 && reachBack.data.status === 'ok' && reachBack.data.consent === 'granted' && reachBack.data.events.length === 0 && (await released()).length === 0, reachBack.data);
    const backfillClaim = await call(tokenA, 'POST', '/analytics/meta-pixel/conversions/claim', { pixelId: PIXEL_ID, deviceConsent: { userId: A.id, grantedAt: deviceRecord ? deviceRecord.at : new Date().toISOString(), policyVersion: 1 }, backfill: true, since: '2020-01-01T00:00:00.000Z' });
    h.check('API: a claim that asks for a backfill or names a start time is rejected (400)', backfillClaim.status === 400 && (await released()).length === 0, backfillClaim.status);
    await h.shot(laptop, 'S4-A-laptop-after-allow-nothing-sent');

    // ---- The same eight kinds of order again, this time AFTER consent.
    await h.sleep(1500);
    const after = await orderSet('P', 'after customer A allowed', tokenA, { paid: '16000.50', delivered: '29.99' });
    const sinceOrders = h.now();
    await h.goto(laptop, '/dashboard');
    const second = await waitClaim(laptop, sinceOrders);
    await h.settle(laptop, 2500);
    state = await h.pageState(laptop);
    const answer = second && second[0].answer;
    const p1 = data.orders[after.labels.paid]; const p8 = data.orders[after.labels.delivered];
    const events = answer ? answer.events : [];
    h.check('after consent the server releases exactly two purchases: the paid order and the delivered order whose refund was rejected',
      answer && answer.status === 'ok' && events.length === 2 && events.every((event) => event.event === 'purchase')
      && events[0].value === p1.total && events[0].currency === p1.currency && events[1].value === p8.total && events[1].currency === p8.currency, answer);
    const releasedOrders = await releasedOrderIds();
    h.check('server release ledger: only those two orders', JSON.stringify(releasedOrders) === JSON.stringify([p1.id, p8.id]), { releasedOrders, expected: [p1.id, p8.id] });
    const notReleased = Object.entries(data.orders).filter(([label]) => !/^P1 |^P8 /.test(label));
    h.check('never released: every order from before consent (the paid and the delivered one included), the order paid before activation, and — after consent — the pending, cancelled, refunded, demo, refund-in-progress and cancellation-time orders',
      notReleased.length === 15 && notReleased.every(([, value]) => !releasedOrders.includes(value.id)), notReleased.map(([label, value]) => [label, value.id]));
    h.check('the refunds raised through the real API are stored in the same tenant as their orders, so the release check can see them',
      [before, after].every((set) => set.refunds.requested.status === 'PENDING' && set.refunds.requested.tenant_id === 1 && set.refunds.rejected.status === 'REJECTED' && set.refunds.rejected.tenant_id === 1), data.refunds);
    const sent = state.standIn ? state.standIn.sent : [];
    h.check('the browser hands Meta\'s library exactly those two Purchase events, with the stored value and currency and the server\'s event id',
      sent.length === 2 && sent.every((item) => item.event === 'Purchase' && item.pixelId === PIXEL_ID)
      && sent[0].params.value === p1.total && sent[0].params.currency === p1.currency && sent[0].eventID === events[0].eventId
      && sent[1].params.value === p8.total && sent[1].params.currency === p8.currency && sent[1].eventID === events[1].eventId, sent);
    h.check('the event parameters are value and currency only — no order number, email, name or phone', sent.every((item) => JSON.stringify(Object.keys(item.params).sort()) === '["currency","value"]'), sent.map((item) => item.params));
    h.check('no Lead (switched off by the admin), no sign-up, no PageView', !state.standIn.calls.some((item) => /Lead|CompleteRegistration|PageView|Schedule/.test(JSON.stringify(item))), state.standIn.calls);
    const sentBeacons = beacons(laptop, sinceOrders);
    h.check('network: two requests to facebook.com/tr, both Purchase, and nothing else to Meta on this page but the script',
      sentBeacons.length === 2 && sentBeacons.every((entry) => entry.query.ev === 'Purchase' && entry.query.id === PIXEL_ID) && scriptRequests(laptop, sinceOrders).length === 1 && h.metaRequests(laptop, sinceOrders).length === 3, h.metaRequests(laptop, sinceOrders).map((entry) => entry.url));
    const ledger = (await released()).filter((row) => row.entity_type === 'order');
    const rowsA = await consentRows(A.id);
    const consentRow = rowsA.find((row) => row.consent_type === 'advertising_measurement');
    h.check('account consent record: advertising_measurement, GRANTED, version 1, with a grant time', consentRow && consentRow.status === 'GRANTED' && consentRow.version === 1 && consentRow.granted_at instanceof Date, rowsA);
    h.check('no `marketing` consent was created: allowing measurement does not opt the customer into marketing messages', !rowsA.some((row) => row.consent_type === 'marketing'), rowsA.map((row) => row.consent_type));
    h.check('each release record names the consent it relied on (account record, device opt-in, notice version) and the tenant',
      ledger.length === 2 && ledger.every((row) => row.tenant_id === 1 && row.user_id === A.id && row.metadata.consent && row.metadata.consent.type === 'advertising_measurement'
        && row.metadata.consent.policyVersion === 1 && row.metadata.consent.account.recordId === consentRow.id && row.metadata.consent.device.grantedAt === deviceRecord.at), ledger.map((row) => row.metadata));
    const times = await consentTimes(A.id);
    const effectiveFrom = times && deviceRecord ? laterOf(times.granted_at, deviceRecord.at) : null;
    h.check('each release record states the moment consent took effect: the later of the account record and this device\'s opt-in',
      effectiveFrom && ledger.every((row) => row.metadata.consent.effectiveFrom === effectiveFrom), { effectiveFrom, account: times && times.granted_at, device: deviceRecord && deviceRecord.at, recorded: ledger.map((row) => row.metadata.consent.effectiveFrom) });
    const paid = await paidTimes(Object.values(data.orders).map((value) => value.id));
    const paidAt = (id) => (paid.find((row) => row.id === id) || {}).paid_at;
    h.check('both released orders were paid after that moment, and every paid order from before it stayed unreleased',
      effectiveFrom && [p1.id, p8.id].every((id) => paidAt(id) >= effectiveFrom)
      && Object.values(before.labels).map((label) => data.orders[label]).filter((order) => order.paid).every((order) => paidAt(order.id) < effectiveFrom && !releasedOrders.includes(order.id)),
      { effectiveFrom, released: [p1.id, p8.id].map((id) => [id, paidAt(id)]), beforeConsent: Object.values(before.labels).map((label) => [label, paidAt(data.orders[label].id) || 'never paid']) });
    h.check('release records hold no personal data', !/email|phone|name|address/i.test(JSON.stringify(ledger.map((row) => row.metadata))), null);
    data.s4 = { firstClaimAfterAllow: claim && claim.answer, claimBody: claim && claim.body, claimAnswer: answer, sent, consentRow, effectiveFrom };
    await h.shot(laptop, 'S4-A-laptop-after-allow');

    // Refresh: nothing is sent twice.
    const sinceReload = h.now();
    await h.goto(laptop, '/dashboard');
    const again = await waitClaim(laptop, sinceReload);
    await h.settle(laptop, 2500);
    h.check('after a refresh the server releases nothing more', again && again[0].answer.status === 'ok' && again[0].answer.events.length === 0, again && again[0].answer);
    h.check('after a refresh no event is sent again', beacons(laptop, sinceReload).length === 0, beacons(laptop, sinceReload));
    h.check('release ledger unchanged (each conversion once)', (await released()).length === 2);
  });

  // ------------------------------------------------------------------ S5
  let phone;
  await scenario('S5 Customer A, device 2 (phone): the account-level consent does not authorise this browser, and this browser\'s own "Allow" does not reach back either', async () => {
    const o10 = await insertOrder('O10 paid after device 1 allowed, before device 2 was asked', { total: '2500.00' });
    phone = await h.newDevice(browser, 'A-phone');
    await h.signIn(phone, A.email);
    h.check('the second device asks again, although the account has already consented', await h.promptVisible(phone, 30000));
    await h.settle(phone, 8000);
    const state = await h.pageState(phone);
    h.check('before this device answers: no request to Meta, no fbq, no cookie', phone.meta.length === 0 && !state.fbqDefined && !state.cookies.includes('_fbp'), phone.meta);
    h.check('before this device answers: no claim is sent, and the account consent is not even looked up', claims(phone).length === 0 && consentReads(phone).length === 0 && consentWrites(phone).length === 0);
    h.check('the new paid order has not been released to anyone', !(await releasedOrderIds()).includes(o10));
    await h.shot(phone, 'S5-A-phone-asked-again');

    // The server enforces it too: requests made outside the UI, with the account's own token.
    const noDevice = await call(tokenA, 'POST', '/analytics/meta-pixel/conversions/claim', { pixelId: PIXEL_ID });
    h.check('API: a claim with no device opt-in is rejected (400)', noDevice.status === 400, noDevice.status);
    const otherAccount = await call(tokenA, 'POST', '/analytics/meta-pixel/conversions/claim', { pixelId: PIXEL_ID, deviceConsent: { userId: B.id, grantedAt: new Date().toISOString(), policyVersion: 1 } });
    h.check('API: a device opt-in given by another account releases nothing', otherAccount.status === 200 && otherAccount.data.status === 'consent_required' && otherAccount.data.consent === 'device_required' && otherAccount.data.events.length === 0, otherAccount.data);
    const future = await call(tokenA, 'POST', '/analytics/meta-pixel/conversions/claim', { pixelId: PIXEL_ID, deviceConsent: { userId: A.id, grantedAt: new Date(Date.now() + 3600000).toISOString(), policyVersion: 1 } });
    h.check('API: a device opt-in dated in the future releases nothing', future.status === 200 && future.data.consent === 'device_required' && future.data.events.length === 0, future.data);
    const forged = await call(tokenA, 'POST', '/analytics/meta-pixel/conversions/claim', { pixelId: PIXEL_ID, deviceConsent: { userId: A.id, grantedAt: new Date().toISOString(), policyVersion: 1 }, event: 'purchase', value: 999999, currency: 'USD', orderId: o10 });
    h.check('API: a claim that names its own purchase, value or order is rejected (400)', forged.status === 400, forged.status);
    const noSession = await call(null, 'POST', '/analytics/meta-pixel/conversions/claim', { pixelId: PIXEL_ID, deviceConsent: { userId: A.id, grantedAt: new Date().toISOString(), policyVersion: 1 } });
    h.check('API: a claim without a session is rejected (401)', noSession.status === 401, noSession.status);
    h.check('none of those requests released the order', !(await releasedOrderIds()).includes(o10));

    const since = h.now();
    await h.prompt(phone).getByRole('button', { name: 'Allow' }).click();
    const first = await waitClaim(phone, since);
    await h.settle(phone, 2500);
    let after = await h.pageState(phone);
    h.check('after "Allow" on this device: the order paid before THIS device was asked is not released here (answer: ok, no events)',
      first && first[0].answer.status === 'ok' && first[0].answer.consent === 'granted' && first[0].answer.events.length === 0 && after.standIn && after.standIn.sent.length === 0 && beacons(phone).length === 0 && !(await releasedOrderIds()).includes(o10), first && first[0].answer);
    await h.shot(phone, 'S5-A-phone-after-allow-nothing-sent');

    await h.sleep(1500);
    const o10b = await insertOrder('O10b paid after device 2 allowed', { total: '2600.00' });
    const sinceOrder = h.now();
    await h.goto(phone, '/dashboard');
    const claim = await waitClaim(phone, sinceOrder);
    await h.settle(phone, 2500);
    after = await h.pageState(phone);
    const events = claim ? claim[0].answer.events : [];
    h.check('an order paid after this device allowed is released here, once', claim && events.length === 1 && events[0].event === 'purchase' && events[0].value === 2600 && events[0].currency === 'NGN' && (await releasedOrderIds()).includes(o10b), claim && claim[0].answer);
    h.check('device 2 has sent exactly that one event: nothing from before its own opt-in, nothing already reported from device 1', after.standIn && after.standIn.sent.length === 1 && beacons(phone).length === 1 && beacons(phone)[0].query.eid === events[0].eventId, after.standIn && after.standIn.sent);
    await h.shot(phone, 'S5-A-phone-after-allow');

    // Device 1 had allowed BEFORE that first order was paid, so device 1 may report it.
    const sinceLaptop = h.now();
    await h.goto(laptop, '/dashboard');
    const laptopClaim = await waitClaim(laptop, sinceLaptop);
    await h.settle(laptop, 2500);
    const laptopEvents = laptopClaim ? laptopClaim[0].answer.events : [];
    h.check('the order paid between the two opt-ins is reported once — from device 1, which had already allowed when it was paid',
      laptopEvents.length === 1 && laptopEvents[0].value === 2500 && beacons(laptop, sinceLaptop).length === 1 && (await releasedOrderIds()).includes(o10) && !beacons(phone).some((entry) => entry.query.eid === laptopEvents[0].eventId), laptopClaim && laptopClaim[0].answer);
    h.check('release ledger: four orders in total', (await releasedOrderIds()).length === 4, await releasedOrderIds());
  });

  // ------------------------------------------------------------------ S6
  await scenario('S6 Admin switches Lead on later: earlier requests are not replayed, new ones are reported', async () => {
    const page = admin.page;
    await h.goto(admin, '/dashboard/admin/settings');
    await page.locator('#meta-pixel-event-lead').waitFor({ state: 'visible' });
    await waitFor(async () => (await page.locator('#meta-pixel-enabled').getAttribute('aria-checked')) === 'true', 20000);
    const since = h.now();
    await page.locator('#meta-pixel-event-lead').click();
    await page.getByRole('button', { name: 'Save Meta Pixel settings' }).click();
    const put = await waitFor(() => h.apiCalls(admin, /admin\/meta-pixel$/, since).find((entry) => entry.method === 'PUT' && entry.done), 30000);
    h.check('Lead switched on through the admin screen', put && put.status === 200 && put.body.events.lead === true, put);
    await h.sleep(1500);
    const rfqNew = await call(tokenA, 'POST', '/marketplace/rfq', { productName: 'Verification RFQ (after Lead was enabled)', quantity: '5' });
    if (rfqNew.status >= 300) throw new Error(`could not create the second sourcing request: ${rfqNew.status}`);
    data.rfqs.afterLeadEnabled = await lastRfq();
    const sinceReload = h.now();
    await h.goto(laptop, '/dashboard');
    const claim = await waitClaim(laptop, sinceReload);
    await h.settle(laptop, 2500);
    const state = await h.pageState(laptop);
    const events = claim ? claim[0].answer.events : [];
    h.check('exactly one lead is released: the request made after Lead was switched on', events.length === 1 && events[0].event === 'lead' && events[0].value === undefined, claim && claim[0].answer);
    const leadRows = (await released()).filter((row) => row.entity_type !== 'order');
    h.check('server ledger: the earlier sourcing request was not released', leadRows.length === 1 && leadRows[0].entity_id === data.rfqs.afterLeadEnabled && leadRows[0].entity_id !== data.rfqs.beforeLeadEnabled, { leadRows: leadRows.map((row) => [row.entity_type, row.entity_id]), rfqs: data.rfqs });
    const sent = state.standIn ? state.standIn.sent : [];
    h.check('the browser sends one Lead with no value and no personal data', sent.length === 1 && sent[0].event === 'Lead' && Object.keys(sent[0].params).length === 0, sent);
    await h.shot(admin, 'S6-admin-lead-enabled');
  });

  // ------------------------------------------------------------------ S7
  await scenario('S7 Withdrawal on the Privacy page: tracking stops on this device and on the customer\'s other devices', async () => {
    await h.goto(laptop, '/privacy');
    const control = laptop.page.locator('section[aria-label="Marketing measurement preference"]');
    await control.waitFor({ state: 'visible', timeout: 60000 });
    await waitFor(async () => (await h.pageState(laptop)).standIn !== null, 30000);
    await control.scrollIntoViewIfNeeded();
    const recorded = (await laptop.page.locator('[data-testid="marketing-consent-recorded"]').innerText().catch(() => '')).replace(/\s+/g, ' ');
    h.check('the Privacy page shows when the choice was made and under which notice version', /Chosen on .+ · consent notice version 1\./.test(recorded), recorded);
    await h.shot(laptop, 'S7-privacy-before-withdrawal');
    let state = await h.pageState(laptop);
    h.check('before withdrawal: Meta\'s library is on the page and the _fbp cookie exists', state.standIn !== null && state.cookies.includes('_fbp'), { cookies: state.cookies });

    const since = h.now();
    await control.getByRole('button', { name: 'Turn off' }).click();
    const write = await waitFor(() => answered(consentWrites(laptop, since))[0], 20000);
    await h.settle(laptop, 2500);
    state = await h.pageState(laptop);
    h.check('"Turn off" withdraws the account consent (REVOKED, 2xx)', write && write.status < 300 && write.body.status === 'REVOKED' && write.body.consentType === 'advertising_measurement', write);
    h.check('the library on the page is told to stop (fbq consent revoke)', state.standIn && state.standIn.consent === 'revoked' && JSON.stringify(state.standIn.calls.slice(-1)) === '[["consent","revoke"]]', state.standIn && state.standIn.calls.slice(-3));
    h.check('Meta\'s cookie is removed from the browser', !state.cookies.includes('_fbp') && !state.cookies.includes('_fbc'), state.cookies);
    h.check('the device records the withdrawal', state.consent.subjects[`u:${A.id}`].status === 'denied', state.consent.subjects);
    const row = (await consentRows(A.id)).find((item) => item.consent_type === 'advertising_measurement');
    h.check('account record: REVOKED with a withdrawal time', row && row.status === 'REVOKED' && row.revoked_at instanceof Date, row);
    await control.scrollIntoViewIfNeeded().catch(() => {});
    await h.shot(laptop, 'S7-privacy-after-withdrawal');

    const o11 = await insertOrder('O11 paid after the withdrawal', { total: '3300.00' });
    const sinceReload = h.now();
    await h.goto(laptop, '/dashboard');
    await h.settle(laptop, 9000);
    state = await h.pageState(laptop);
    h.check('device 1 after withdrawal: Meta\'s script is not loaded again, nothing is sent, no claim is made',
      h.metaRequests(laptop, sinceReload).length === 0 && !state.fbqDefined && claims(laptop, sinceReload).length === 0, { meta: h.metaRequests(laptop, sinceReload), claims: claims(laptop, sinceReload) });
    h.check('device 1 after withdrawal: not asked again', !(await h.promptVisible(laptop, 1500)));

    // Device 2 had allowed. It learns of the account-wide withdrawal before loading anything.
    const sincePhone = h.now();
    await h.goto(phone, '/dashboard');
    await waitFor(() => answered(consentReads(phone, sincePhone)).length > 0, 30000);
    await h.settle(phone, 8000);
    const phoneState = await h.pageState(phone);
    h.check('device 2: the account consent is read first and found withdrawn', consentReads(phone, sincePhone).length === 1 && consentReads(phone, sincePhone)[0].answer.some((item) => item.consent_type === 'advertising_measurement' && item.status === 'REVOKED'), consentReads(phone, sincePhone).map((entry) => entry.answer));
    h.check('device 2: Meta\'s script is not requested, nothing is sent, no claim is made', h.metaRequests(phone, sincePhone).length === 0 && !phoneState.fbqDefined && claims(phone, sincePhone).length === 0, { meta: h.metaRequests(phone, sincePhone), claims: claims(phone, sincePhone) });
    h.check('device 2 turns itself off and removes Meta\'s cookie', phoneState.consent.subjects[`u:${A.id}`].status === 'denied' && !phoneState.cookies.includes('_fbp'), { consent: phoneState.consent.subjects, cookies: phoneState.cookies });
    h.check('the order paid after the withdrawal was never released', !(await releasedOrderIds()).includes(o11), await releasedOrderIds());
    const direct = await call(tokenA, 'POST', '/analytics/meta-pixel/conversions/claim', { pixelId: PIXEL_ID, deviceConsent: { userId: A.id, grantedAt: new Date().toISOString(), policyVersion: 1 } });
    h.check('API: even a well-formed claim releases nothing once the account consent is withdrawn', direct.status === 200 && direct.data.status === 'consent_required' && direct.data.consent === 'withdrawn' && direct.data.events.length === 0, direct.data);
    await h.shot(phone, 'S7-A-phone-after-withdrawal-elsewhere');
  });

  // ------------------------------------------------------------------ S8
  await scenario('S8 Shared browser where a visitor had allowed: customer A, then customer B', async () => {
    // `shared` is the browser from S3: an anonymous visitor allowed there, then customer A was asked and has not answered.
    await insertOrder('O12 customer B, paid before customer B allowed', { customer: B.id, total: '4200.00' });
    const o13 = await insertOrder('O13 customer A, paid just before consenting again', { total: '5100.00' });
    await h.goto(shared, '/dashboard');
    h.check('customer A is still being asked on this browser', await h.promptVisible(shared, 30000));
    let since = h.now();
    await h.prompt(shared).getByRole('button', { name: 'Allow' }).click();
    const claimA = await waitClaim(shared, since);
    await h.settle(shared, 2500);
    const eventsA = claimA ? claimA[0].answer.events : [];
    const o11 = data.orders['O11 paid after the withdrawal'];
    const regrant = answered(consentWrites(shared, since))[0];
    h.check('customer A consents again (a new consent after the earlier withdrawal is accepted)', regrant && regrant.status < 300 && regrant.body.status === 'GRANTED', regrant);
    h.check('PROSPECTIVE ONLY: consenting again releases nothing from before the new consent — not the order paid while consent was withdrawn, not the one paid just before',
      claimA && claimA[0].answer.status === 'ok' && claimA[0].answer.consent === 'granted' && eventsA.length === 0 && !(await releasedOrderIds()).includes(o11.id) && !(await releasedOrderIds()).includes(o13), claimA && claimA[0].answer);
    let state = await h.pageState(shared);
    h.check('nothing is sent to Meta for them', state.standIn && state.standIn.sent.length === 0 && beacons(shared, since).length === 0, state.standIn && state.standIn.sent);
    const timesAgain = await consentTimes(A.id);
    h.check('the account record now carries the time of the NEW consent, later than the withdrawal', timesAgain && timesAgain.status === 'GRANTED' && timesAgain.granted_at > timesAgain.revoked_at, timesAgain);
    await h.sleep(1500);
    const o18 = await insertOrder('O18 customer A, paid after consenting again', { total: '5200.00' });
    since = h.now();
    await h.goto(shared, '/dashboard');
    const claimAfter = await waitClaim(shared, since);
    await h.settle(shared, 2500);
    const eventsAfter = claimAfter ? claimAfter[0].answer.events : [];
    state = await h.pageState(shared);
    h.check('an order paid after the new consent is released and sent once',
      eventsAfter.length === 1 && eventsAfter[0].event === 'purchase' && eventsAfter[0].value === 5200 && (await releasedOrderIds()).includes(o18)
      && state.standIn && state.standIn.sent.filter((item) => item.event === 'Purchase').length === 1 && beacons(shared, since).length === 1, claimAfter && claimAfter[0].answer);
    await h.shot(shared, 'S8-shared-A-allowed');

    const sinceSignOut = h.now();
    await shared.page.locator('button[title="Sign out"]').first().click();
    const signedOut = await waitFor(async () => !(await h.pageState(shared)).hasToken, 30000);
    await h.settle(shared, 6000);
    state = await h.pageState(shared);
    h.check('customer A is signed out', Boolean(signedOut) && !state.hasToken);
    h.check('after sign-out nothing is claimed and no event is sent (the anonymous visitor\'s own earlier "Allow" only loads the script)', claims(shared, sinceSignOut).length === 0 && beacons(shared, sinceSignOut).length === 0, { claims: claims(shared, sinceSignOut), beacons: beacons(shared, sinceSignOut) });
    h.check('the browser keeps separate answers: visitor allowed, customer A allowed', state.consent.subjects.anon.status === 'granted' && state.consent.subjects[`u:${A.id}`].status === 'granted', state.consent.subjects);

    const sinceB = h.now();
    await h.signIn(shared, B.email);
    h.check('customer B is asked for themselves', await h.promptVisible(shared, 30000));
    await h.settle(shared, 8000);
    state = await h.pageState(shared);
    h.check('neither the visitor\'s yes nor customer A\'s yes is used for customer B: no claim, no consent stored for B', claims(shared, sinceB).length === 0 && consentWrites(shared, sinceB).length === 0 && (await consentRows(B.id)).length === 0, { claims: claims(shared, sinceB) });
    h.check('nothing is sent to Meta while customer B has not answered', beacons(shared, sinceB).length === 0, beacons(shared, sinceB));
    h.check('a library left on the page from before the sign-in is told to stop', state.standIn !== null && state.standIn.consent === 'revoked' && JSON.stringify(state.standIn.calls.slice(-1)) === '[["consent","revoke"]]', state.standIn && { consent: state.standIn.consent, lastCalls: state.standIn.calls.slice(-2) });
    h.check('customer B\'s paid order has not been released', !(await releasedOrderIds()).includes(data.orders['O12 customer B, paid before customer B allowed'].id));
    await h.shot(shared, 'S8-shared-B-asked');

    await h.prompt(shared).getByRole('button', { name: 'No thanks' }).click();
    await h.settle(shared, 6000);
    state = await h.pageState(shared);
    h.check('customer B says "No thanks": stored for B on this device; nothing sent; nothing recorded on B\'s account', state.consent.subjects[`u:${B.id}`].status === 'denied' && claims(shared, sinceB).length === 0 && beacons(shared, sinceB).length === 0 && (await consentRows(B.id)).length === 0, state.consent.subjects);
    h.check('a "No" also becomes this browser\'s answer for visitors who are not signed in', state.consent.subjects.anon.status === 'denied', state.consent.subjects);
    h.check('on the explicit "No", Meta\'s cookie is removed from the browser', !state.cookies.includes('_fbp') && !state.cookies.includes('_fbc'), state.cookies);
    h.check('customer A\'s own yes on this browser is untouched', state.consent.subjects[`u:${A.id}`].status === 'granted', state.consent.subjects);
    h.check('customer B\'s order is still unreleased', !(await releasedOrderIds()).includes(data.orders['O12 customer B, paid before customer B allowed'].id));
    data.s8 = { releasedOnConsentingAgain: eventsA.length, releasedAfterConsentingAgain: eventsAfter.length, o13, o18 };
    await retire(shared);
  });

  // ------------------------------------------------------------------ S8b
  await scenario('S8b Shared browser nobody has answered on: customer A allows, signs out', async () => {
    const o17 = await insertOrder('O17 customer A, paid before using the shared tablet', { total: '1700.00' });
    const tablet = await h.newDevice(browser, 'shared-tablet');
    await h.signIn(tablet, A.email);
    h.check('customer A is asked on this browser too', await h.promptVisible(tablet, 30000));
    const since = h.now();
    await h.prompt(tablet).getByRole('button', { name: 'Allow' }).click();
    const firstClaim = await waitClaim(tablet, since);
    await h.settle(tablet, 2500);
    let state = await h.pageState(tablet);
    h.check('the order paid before this browser was asked is not released here, although the account had already consented elsewhere',
      firstClaim && firstClaim[0].answer.status === 'ok' && firstClaim[0].answer.events.length === 0 && !(await releasedOrderIds()).includes(o17) && state.standIn && state.standIn.sent.length === 0, firstClaim && firstClaim[0].answer);
    await h.sleep(1500);
    const o19 = await insertOrder('O19 customer A, paid after allowing on the shared tablet', { total: '1900.00' });
    const sinceOrder = h.now();
    await h.goto(tablet, '/dashboard');
    const claim = await waitClaim(tablet, sinceOrder);
    await h.settle(tablet, 2500);
    state = await h.pageState(tablet);
    const events = claim ? claim[0].answer.events : [];
    h.check('an order paid after allowing here is released here once', events.length === 1 && events[0].value === 1900 && (await releasedOrderIds()).includes(o19) && state.standIn && state.standIn.sent.length === 1, claim && claim[0].answer);
    h.check('Meta\'s cookie exists while customer A is consenting', state.cookies.includes('_fbp'), state.cookies);

    const sinceSignOut = h.now();
    await tablet.page.locator('button[title="Sign out"]').first().click();
    const signedOut = await waitFor(async () => !(await h.pageState(tablet)).hasToken, 30000);
    await h.settle(tablet, 6000);
    state = await h.pageState(tablet);
    h.check('customer A is signed out', Boolean(signedOut) && !state.hasToken);
    h.check('after sign-out: Meta\'s library is either gone from the page or has been told to stop', state.standIn === null || state.standIn.consent === 'revoked', state.standIn && { consent: state.standIn.consent, lastCalls: state.standIn.calls.slice(-2) });
    h.check('after sign-out: nothing is requested from Meta, nothing is claimed', h.metaRequests(tablet, sinceSignOut).length === 0 && claims(tablet, sinceSignOut).length === 0, { meta: h.metaRequests(tablet, sinceSignOut), claims: claims(tablet, sinceSignOut) });
    h.check('customer A\'s yes is not handed to the next visitor: the visitor has no answer on record', state.consent.subjects.anon === undefined && state.consent.subjects[`u:${A.id}`].status === 'granted', state.consent.subjects);
    h.check('after sign-out: Meta\'s cookie is removed, so it is not left for the next person', !state.cookies.includes('_fbp') && !state.cookies.includes('_fbc'), state.cookies);
    data.s8b = { libraryStillOnPageAfterSignOut: state.standIn !== null, urlAfterSignOut: state.url };

    const sinceVisit = h.now();
    await h.goto(tablet, '/');
    h.check('the next visitor (not signed in) is asked', await h.promptVisible(tablet, 30000));
    await h.settle(tablet, 5000);
    state = await h.pageState(tablet);
    h.check('before the visitor answers: no request to Meta, no fbq on the page', h.metaRequests(tablet, sinceVisit).length === 0 && !state.fbqDefined, h.metaRequests(tablet, sinceVisit));
    h.check('before the visitor answers: no Meta cookie in the browser', !state.cookies.includes('_fbp') && !state.cookies.includes('_fbc'), state.cookies);
    await h.shot(tablet, 'S8b-next-visitor-asked');
    await h.prompt(tablet).getByRole('button', { name: 'No thanks' }).click();
    await h.settle(tablet, 3000);
    state = await h.pageState(tablet);
    h.check('the visitor says "No thanks": still no Meta cookie and nothing was requested from Meta', !state.cookies.includes('_fbp') && h.metaRequests(tablet, sinceVisit).length === 0 && state.consent.subjects.anon.status === 'denied', { cookies: state.cookies, subjects: state.consent.subjects });
    await retire(tablet);
  });

  // ------------------------------------------------------------------ S9
  await scenario('S9 Meta\'s script is blocked (content blocker): the site works and no conversion is used up', async () => {
    const blocked = await h.newDevice(browser, 'B-browser-with-blocker', { blockScript: true });
    await h.signIn(blocked, B.email);
    h.check('customer B is asked on this browser', await h.promptVisible(blocked, 30000));
    const since = h.now();
    await h.prompt(blocked).getByRole('button', { name: 'Allow' }).click();
    await waitFor(() => scriptRequests(blocked, since).length > 0, 30000);
    const grant = await waitFor(() => answered(consentWrites(blocked, since))[0], 20000);
    h.check('customer B\'s consent is recorded on the account', grant && grant.status < 300 && grant.body.status === 'GRANTED' && grant.body.consentType === 'advertising_measurement', grant);
    await h.sleep(1500);
    const o20 = await insertOrder('O20 customer B, paid after allowing, while Meta\'s script is blocked', { customer: B.id, total: '4300.00' });
    await h.settle(blocked, 9000);
    let state = await h.pageState(blocked);
    const o12 = data.orders['O12 customer B, paid before customer B allowed'];
    h.check('the script request was made and blocked', scriptRequests(blocked).length >= 1 && scriptRequests(blocked).every((entry) => /blocked/.test(entry.answer)), scriptRequests(blocked));
    h.check('with the script blocked no claim is made, so the conversion is not used up', claims(blocked, since).length === 0 && !(await releasedOrderIds()).includes(o20), claims(blocked, since));
    h.check('nothing reaches facebook.com/tr', beacons(blocked).length === 0, beacons(blocked));
    h.check('the page keeps working: no uncaught error, navigation works', blocked.errors.length === 0, blocked.errors);
    const blockedBefore = scriptRequests(blocked).length;
    await h.goto(blocked, '/dashboard');
    await waitFor(() => scriptRequests(blocked).length > blockedBefore, 30000);
    await h.settle(blocked, 4000);
    h.check('the dashboard still loads with the blocker on, and the script is tried (and blocked) again', /\/dashboard/.test(blocked.page.url()) && scriptRequests(blocked).length > blockedBefore && scriptRequests(blocked).every((entry) => /blocked/.test(entry.answer)), scriptRequests(blocked).map((entry) => entry.answer));
    h.check('still no claim while blocked', claims(blocked, since).length === 0 && !(await releasedOrderIds()).includes(o20));
    await h.shot(blocked, 'S9-script-blocked');

    blocked.blockScript = false; // the customer switches the blocker off
    const sinceUnblocked = h.now();
    await h.goto(blocked, '/dashboard');
    const claim = await waitClaim(blocked, sinceUnblocked);
    await h.settle(blocked, 2500);
    state = await h.pageState(blocked);
    const events = claim ? claim[0].answer.events : [];
    h.check('once the script can load, the saved conversion — the order paid after consent — is released and sent exactly once',
      events.length === 1 && events[0].event === 'purchase' && events[0].value === 4300 && (await releasedOrderIds()).includes(o20) && state.standIn && state.standIn.sent.length === 1 && beacons(blocked, sinceUnblocked).length === 1, { answer: claim && claim[0].answer, sent: state.standIn && state.standIn.sent });
    h.check('customer B\'s order from before B allowed is not released, then or later', !(await releasedOrderIds()).includes(o12.id), await releasedOrderIds());
    blockedDevice = blocked;
  });

  // ------------------------------------------------------------------ S12
  await scenario('S12 No look-back: with the Pixel on for 200 hours, payments made before the customer allowed are never reported — 80 hours, 60 hours or one hour before', async () => {
    // The Pixel was switched on minutes ago, so "since activation" would hide the question. For this
    // scenario only, the stored activation time for purchases is moved back 200 hours directly in the
    // verification database (there is no API that can do this), so that only the consent moment decides.
    // Customer B allowed a few minutes ago (S9). Under the previous rule the 60-hour-old and the
    // one-hour-old payment would both have been reported now.
    const original = (await db.query(`select value from platform_settings where key = 'meta_pixel'`)).rows[0].value;
    await db.query(`update platform_settings set value = jsonb_set(value, '{activatedAt,purchase}', to_jsonb(to_char((now() at time zone 'utc') - interval '200 hours', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) where key = 'meta_pixel'`);
    const moved = (await db.query(`select value from platform_settings where key = 'meta_pixel'`)).rows[0].value;
    h.check('for this scenario the Pixel counts as switched on for purchases 200 hours ago', Date.now() - Date.parse(moved.activatedAt.purchase) > 199 * 3600000, moved.activatedAt);
    const o15 = await insertOrder('O15 customer B, paid 80 hours before now (before B allowed)', { customer: B.id, paidHoursAgo: 80, total: '7100.00' });
    const o16 = await insertOrder('O16 customer B, paid 60 hours before now (before B allowed)', { customer: B.id, paidHoursAgo: 60, total: '7200.00' });
    const o21 = await insertOrder('O21 customer B, paid 1 hour before now (before B allowed)', { customer: B.id, paidHoursAgo: 1, total: '7300.00' });
    const since = h.now();
    await h.goto(blockedDevice, '/dashboard');
    const claim = await waitClaim(blockedDevice, since);
    await h.settle(blockedDevice, 2500);
    const state = await h.pageState(blockedDevice);
    h.check('the claim is answered "ok, consent granted" with no events: nothing from before consent is released', claim && claim[0].answer.status === 'ok' && claim[0].answer.consent === 'granted' && claim[0].answer.events.length === 0, claim && claim[0].answer);
    const ids = await releasedOrderIds();
    h.check('server ledger: none of the three earlier payments is released — not the 60-hour-old one, not the one-hour-old one', !ids.includes(o15) && !ids.includes(o16) && !ids.includes(o21), { ids, o15, o16, o21 });
    h.check('nothing is sent to Meta on this page', beacons(blockedDevice, since).length === 0 && state.standIn && state.standIn.sent.length === 0, beacons(blockedDevice, since));
    const timesB = await consentTimes(B.id);
    const paid = await paidTimes([o15, o16, o21]);
    h.check('all three were paid before customer B\'s recorded consent', timesB && paid.length === 3 && paid.every((row) => row.paid_at < timesB.granted_at), { consent: timesB, paid });
    await db.query(`update platform_settings set value = $1::jsonb where key = 'meta_pixel'`, [JSON.stringify(original)]);
    const restored = (await db.query(`select value from platform_settings where key = 'meta_pixel'`)).rows[0].value;
    h.check('the activation time is put back afterwards', JSON.stringify(restored) === JSON.stringify(original), restored);
    await retire(blockedDevice);
  });

  // ------------------------------------------------------------------ S10
  await scenario('S10 A brand-new account: Sign Up is not reported (the account exists before it can consent); a booking confirmed after consent is', async () => {
    const email = `verify.${Date.now()}@example.test`;
    const registered = await call(null, 'POST', '/auth/register', { email, password: PASSWORD, firstName: 'Verification', lastName: 'Signup', countryCode: 'NG' });
    const userId = registered.data && registered.data.userId;
    if (!userId) {
      h.check('NOT RUN: registration through the API did not return a session in this environment', false, { status: registered.status, error: registered.error });
      return;
    }
    data.users.newAccount = { id: userId, email };
    const product = (await db.query('select id, vendor_id from products order by id limit 1')).rows[0];
    const appointment = async (label, status, days) => {
      const { rows } = await db.query(
        `insert into appointments (product_id, vendor_id, customer_id, slot_start, slot_end, ${status ? 'status, ' : ''}tenant_id)
         values ($1, $2, $3, now() + make_interval(days => $4::int), now() + make_interval(days => $4::int, hours => 1), ${status ? `'${status}', ` : ''}1) returning id, status`,
        [product.id, product.vendor_id, userId, days]);
      data.appointments[label] = rows[0];
      return rows[0];
    };
    const earlyConfirmed = await appointment('confirmedBeforeConsent', null, 2);
    await appointment('cancelledBeforeConsent', 'CANCELLED', 3);
    h.check('set-up: the admin has Sign Up and Booking switched on, and an appointment saved without a status is CONFIRMED',
      (await call(null, 'GET', '/analytics/meta-pixel/config')).data.events.sign_up === true && earlyConfirmed.status === 'CONFIRMED', earlyConfirmed);

    const device = await h.newDevice(browser, 'new-account-browser');
    await h.signIn(device, email);
    h.check('the new account is asked', await h.promptVisible(device, 30000));
    h.check('nothing is sent before it answers', device.meta.length === 0 && claims(device).length === 0);
    const since = h.now();
    await h.prompt(device).getByRole('button', { name: 'Allow' }).click();
    const first = await waitClaim(device, since);
    await h.settle(device, 2500);
    let state = await h.pageState(device);
    h.check('PROSPECTIVE ONLY: after "Allow" nothing is released — no Sign Up (the account was created before it could consent) and no Booking (confirmed before consent)',
      first && first[0].answer.status === 'ok' && first[0].answer.consent === 'granted' && first[0].answer.events.length === 0, first && first[0].answer);
    h.check('nothing is sent to Meta and nothing is recorded as released for this account', state.standIn && state.standIn.sent.length === 0 && beacons(device).length === 0 && (await released()).filter((row) => row.user_id === userId).length === 0, state.standIn && state.standIn.sent);
    const created = (await db.query(`select to_char(created_at, ${ISO}) as created_at from users where id = $1`, [userId])).rows[0];
    const timesNew = await consentTimes(userId);
    h.check('why Sign Up cannot be reported: the account\'s creation time is earlier than its consent time', created && timesNew && created.created_at < timesNew.granted_at, { accountCreated: created && created.created_at, consentGranted: timesNew && timesNew.granted_at });
    await h.shot(device, 'S10-new-account-after-allow-nothing-sent');

    await h.sleep(1500);
    const lateConfirmed = await appointment('confirmedAfterConsent', null, 4);
    await appointment('cancelledAfterConsent', 'CANCELLED', 5);
    const sinceBooking = h.now();
    await h.goto(device, '/dashboard');
    const claim = await waitClaim(device, sinceBooking);
    await h.settle(device, 2500);
    state = await h.pageState(device);
    const events = claim ? claim[0].answer.events : [];
    h.check('the server releases exactly one booking: the appointment confirmed after consent — not the earlier one, not the cancelled ones, and no sign-up', events.map((event) => event.event).join() === 'booking', claim && claim[0].answer);
    const sent = state.standIn ? state.standIn.sent : [];
    h.check('the browser sends one Schedule event with no parameters, and no CompleteRegistration', sent.length === 1 && sent[0].event === 'Schedule' && Object.keys(sent[0].params).length === 0 && !/CompleteRegistration/.test(JSON.stringify(state.standIn.calls)), sent);
    const ledger = (await released()).filter((row) => row.user_id === userId).map((row) => `${row.entity_type}:${row.entity_id}`);
    h.check('server ledger for this account: that one appointment only — no `user` row', JSON.stringify(ledger) === JSON.stringify([`appointment:${lateConfirmed.id}`]), ledger);
    await h.shot(device, 'S10-new-account-events');
    await retire(device);
  });

  // ------------------------------------------------------------------ S11
  await scenario('S11 Admin switches the Pixel off: everything stops for everyone', async () => {
    const page = admin.page;
    await h.goto(admin, '/dashboard/admin/settings');
    await page.locator('#meta-pixel-enabled').waitFor({ state: 'visible' });
    await waitFor(async () => (await page.locator('#meta-pixel-enabled').getAttribute('aria-checked')) === 'true', 20000);
    const since = h.now();
    await page.locator('#meta-pixel-enabled').click();
    await page.getByRole('button', { name: 'Save Meta Pixel settings' }).click();
    const put = await waitFor(() => h.apiCalls(admin, /admin\/meta-pixel$/, since).find((entry) => entry.method === 'PUT' && entry.done), 30000);
    h.check('switched off through the admin screen', put && put.status === 200 && put.body.enabled === false, put);
    const config = await call(null, 'GET', '/analytics/meta-pixel/config');
    h.check('public configuration is back to {"enabled":false}', JSON.stringify(config.data) === '{"enabled":false}', config.data);
    await insertOrder('O14 customer A, paid while the Pixel is off', { total: '6100.00' });
    const sinceReload = h.now();
    const consenting = await h.newDevice(browser, 'A-returning-browser');
    await consenting.context.addInitScript(([key, value]) => { try { window.localStorage.setItem(key, value); } catch (error) { /* ignore */ } }, ['wmpc:marketing-measurement-consent:v2', JSON.stringify({ v: 2, subjects: { [`u:${A.id}`]: { status: 'granted', at: new Date().toISOString(), policyVersion: 1 } } })]);
    await h.signIn(consenting, A.email);
    await h.settle(consenting, 8000);
    const state = await h.pageState(consenting);
    h.check('a consenting customer\'s browser loads nothing from Meta while the Pixel is off', consenting.meta.length === 0 && !state.fbqDefined, consenting.meta);
    h.check('no prompt, no claim, no consent request while off', !(await h.promptVisible(consenting, 1000)) && claims(consenting).length === 0 && consentReads(consenting).length === 0 && consentWrites(consenting).length === 0);
    const direct = await call(tokenA, 'POST', '/analytics/meta-pixel/conversions/claim', { pixelId: PIXEL_ID, deviceConsent: { userId: A.id, grantedAt: new Date().toISOString(), policyVersion: 1 } });
    h.check('API: a claim while off answers "disabled" and releases nothing', direct.status === 200 && direct.data.status === 'disabled' && direct.data.events.length === 0, direct.data);
    h.check('the order paid while off was not released', !(await releasedOrderIds()).includes(data.orders['O14 customer A, paid while the Pixel is off'].id));
    await h.shot(admin, 'S11-admin-switched-off');
    await retire(consenting);
    void sinceReload;
  });

  // ------------------------------------------------------------------ totals
  h.setScenario('Totals across the whole run');
  const everyDevice = allDevices.filter((device) => device.label !== CONTROL);
  const allMeta = h.log.filter((entry) => entry.kind === 'meta' && entry.device !== CONTROL);
  const hosts = [...new Set(allMeta.map((entry) => new URL(entry.url).host))].sort();
  h.check('Meta hosts contacted in the whole run: only connect.facebook.net (script) and www.facebook.com (/tr)', hosts.every((host) => host === 'connect.facebook.net' || host === 'www.facebook.com'), hosts);
  const beaconEvents = allMeta.filter((entry) => /facebook\.com\/tr/.test(entry.url)).map((entry) => entry.query.ev);
  h.check('the run actually exercised the Pixel (this guards the totals below against passing on an empty log)', beaconEvents.length >= 8 && everyDevice.length >= 10, { events: beaconEvents.length, browsers: everyDevice.length });
  const byName = beaconEvents.reduce((count, name) => ({ ...count, [name]: (count[name] || 0) + 1 }), {});
  h.check('events sent in the whole run: 7 Purchase, 1 Lead, 1 Schedule — and no CompleteRegistration, although the admin had Sign Up switched on', byName.Purchase === 7 && byName.Lead === 1 && byName.Schedule === 1 && Object.keys(byName).length === 3, byName);
  h.check('every event sent is one of the four allowed Meta events', beaconEvents.every((name) => ['CompleteRegistration', 'Lead', 'Purchase', 'Schedule'].includes(name)), beaconEvents);
  const eids = allMeta.filter((entry) => /facebook\.com\/tr/.test(entry.url)).map((entry) => entry.query.eid);
  h.check('no event id was sent twice, on any device', new Set(eids).size === eids.length, eids);
  const ledger = await released();
  h.check('no `user` (Sign Up) release record exists', !ledger.some((row) => row.entity_type === 'user' || row.metadata.event === 'sign_up'), ledger.map((row) => row.entity_type));
  // The decisive check for the whole run, straight from the database: every released record is dated
  // on or after the moment its own release record says consent took effect.
  const dated = (await db.query(`
    select a.id, a.entity_type, a.entity_id, a.metadata->'consent'->>'effectiveFrom' as effective_from,
           to_char(coalesce(o.paid_at, r.created_at, p.created_at), ${ISO}) as happened_at
      from audit_logs a
      left join orders o on a.entity_type = 'order' and o.id = a.entity_id
      left join marketplace_rfqs r on a.entity_type = 'marketplace_rfq' and r.id = a.entity_id
      left join appointments p on a.entity_type = 'appointment' and p.id = a.entity_id
     where a.action_type = 'meta_pixel_conversion_released' order by a.id`)).rows;
  h.check('PROSPECTIVE ONLY, for every release in the run: the order, request or booking is dated on or after the consent moment written in its release record',
    dated.length === ledger.length && dated.length >= 8 && dated.every((row) => row.effective_from && row.happened_at && row.happened_at >= row.effective_from), dated);
  h.check('every event sent matches one server release record, and every release was sent once', eids.length === ledger.length && ledger.every((row) => eids.includes(row.metadata.eventId)), { sent: eids.length, released: ledger.length });
  const thirdParty = everyDevice.flatMap((device) => device.thirdParty);
  h.check('no request to any third party other than Meta', thirdParty.length === 0, thirdParty.slice(0, 5));
  const pageErrors = everyDevice.flatMap((device) => device.errors.map((error) => ({ device: device.label, ...error })));
  h.check('no uncaught page error on any device', pageErrors.length === 0, pageErrors.slice(0, 5));
  const marketingRows = (await db.query("select count(*)::int n from consent_records where consent_type = 'marketing'")).rows[0].n;
  h.check('no `marketing` consent record was created by anything in this run', marketingRows === 0, marketingRows);

  const orders = Object.fromEntries(Object.entries(data.orders).map(([label, value]) => [label, { ...value, released: ledger.some((row) => row.entity_type === 'order' && row.entity_id === value.id) }]));
  const failed = h.save({
    browser: `Chromium ${version} (Playwright ${require(require('path').join(h.REPO, 'frontend', 'node_modules', 'playwright-core', 'package.json')).version}, headless)`,
    database: 'wmpc_verify (copy of the clean demo database; the demo database wmpc_local was not touched)',
    metaLibrary: 'STAND-IN (fbevents-stand-in.js) — Meta\'s hosts are not reachable from the sandbox',
    pixelId: `${PIXEL_ID} (placeholder)`,
    noticeText: data.noticeText,
    orders,
    rfqs: data.rfqs,
    refunds: data.refunds,
    releaseTimes: dated,
    adminSignUpNote: data.adminSignUpNote,
    appointments: data.appointments,
    releaseLedger: ledger.map((row) => ({ userId: row.user_id, tenantId: row.tenant_id, entity: `${row.entity_type}:${row.entity_id}`, event: row.metadata.event, eventId: row.metadata.eventId, value: row.metadata.value, currency: row.metadata.currency, consent: row.metadata.consent })),
    consentRecords: { customerA: await consentRows(A.id), customerB: await consentRows(B.id) },
    observations: { s3LibraryStillOnPageAfterSignIn: data.s3LibraryOnPageAfterSignIn, s4Timeline: data.s4Timeline, s8: data.s8, s8b: data.s8b, newAccount: data.users.newAccount },
    control: 'Scenario C0 injects a Meta script, an event and a third-party request on purpose to prove the detectors work. Its browser is excluded from the totals and from metaRequests below; its requests are in network-log.json, labelled with the control browser name.',
    metaRequests: allMeta.map((entry) => ({ t: entry.t, device: entry.device, scenario: entry.scenario, url: entry.url, answer: entry.answer })),
  });
  console.log(`\n${h.checks.length - failed.length}/${h.checks.length} checks passed`);
  for (const item of failed) console.log('FAILED:', item.scenario, '—', item.name);
  await browser.close();
  await db.end();
  process.exit(failed.length ? 1 : 0);
})().catch((error) => { console.error('FATAL', error); try { h.save({ fatal: String(error) }); } catch { /* ignore */ } process.exit(2); });
