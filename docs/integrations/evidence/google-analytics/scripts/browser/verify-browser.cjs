// WMPC Google Analytics 4 — verification in a real browser. How to run it: ../../README.md
//
// Chromium, driven by Playwright, against the real website (production build) and the real API on a
// SEPARATE database (wmpc_verify, a copy of the clean demo database). People act through the site's
// own pages: the sign-in form, the consent prompt, the Privacy page, the admin settings card.
// Orders and products are written straight into the verification database, because paying for an
// order needs a payment provider.
//
// GOOGLE IS NOT INVOLVED. Google's hosts cannot be reached from the verification sandbox. Requests
// for Google's tag are answered with the labelled stand-in in google-tag-stand-in.js, and what the
// stand-in "sends" is answered locally. So this shows what WMPC's pages ask of Google's tag, in a
// real browser: when the script is requested, what is handed over, and what is not. It shows nothing
// about Google's own tag or about what Google records. That needs the console runbook
// (docs/integrations/google-analytics-console-runbook.md), which has not been run.
//
// Visitor Intelligence (the site's own visitor statistics, from main) is used as it is. Its "consent
// required" setting is switched through its own API for one scenario and put back afterwards.
//
// Google Ads and the Meta Pixel (both main's code, not part of this change) are off, as delivered,
// except in the scenarios that are about them: each is switched on through its own API with a
// placeholder ID and switched off again. Google Ads matters here because it uses the same Google
// tag on the page under another permission — the advertising one, which the Meta Pixel's question
// asks for.
const crypto = require('crypto');
const h = require('./harness.cjs');
const { connect } = require('../e2e/db.cjs');

const API = process.env.WMPC_API || 'http://127.0.0.1:5000/api/v1';
const ID = 'G-VERIFY00001';        // placeholder: not a real Measurement ID
const ADS_ID = 'AW-123456789';     // placeholder: not a real Google Ads conversion ID
// For working on one scenario: WMPC_ONLY=B2,B10 runs only the scenarios whose names start that way
// (B2 switches Google Analytics on, so most others need it). Such a run is marked `partial`, its
// totals do not hold, and it exits with code 3 whatever it found: a partial run is not evidence.
const ONLY = (process.env.WMPC_ONLY || '').split(',').map((part) => part.trim()).filter(Boolean);
const STREAM_COOKIE = '_ga_VERIFY00001';
const PASSWORD = 'Password123!';   // public demo-seed password
const A = { id: 1, email: 'customer@windels.test' };
const VENDOR_ID = 3;
const TENANT = 1;
const SECRETS = ['someone@example.test', 'someone%40example.test', 'SECRET123', 'abc123token', 'windels.test', 'GA-BROWSER-'];
const EXCLUDED = /^\/(pharmacy|health|admin|dashboard\/admin|dashboard\/super-admin|reset-password|invoice|track)(\/|$)/;

const data = { orders: {}, timings: {}, devices: {} };
let db;
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const all = async (sql, params) => (await db.query(sql, params)).rows;
const ledger = () => all(`select id, user_id, entity_id, metadata from audit_logs where action_type = 'google_analytics_event_released' order by id`);

async function call(token, method, route, body) {
  const response = await fetch(API + route, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await response.json(); } catch { /* empty */ }
  return { status: response.status, data: json && json.data, error: json && json.error };
}
async function login(email) {
  const result = await call(null, 'POST', '/auth/login', { email, password: PASSWORD });
  if (!result.data || !result.data.accessToken) throw new Error(`login failed for ${email}: ${result.status}`);
  return result.data.accessToken;
}

(async () => {
  db = await connect();
  if ((await ledger()).length !== 0) throw new Error('the verification database is not clean: run ../e2e/reset-db.cjs first');
  if (await one(`select 1 from platform_settings where key = 'google_analytics'`)) throw new Error('Google Analytics has been configured in this database before: run ../e2e/reset-db.cjs first');

  // ---- fixtures written straight into the database -------------------------------------------------
  const product = async (name, price) => (await one(
    `insert into products (vendor_id, name, slug, price, tenant_id) values ($1, $2, $3, $4, $5) returning id`,
    [VENDOR_ID, name, `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomBytes(3).toString('hex')}`, price, TENANT])).id;
  const kettle = await product('Browser Run Kettle', '2500.00');
  const lamp = await product('Browser Run Desk Lamp', '1200.00');
  const medicine = await product('Browser Run Pain Relief 500mg', '800.00');
  await db.query(`insert into healthcare_medicines (product_id, provider_id, medicine_type, tenant_id) values ($1, 1, 'OTC', $2)`, [medicine, TENANT]);
  const KETTLE = { product: kettle, name: 'Browser Run Kettle', price: 2500, quantity: 1 };
  const LAMP = { product: lamp, name: 'Browser Run Desk Lamp', price: 1200, quantity: 2 };
  const MEDICINE = { product: medicine, name: 'Browser Run Pain Relief 500mg', price: 800, quantity: 1 };
  let orderSeq = 0;
  const order = async (label, customer, lines) => {
    orderSeq += 1;
    const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0).toFixed(2);
    const number = `GA-BROWSER-${Date.now()}-${orderSeq}`;
    const id = (await one(
      `insert into orders (order_number, customer_id, vendor_id, subtotal, total_amount, payment_method, status, paid_at, currency, is_demo, tenant_id)
       values ($1, $2, $3, $4, $4, 'WALLET', 'PAID'::"OrderStatus", (now() at time zone 'utc'), 'NGN', false, $5) returning id`, [number, customer, VENDOR_ID, total, TENANT])).id;
    for (const line of lines) {
      await db.query(`insert into order_items (order_id, product_id, product_name, quantity, unit_price, total_price, tenant_id) values ($1, $2, $3, $4, $5, $6, $7)`,
        [id, line.product, line.name, line.quantity, line.price.toFixed(2), (line.price * line.quantity).toFixed(2), TENANT]);
    }
    data.orders[label] = { id, number, total: Number(total), customer, items: lines.length, released: false };
    return data.orders[label];
  };

  const superAdmin = await login('superadmin@windels.test');
  const publicConfig = async () => (await call(null, 'GET', '/analytics/google-analytics/config')).data;
  const visitorConfig = async (patch) => call(superAdmin, 'PUT', '/visitor-intelligence/config', patch);

  const browser = await h.launch();
  const devices = [];
  const device = async (label, options) => {
    const made = await h.newDevice(browser, label, options);
    made.allowedAt = null;
    devices.push(made);
    return made;
  };
  const scenario = async (name, body) => {
    if (ONLY.length > 0 && !ONLY.some((prefix) => name.startsWith(prefix))) return;
    h.setScenario(name);
    try { await body(); } catch (error) { h.check('the scenario ran to its end', false, String((error && error.stack) || error).slice(0, 900)); }
  };
  const button = (locator, name) => locator.getByRole('button', { name, exact: true });
  const allow = async (target) => { target.allowedAt = h.now(); await button(h.prompt(target), 'Allow').click(); };
  const pageViews = (target, since = 0) => h.hits(target, since).filter((hit) => hit.event === 'page_view');
  const named = (target, name, since = 0) => h.hits(target, since).filter((hit) => hit.event === name);
  const everything = (hit) => JSON.stringify([hit.url, hit.params, hit.location, hit.referrer, hit.title]);
  /** Entries of Google's queue that are this integration's: anything naming its property or its group, and any config, js or event. */
  const ours = (queue) => (queue || []).filter((entry) => {
    const text = JSON.stringify(entry);
    return text.includes('wmpc_analytics') || text.includes('"G-') || (Array.isArray(entry) && ['config', 'event', 'js'].includes(entry[0]));
  });
  /** What Google Ads' code (main) writes while switched off: updates that deny all four types, and its own advertising switch set to false. */
  const deniesEverything = (entry) => Array.isArray(entry) && ((entry[0] === 'consent' && entry[1] === 'update' && Object.keys(entry[2]).length === 4 && Object.values(entry[2]).every((value) => value === 'denied'))
    || (entry[0] === 'set' && entry[1] === 'allow_ad_personalization_signals' && entry[2] === false));
  const tally = (queue) => { const counts = {}; for (const entry of queue || []) { const key = Array.isArray(entry) ? `${entry[0]} ${typeof entry[1] === 'string' ? entry[1] : ''}`.trim() : 'not a command'; counts[key] = (counts[key] || 0) + 1; } return counts; };
  /** Watch for `ms` whether something ever shows. */
  const everVisible = async (locator, ms) => {
    const until = Date.now() + ms;
    while (Date.now() < until) { if (await h.isVisible(locator)) return true; await h.sleep(200); }
    return false;
  };

  // =================================================================================================
  await scenario('C0 Control: the harness notices a page that loads Google\'s tag unasked and lets it report by itself', async () => {
    // Not WMPC's behaviour: the test itself does the forbidden things, to show they would be seen.
    const control = await h.newDevice(browser, 'control');
    await h.goto(control, '/?email=someone%40example.test');
    await control.page.evaluate(() => {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag() { window.dataLayer.push(arguments); }; // eslint-disable-line prefer-rest-params
      window.gtag('js', new Date());
      window.gtag('config', 'G-CONTROL00001');
      const script = document.createElement('script');
      script.src = 'https://www.googletagmanager.com/gtag/js?id=G-CONTROL00001';
      document.head.appendChild(script);
    });
    await h.waitFor(() => h.hits(control).length > 0, 10000);
    const hit = h.hits(control)[0];
    h.check('a request for Google\'s script is seen and logged', h.scripts(control).length === 1 && h.scripts(control)[0].id === 'G-CONTROL00001', h.scripts(control));
    h.check('a page view that Google\'s tag sends by itself is seen, with the browser\'s own address — query string included', Boolean(hit) && hit.automatic === true && /email=someone%40example\.test/.test(hit.location || ''), hit);
    h.check('…and is recognised as carrying personal data', Boolean(hit) && SECRETS.some((secret) => everything(hit).includes(secret)), hit && hit.location);
    data.devices.control = { google: control.google.length };
    await control.context.close();
  });

  // =================================================================================================
  let visitorOff;
  await scenario('B1 Before it is switched on: nothing of Google, nothing asked', async () => {
    visitorOff = await device('visitor (Google Analytics off)');
    await h.goto(visitorOff, '/');
    await h.sleep(6000);
    const home = await h.pageState(visitorOff);
    const promptOnHome = await h.isVisible(h.prompt(visitorOff));
    await h.navigate(visitorOff, '/products');
    await h.sleep(1500);
    const promptOnProducts = await h.isVisible(h.prompt(visitorOff));
    await h.goto(visitorOff, '/privacy');
    await h.sleep(2500);
    const privacy = await h.pageState(visitorOff);
    const policy = (await visitorOff.page.locator('main, body').first().innerText()).replace(/\s+/g, ' ');

    h.check('no request to any host of Google\'s tag on three pages', h.googleRequests(visitorOff).length === 0, h.googleRequests(visitorOff));
    h.check('nothing of this integration exists on the page: no command in Google\'s queue, no off switch, no Google Analytics cookie', ours(home.queue).length === 0 && Object.keys(home.switches).length === 0 && h.gaCookies(home.cookies).length === 0
      && ours(privacy.queue).length === 0 && Object.keys(privacy.switches).length === 0, { home: { ours: ours(home.queue), switches: home.switches, cookies: home.cookies }, privacy: { ours: ours(privacy.queue), switches: privacy.switches } });
    h.observe('Google\'s queue exists on every page all the same: Google Ads\' code (main), although switched off, writes to it on every page', { home: tally(home.queue), privacy: tally(privacy.queue) });
    h.check('…and what it writes there while switched off grants nothing: every entry denies all four consent types or sets its own advertising switch to false', (home.queue || []).length > 0 && (home.queue || []).every(deniesEverything) && (privacy.queue || []).every(deniesEverything),
      (home.queue || []).filter((entry) => !deniesEverything(entry)));
    h.check('nobody is asked', !promptOnHome && !promptOnProducts && !(await h.isVisible(h.prompt(visitorOff))));
    const configCalls = h.apiCalls(visitorOff, /\/analytics\/google-analytics\/config$/);
    h.check('the page asked whether it is on, was told no, and asked for nothing else', configCalls.length >= 1 && configCalls.every((entry) => entry.status === 200 && entry.answer && entry.answer.enabled === false)
      && h.apiCalls(visitorOff, /\/analytics\/google-analytics\/(events|products)/).length === 0 && h.apiCalls(visitorOff, /consent-center/).length === 0, configCalls.map((entry) => entry.answer));
    h.check('the Privacy Policy has its Google Analytics section, and says it is about Google Analytics only', /This section is about Google Analytics only\./.test(policy) && /we use Google Analytics — but only if you allow it/.test(policy), policy.slice(0, 200));
    h.check('…and shows no Allow / Turn off control while it is off', !(await h.isVisible(h.preference(visitorOff))));
    const tracked = h.apiCalls(visitorOff, /visitor-intelligence\/track$/);
    h.observe('Visitor Intelligence, as delivered on main, records these page visits without asking', { requests: tracked.length, stored: tracked.filter((entry) => entry.answer && entry.answer.stored === true).length, consentSent: tracked.filter((entry) => entry.body && entry.body.consent).length });
  });

  // =================================================================================================
  let admin;
  await scenario('B2 An admin switches it on, on the settings page', async () => {
    admin = await device('admin');
    await h.signIn(admin, 'admin@windels.test', PASSWORD, '/admin/login');
    await h.goto(admin, '/dashboard/admin/settings');
    const page = admin.page;
    await page.locator('#google-analytics-measurement-id').waitFor({ state: 'visible' });
    await page.locator('#google-analytics-measurement-id').scrollIntoViewIfNeeded();
    const before = ((await page.getByTestId('google-analytics-status').textContent()) || '').trim();
    h.check('the settings card is on Admin → Settings and says nothing is loaded for anyone', /Not configured — nothing is loaded for anyone/.test(before), before);

    await page.locator('#google-analytics-measurement-id').fill('UA-12345-1');
    await button(page, 'Save Google Analytics settings').click();
    await h.sleep(1500);
    const refused = await publicConfig();
    h.check('an ID that is not a GA4 Measurement ID is refused: nothing is switched on', refused && refused.enabled === false && h.apiCalls(admin, /admin\/google-analytics$/).filter((entry) => entry.method === 'PUT' && entry.status === 200).length === 0,
      { config: refused, alert: await page.getByRole('alert').allTextContents().catch(() => []) });

    await page.locator('#google-analytics-measurement-id').fill(ID);
    if ((await page.locator('#google-analytics-enabled').getAttribute('aria-checked')) !== 'true') await page.locator('#google-analytics-enabled').click();
    const since = h.now();
    await button(page, 'Save Google Analytics settings').click();
    await h.waitFor(() => h.apiCalls(admin, /admin\/google-analytics$/, since).some((entry) => entry.method === 'PUT' && entry.done), 20000);
    const put = h.apiCalls(admin, /admin\/google-analytics$/, since).find((entry) => entry.method === 'PUT');
    const config = await publicConfig();
    h.check('saving through the page switches it on for the site', Boolean(put) && put.status === 200 && config && config.enabled === true && config.measurementId === ID && config.gtmContainerId === null,
      { status: put && put.status, config });
    h.check('the public configuration holds four things and nothing else', config && Object.keys(config).sort().join() === 'consentVersion,enabled,gtmContainerId,measurementId', config && Object.keys(config));
    await h.sleep(800);
    await page.locator('#google-analytics-measurement-id').scrollIntoViewIfNeeded();
    data.statusAfterSave = ((await page.getByTestId('google-analytics-status').textContent()) || '').trim();
    const card = ((await page.locator('#google-analytics-measurement-id').locator('xpath=ancestor::*[.//*[@data-testid="google-analytics-status"]][1]').innerText().catch(() => '')) || '').replace(/\s+/g, ' ');
    h.check('the card then says it loads for visitors who allow Google Analytics, and that Visitor Analytics is a separate feature', /loads for visitors who allow Google Analytics/.test(data.statusAfterSave) && /Visitor Analytics, the site.s own statistics, is a separate feature/.test(card), { status: data.statusAfterSave, card: card.slice(-260) });
    await h.shot(admin, 'B2-admin-settings-switched-on');

    // The admin's own pages are a staff area.
    await h.goto(admin, '/dashboard/admin/settings');
    await h.sleep(4500);
    const state = await h.pageState(admin);
    h.check('on the admin\'s own pages nothing is asked and nothing of Google is requested', !(await h.isVisible(h.prompt(admin))) && h.googleRequests(admin).length === 0, h.googleRequests(admin));
    h.check('…and the property is switched off there for this browser', state.switches[`ga-disable-${ID}`] === true, state.switches);

    await h.goto(admin, '/dashboard/admin/google-analytics');
    await page.getByText('Reports are not available yet').waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
    const dashboard = await page.getByTestId('google-analytics-coverage').innerText().catch(() => '');
    const whole = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    h.check('the dashboard page says how every page of the site is treated', /All 339 pages of this site are classified/.test(whole) && /77/.test(dashboard), dashboard.replace(/\s+/g, ' ').slice(0, 300));
    h.check('…that reports need a property ID and a key, and that its figures will not match Visitor Analytics', /Reports are not available yet/.test(whole) && /they will not match Visitor Analytics, the site.s own statistics/.test(whole), whole.slice(whole.indexOf('Google Analytics'), whole.indexOf('Google Analytics') + 300));
    await h.shot(admin, 'B2-admin-dashboard-no-key');
  });

  // =================================================================================================
  await scenario('B3 A visitor is asked first, and "No thanks" is the end of it', async () => {
    const visitor = await device('visitor who says no');
    const started = Date.now();
    await h.goto(visitor, '/');
    const asked = await h.visible(h.prompt(visitor), 20000);
    data.timings.promptAfterLoadMs = Date.now() - started;
    h.check('the question appears — after Visitor Intelligence has had its three seconds to say whether it asks first', asked && data.timings.promptAfterLoadMs >= 3000, data.timings.promptAfterLoadMs);
    const text = ((await h.prompt(visitor).innerText().catch(() => '')) || '').replace(/\s+/g, ' ');
    h.check('it asks about Google Analytics by name, and "analytics" never stands alone in it', /Allow Google Analytics\?/.test(text) && !/(?<!Google )\banalytics\b/i.test(text) && /Your answer is about Google Analytics only/.test(text), text.slice(0, 160));
    h.check('Visitor Intelligence\'s own bar is not on the screen (it records without asking)', !(await h.isVisible(h.bar(visitor))));
    const waiting = await h.pageState(visitor);
    h.check('before any answer: no request to Google, no Google Analytics cookie, no script tag, and nothing of this integration in Google\'s queue', h.googleRequests(visitor).length === 0 && h.gaCookies(waiting.cookies).length === 0 && ours(waiting.queue).length === 0 && waiting.googleScriptTags.length === 0,
      { google: h.googleRequests(visitor).length, cookies: waiting.cookies, ours: ours(waiting.queue) });
    h.check('…and the property is already switched off for this browser', waiting.switches[`ga-disable-${ID}`] === true, waiting.switches);
    await h.shot(visitor, 'B3-visitor-asked');

    await h.navigate(visitor, '/pharmacy');
    const goneOnPharmacy = await h.hidden(h.prompt(visitor), 5000);
    await h.navigate(visitor, '/products');
    const backSince = Date.now();
    const back = await h.visible(h.prompt(visitor), 5000);
    h.check('nobody is asked on a pharmacy page; the question is back on the next page that may be measured', goneOnPharmacy && back, { goneOnPharmacy, back, backAfterMs: Date.now() - backSince });

    await button(h.prompt(visitor), 'No thanks').click();
    const closed = await h.hidden(h.prompt(visitor), 5000);
    const refused = await h.pageState(visitor);
    h.check('"No thanks" closes the question and is kept on this device', closed && refused.consent && refused.consent.subjects && refused.consent.subjects.anon && refused.consent.subjects.anon.status === 'denied' && refused.consent.subjects.anon.policyVersion === 1, refused.consent);
    await h.goto(visitor, '/');
    const again = await everVisible(h.prompt(visitor), 8000);
    await h.navigate(visitor, '/products');
    await h.sleep(1500);
    const after = await h.pageState(visitor);
    h.check('after a reload and another page: not asked again, nothing requested from Google, still switched off', !again && h.googleRequests(visitor).length === 0 && after.switches[`ga-disable-${ID}`] === true && h.gaCookies(after.cookies).length === 0,
      { again, google: h.googleRequests(visitor).length, switches: after.switches });
    h.check('nothing was stored on the server for a visitor who is not signed in', h.apiCalls(visitor, /consent-center/).length === 0, h.apiCalls(visitor, /consent-center/).length);
  });

  // =================================================================================================
  await scenario('B4 A visitor allows: one script, cleaned addresses, excluded pages, and "Turn off"', async () => {
    const visitor = await device('visitor who allows');
    await h.goto(visitor, '/?utm_source=newsletter&email=someone%40example.test&token=abc123token');
    await h.visible(h.prompt(visitor), 20000);
    const beforeAllow = h.googleRequests(visitor).length;
    await allow(visitor);
    await h.waitFor(() => pageViews(visitor).length >= 1, 15000);
    await h.sleep(1500);
    const state = await h.pageState(visitor);
    const loaded = h.scripts(visitor);
    h.check('nothing was requested from Google before "Allow"; after it, Google\'s script is requested once, for the configured ID', beforeAllow === 0 && loaded.length === 1 && loaded[0].id === ID && loaded[0].path === '/gtag/js', { beforeAllow, loaded });
    h.check('the question closes', await h.hidden(h.prompt(visitor), 5000));
    const commands = (state.standIn && state.standIn.commands) || [];
    const TYPES = ['ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage'];
    const consentCommands = commands.filter((command) => command[0] === 'consent');
    const defaults = consentCommands.filter((command) => command[1] === 'default');
    // This integration's own updates name analytics storage and nothing else; Google Ads' name all four.
    const own = consentCommands.filter((command) => command[1] === 'update' && Object.keys(command[2]).join() === 'analytics_storage');
    const theirs = consentCommands.filter((command) => command[1] === 'update' && Object.keys(command[2]).length > 1);
    h.check('Consent Mode: one default, with everything denied; after it this integration grants analytics storage, and writes no other type',
      defaults.length === 1 && TYPES.every((type) => defaults[0][2][type] === 'denied') && own.length >= 1 && own.every((command) => command[2].analytics_storage === 'granted')
      && consentCommands.indexOf(defaults[0]) < consentCommands.indexOf(own[0]), { defaults, own });
    h.check('no command from anybody grants an advertising type', consentCommands.every((command) => ['ad_storage', 'ad_user_data', 'ad_personalization'].every((type) => command[2][type] === undefined || command[2][type] === 'denied')),
      consentCommands.filter((command) => ['ad_storage', 'ad_user_data', 'ad_personalization'].some((type) => command[2][type] === 'granted')));
    h.check('Google Ads\' code, although switched off, has denied analytics storage in the shared queue; the last word there is nevertheless this integration\'s grant',
      theirs.length >= 1 && theirs.every((command) => command[2].analytics_storage === 'denied') && consentCommands[consentCommands.length - 1] === own[own.length - 1] && state.standIn.consent.analytics_storage === 'granted',
      { theirs: theirs.length, own: own.length, last: consentCommands[consentCommands.length - 1], now: state.standIn && state.standIn.consent });
    h.observe('The order in Google\'s queue when its script arrives: Google Ads\' denials (main) come before anybody\'s default', commands.map((command) => `${command[0]} ${typeof command[1] === 'string' ? command[1] : ''}`.trim()));
    const configs = commands.filter((command) => command[0] === 'config');
    h.check('the property is configured in its own group, told not to send page views itself, with Google\'s advertising features off',
      configs.length >= 1 && configs.every((command) => command[1] === ID && command[2].groups === 'wmpc_analytics' && command[2].send_page_view === false && command[2].allow_google_signals === false && command[2].allow_ad_personalization_signals === false), configs);
    h.check('no user id is set, and nothing global except Google Ads\' own advertising switch (main), set to false', commands.filter((command) => command[0] === 'set').every((command) => command[1] === 'allow_ad_personalization_signals' && command[2] === false)
      && commands.every((command) => !/"user_id"|"user_properties"|"user_data"/.test(JSON.stringify(command))), commands.filter((command) => command[0] === 'set'));
    const first = pageViews(visitor);
    h.check('the page that is open is reported once, as a cleaned address: the campaign tag is kept, the email address and the token are not',
      first.length === 1 && first[0].to === ID && first[0].location === `${h.ORIGIN}/?utm_source=newsletter` && first[0].title === 'Home' && first[0].automatic === false, first.map((hit) => ({ location: hit.location, title: hit.title, referrer: hit.referrer })));
    h.check('the hit goes out with analytics allowed and advertising denied', first.length === 1 && first[0].gcs === 'G101' && first[0].consent && first[0].consent.ad_user_data === 'denied' && first[0].consent.ad_personalization === 'denied', first[0] && { gcs: first[0].gcs, consent: first[0].consent });
    h.check('Google Analytics\' cookies exist now, and the property is no longer switched off', state.cookies.includes('_ga') && state.cookies.includes(STREAM_COOKIE) && state.switches[`ga-disable-${ID}`] === false, { cookies: state.cookies, switches: state.switches });

    let since = h.now();
    await h.navigate(visitor, '/products');
    await h.waitFor(() => pageViews(visitor, since).length >= 1, 15000);
    await h.sleep(1200);
    const second = pageViews(visitor, since);
    h.check('moving to another page reports that page once — and requests no second script', second.length === 1 && second[0].location === `${h.ORIGIN}/products` && h.scripts(visitor).length === 1,
      { views: second.map((hit) => hit.location), scripts: h.scripts(visitor).length });
    h.check('…with the previous page as the referrer, exactly as that page was reported', second.length === 1 && second[0].referrer === first[0].location, second[0] && second[0].referrer);

    since = h.now();
    await h.navigate(visitor, '/search?q=someone%40example.test');
    await h.waitFor(() => pageViews(visitor, since).length >= 1, 15000);
    await h.sleep(2500);
    const searched = h.hits(visitor, since);
    h.check('a search for an email address: the page is reported without the query, and the search term is not reported at all',
      pageViews(visitor, since).length === 1 && pageViews(visitor, since)[0].location === `${h.ORIGIN}/search` && named(visitor, 'search', since).length === 0 && searched.every((hit) => !SECRETS.some((secret) => everything(hit).includes(secret))),
      searched.map((hit) => ({ event: hit.event, location: hit.location, term: hit.params && hit.params.search_term })));

    since = h.now();
    await h.navigate(visitor, '/pharmacy');
    await h.sleep(2500);
    const onPharmacy = await h.pageState(visitor);
    h.check('on a pharmacy page nothing is reported and the property is switched off', h.hits(visitor, since).length === 0 && onPharmacy.switches[`ga-disable-${ID}`] === true, { hits: h.hits(visitor, since).map((hit) => hit.event), switches: onPharmacy.switches });
    since = h.now();
    await h.navigate(visitor, '/products');
    await h.waitFor(() => pageViews(visitor, since).length >= 1, 15000);
    const resumed = await h.pageState(visitor);
    const afterPharmacy = pageViews(visitor, since);
    h.check('leaving it switches the property back on; the pharmacy page is not named as the referrer', afterPharmacy.length === 1 && resumed.switches[`ga-disable-${ID}`] === false && !/pharmacy/.test(afterPharmacy[0].referrer || ''), afterPharmacy.map((hit) => ({ location: hit.location, referrer: hit.referrer })));

    const walked = await h.pageState(visitor);
    const walkedConsent = ((walked.standIn && walked.standIn.commands) || []).filter((command) => command[0] === 'consent');
    const denials = walkedConsent.filter((command) => command[1] === 'update' && Object.keys(command[2]).length > 1 && command[2].analytics_storage === 'denied').length;
    h.check('over these pages Google Ads\' code took analytics storage away again on every one of them, and every hit still went out with it granted',
      denials > theirs.length && h.hits(visitor).length >= 4 && h.hits(visitor).every((hit) => hit.consent && hit.consent.analytics_storage === 'granted'), { denialsAtFirst: theirs.length, denialsNow: denials, hits: h.hits(visitor).length });

    since = h.now();
    const scriptsBefore = h.scripts(visitor).length;
    await h.goto(visitor, '/reset-password?token=SECRET123');
    await h.sleep(4000);
    const onReset = await h.pageState(visitor);
    h.check('a page opened from a personal link: Google\'s script is not even requested, nothing is reported, the property is switched off',
      h.scripts(visitor).length === scriptsBefore && h.hits(visitor, since).length === 0 && onReset.switches[`ga-disable-${ID}`] === true && onReset.googleScriptTags.length === 0, { scripts: h.scripts(visitor).length - scriptsBefore, switches: onReset.switches });

    since = h.now();
    await h.goto(visitor, '/privacy');
    await h.waitFor(() => pageViews(visitor, since).length >= 1, 15000);
    const control = h.preference(visitor);
    await control.scrollIntoViewIfNeeded();
    const allowedText = ((await control.innerText()) || '').replace(/\s+/g, ' ');
    h.check('a full page load with a "yes" on record loads the script at once and reports the page', h.scripts(visitor, since).length === 1 && pageViews(visitor, since).length === 1 && pageViews(visitor, since)[0].location === `${h.ORIGIN}/privacy`, pageViews(visitor, since).map((hit) => hit.location));
    h.check('the Privacy page shows the choice, by name', /Allowed on this device\./.test(allowedText) && /^Google Analytics/.test(allowedText) && !/(?<!Google )\banalytics\b/i.test(allowedText), allowedText.slice(0, 120));
    await h.shot(visitor, 'B4-privacy-allowed');

    since = h.now();
    await button(control, 'Turn off').click();
    await h.waitFor(async () => /Turned off on this device\./.test((await control.innerText().catch(() => '')) || ''), 8000);
    await h.sleep(800);
    const off = await h.pageState(visitor);
    h.check('"Turn off" switches the property off at once and removes Google Analytics\' cookies from the browser', off.switches[`ga-disable-${ID}`] === true && h.gaCookies(off.cookies).length === 0 && h.gaCookies(off.documentCookies).length === 0, { switches: off.switches, cookies: off.cookies });
    const last = (off.standIn && off.standIn.commands.filter((command) => command[0] === 'consent').pop()) || null;
    h.check('…and tells Google\'s tag that analytics storage is denied', Boolean(last) && last[1] === 'update' && last[2].analytics_storage === 'denied', last);
    await h.shot(visitor, 'B4-privacy-turned-off');
    await h.navigate(visitor, '/products');
    await h.sleep(2500);
    const hitsAfterOff = h.hits(visitor, since);
    since = h.now();
    await h.goto(visitor, '/');
    await h.sleep(5000);
    const reloaded = await h.pageState(visitor);
    h.check('after it nothing more is reported — on the open page, on the next one, or after a reload, which requests no script',
      hitsAfterOff.length === 0 && h.googleRequests(visitor, since).length === 0 && !(await h.isVisible(h.prompt(visitor))) && h.gaCookies(reloaded.cookies).length === 0, { hitsAfterOff: hitsAfterOff.map((hit) => hit.event), afterReload: h.googleRequests(visitor, since).length });
  });

  // =================================================================================================
  let laptop;
  await scenario('B5 A signed-in customer: asked for themselves, the choice kept with the account, a purchase reported once', async () => {
    laptop = await device('customer A, laptop');
    await h.signIn(laptop, A.email);
    await h.goto(laptop, '/');
    await order('O1 paid before A allowed', A.id, [KETTLE]);
    const asked = await h.visible(h.prompt(laptop), 20000);
    h.check('the customer is asked, and nothing was requested from Google before the answer', asked && h.googleRequests(laptop).length === 0, h.googleRequests(laptop).length);
    await h.sleep(1100);
    let since = h.now();
    await allow(laptop);
    await h.waitFor(() => h.apiCalls(laptop, /events\/claim$/, since).some((entry) => entry.done), 25000);
    await h.sleep(1500);
    const write = h.apiCalls(laptop, /consent-center\/consents$/, since).filter((entry) => entry.method === 'POST');
    const row = await one(`select status, version, tenant_id from consent_records where user_id = $1 and consent_type = 'google_analytics_measurement' order by id desc limit 1`, [A.id]);
    h.check('"Allow" is stored with the account, as consent to Google Analytics and under the notice version shown',
      write.length === 1 && write[0].body && write[0].body.consentType === 'google_analytics_measurement' && write[0].body.status === 'GRANTED' && write[0].body.version === 1 && row && row.status === 'GRANTED' && row.version === 1,
      { sent: write.map((entry) => entry.body), stored: row });
    const others = await all(`select consent_type, status from consent_records where user_id = $1 and consent_type <> 'google_analytics_measurement'`, [A.id]);
    h.check('…and no other permission of this person was created by it', others.length === 0, others);
    const firstClaim = h.apiCalls(laptop, /events\/claim$/, since)[0];
    h.check('the order paid before "Allow" is not released, then or later', Boolean(firstClaim) && firstClaim.status === 200 && firstClaim.answer && firstClaim.answer.status === 'ok' && firstClaim.answer.events.length === 0 && named(laptop, 'purchase').length === 0, firstClaim && firstClaim.answer);
    h.check('the claim is made only after the consent has been stored', write.length === 1 && Boolean(firstClaim) && write[0].tResponse !== null && firstClaim.t >= write[0].tResponse, { stored: write[0] && write[0].tResponse, claimed: firstClaim && firstClaim.t });

    const paid = await order('O2 paid after A allowed', A.id, [KETTLE, LAMP]);
    await order('O3 pharmacy order paid after A allowed', A.id, [KETTLE, MEDICINE]);
    since = h.now();
    await h.goto(laptop, '/');
    await h.waitFor(() => named(laptop, 'purchase', since).length >= 1, 30000);
    await h.sleep(2000);
    const purchases = named(laptop, 'purchase', since);
    const purchase = purchases[0];
    h.check('the order paid after "Allow" is reported: one purchase, with its value, currency and two items',
      purchases.length === 1 && purchase.params && purchase.params.value === paid.total && purchase.params.currency === 'NGN' && Array.isArray(purchase.params.items) && purchase.params.items.length === 2, purchase && purchase.params);
    h.check('…from a page that may be measured, with a cleaned address, under an id that is not the order number',
      Boolean(purchase) && purchase.location === `${h.ORIGIN}/` && typeof purchase.params.transaction_id === 'string' && purchase.params.transaction_id.length > 0 && purchase.params.transaction_id !== paid.number && !everything(purchase).includes('GA-BROWSER-'), purchase && { location: purchase.location, id: purchase.params.transaction_id });
    h.check('the pharmacy order is not reported, and its product is named nowhere', !h.hits(laptop).some((hit) => /Pain Relief/.test(everything(hit))) && (await ledger()).length === 1, (await ledger()).length);
    data.orders['O2 paid after A allowed'].released = purchases.length === 1;

    since = h.now();
    await h.goto(laptop, '/products');
    await h.waitFor(() => h.apiCalls(laptop, /events\/claim$/, since).some((entry) => entry.done), 25000);
    await h.sleep(2000);
    h.check('a reload asks again and gets nothing: the purchase is not reported twice', named(laptop, 'purchase', since).length === 0 && named(laptop, 'purchase').length === 1 && (await ledger()).length === 1,
      { purchasesNow: named(laptop, 'purchase', since).length, ledger: (await ledger()).length });
  });

  // =================================================================================================
  let phone;
  await scenario('B6 The same customer on a phone: asked again there, released once across devices, and a withdrawal reaches the laptop', async () => {
    phone = await device('customer A, phone', { viewport: { width: 390, height: 844 }, phone: true });
    await h.signIn(phone, A.email);
    await h.goto(phone, '/');
    const asked = await h.visible(h.prompt(phone), 20000);
    const waiting = await h.pageState(phone);
    h.check('a "yes" on the laptop is not a "yes" on the phone: the customer is asked again, and nothing is requested from Google meanwhile',
      asked && h.googleRequests(phone).length === 0 && waiting.switches[`ga-disable-${ID}`] === true, { asked, google: h.googleRequests(phone).length });
    const taps = { allow: await h.tapTarget(button(h.prompt(phone), 'Allow')), no: await h.tapTarget(button(h.prompt(phone), 'No thanks')) };
    h.check('on a phone-sized screen both buttons of the question are on the screen and can be tapped', taps.allow.reachable && taps.allow.inView && taps.no.reachable && taps.no.inView, taps);
    await h.shot(phone, 'B6-phone-asked');

    // The laptop is still open and still allowed: left on an ordinary page it would ask for new purchases
    // by itself within seconds. It is moved to a pharmacy page, where nothing may be reported.
    await h.navigate(laptop, '/pharmacy');
    await h.sleep(1000);
    const parked = h.now();
    const early = await order('O4 paid while the phone had not answered', A.id, [LAMP]);
    await h.goto(phone, '/');
    await h.visible(h.prompt(phone), 20000);
    await h.sleep(2500);
    h.check('the unanswered phone does not ask the server for purchases', h.apiCalls(phone, /events\/claim$/).length === 0 && named(phone, 'purchase').length === 0, h.apiCalls(phone, /events\/claim$/).length);

    let since = h.now();
    await allow(phone);
    await h.waitFor(() => h.apiCalls(phone, /events\/claim$/, since).some((entry) => entry.done), 25000);
    await h.sleep(1500);
    const phoneFirst = h.apiCalls(phone, /events\/claim$/, since)[0];
    h.check('"Allow" on the phone does not reach back: the order paid before the phone\'s own yes is not reported from the phone',
      Boolean(phoneFirst) && phoneFirst.status === 200 && phoneFirst.answer && phoneFirst.answer.status === 'ok' && phoneFirst.answer.events.length === 0 && named(phone, 'purchase').length === 0 && h.scripts(phone, since).length === 1,
      phoneFirst && phoneFirst.answer);
    h.check('the account already held the consent: it is not stored a second time as a new grant', (await all(`select id from consent_records where user_id = $1 and consent_type = 'google_analytics_measurement'`, [A.id])).length === 1);

    const later = await order('O6 paid after the phone allowed', A.id, [KETTLE, LAMP]);
    since = h.now();
    await h.goto(phone, '/');
    await h.waitFor(() => named(phone, 'purchase', since).length >= 1, 30000);
    await h.sleep(1500);
    const onPhone = named(phone, 'purchase', since);
    h.check('an order paid after the phone\'s yes is reported from the phone: one purchase', onPhone.length === 1 && onPhone[0].params && onPhone[0].params.value === later.total && onPhone[0].params.currency === 'NGN', onPhone.map((hit) => hit.params));
    data.orders['O6 paid after the phone allowed'].released = onPhone.length === 1;
    h.check('meanwhile the laptop, open on a pharmacy page, asked for nothing and reported nothing: a page that may not be measured does not use up a purchase',
      h.apiCalls(laptop, /events\/claim$/, parked).length === 0 && h.hits(laptop, parked).length === 0, { claims: h.apiCalls(laptop, /events\/claim$/, parked).length, hits: h.hits(laptop, parked).length });

    since = h.now();
    await h.goto(laptop, '/');
    await h.waitFor(() => named(laptop, 'purchase', since).length >= 1, 30000);
    await h.sleep(2000);
    const onLaptop = named(laptop, 'purchase', since);
    h.check('the laptop, whose yes came before that earlier payment, reports it — and not the one the phone has already reported',
      onLaptop.length === 1 && onLaptop[0].params.value === early.total && named(laptop, 'purchase').length === 2 && named(phone, 'purchase').length === 1 && (await ledger()).length === 3,
      { laptopNow: onLaptop.map((hit) => hit.params.value), laptop: named(laptop, 'purchase').length, phone: named(phone, 'purchase').length, ledger: (await ledger()).length });
    data.orders['O4 paid while the phone had not answered'].released = onLaptop.length === 1;
    const ids = [...named(laptop, 'purchase'), ...named(phone, 'purchase')].map((hit) => hit.params.transaction_id);
    h.check('three purchases reached Google\'s tag, each once, under three different ids', ids.length === 3 && new Set(ids).size === 3, ids);

    // Withdrawal on the phone.
    await h.goto(phone, '/privacy');
    const control = h.preference(phone);
    await control.scrollIntoViewIfNeeded();
    since = h.now();
    await button(control, 'Turn off').click();
    await h.waitFor(() => h.apiCalls(phone, /consent-center\/consents$/, since).some((entry) => entry.method === 'POST' && entry.done), 15000);
    await h.sleep(800);
    const revoke = h.apiCalls(phone, /consent-center\/consents$/, since).filter((entry) => entry.method === 'POST');
    const row = await one(`select status from consent_records where user_id = $1 and consent_type = 'google_analytics_measurement' order by id desc limit 1`, [A.id]);
    const phoneOff = await h.pageState(phone);
    h.check('"Turn off" by a signed-in customer withdraws the consent kept with the account', revoke.length === 1 && revoke[0].body.status === 'REVOKED' && revoke[0].body.consentType === 'google_analytics_measurement' && row && row.status === 'REVOKED', { sent: revoke.map((entry) => entry.body), stored: row });
    h.check('…and stops it on the phone: switched off, cookies gone', phoneOff.switches[`ga-disable-${ID}`] === true && h.gaCookies(phoneOff.cookies).length === 0, { switches: phoneOff.switches, cookies: phoneOff.cookies });

    // The laptop still has its own "yes" on record, and Google Analytics' cookies.
    await order('O5 paid after A withdrew', A.id, [KETTLE]);
    const laptopBefore = await h.pageState(laptop);
    since = h.now();
    await h.goto(laptop, '/');
    await h.sleep(7000);
    const laptopAfter = await h.pageState(laptop);
    h.check('the laptop finds out on its next page load, before Google\'s script: no script is requested and nothing is reported',
      h.gaCookies(laptopBefore.cookies).length > 0 && h.googleRequests(laptop, since).length === 0, { cookiesBefore: h.gaCookies(laptopBefore.cookies), google: h.googleRequests(laptop, since).map((entry) => entry.what) });
    h.check('…it switches itself off and removes Google Analytics\' cookies', laptopAfter.switches[`ga-disable-${ID}`] === true && h.gaCookies(laptopAfter.cookies).length === 0, { switches: laptopAfter.switches, cookies: laptopAfter.cookies });
    h.check('the order paid after the withdrawal is released to nobody', (await ledger()).length === 3 && named(laptop, 'purchase', since).length === 0, (await ledger()).length);
  });

  // =================================================================================================
  await scenario('B7 Beside Visitor Intelligence\'s own question: one at a time, and neither answer is the other\'s', async () => {
    const on = await visitorConfig({ consent_required: true });
    h.check('Visitor Intelligence is set to ask for consent, through its own API', on.status === 200, { status: on.status, error: on.error });
    try {
      // 1. Its bar is on the screen: this question waits.
      const first = await device('visitor, Visitor Intelligence asks (declines its bar)');
      await h.goto(first, '/');
      const barShown = await h.visible(h.bar(first), 15000);
      const promptMeanwhile = await everVisible(h.prompt(first), 9000);
      h.check('Visitor Intelligence\'s bar appears, and the Google Analytics question does not appear while it is there — nine seconds watched', barShown && !promptMeanwhile && (await h.isVisible(h.bar(first))), { barShown, promptMeanwhile });
      const barText = ((await h.bar(first).innerText().catch(() => '')) || '').replace(/\s+/g, ' ');
      h.observe('What Visitor Intelligence\'s bar says (main\'s wording, not this change\'s)', barText);
      await h.shot(first, 'B7-visitor-intelligence-bar-alone');
      const declinedAt = Date.now();
      await button(h.bar(first), 'Decline').click();
      const promptAfter = await h.visible(h.prompt(first), 5000);
      data.timings.promptAfterBarAnsweredMs = Date.now() - declinedAt;
      const afterDecline = await h.pageState(first);
      h.check('once the bar is answered the Google Analytics question appears, within a second or so', promptAfter && data.timings.promptAfterBarAnsweredMs < 2500 && !(await h.isVisible(h.bar(first))), data.timings.promptAfterBarAnsweredMs);
      h.check('"Decline" on the bar is not an answer to this question: nothing recorded, nothing requested from Google', afterDecline.consent === null && h.googleRequests(first).length === 0 && afterDecline.visitorConsent === 'denied', { consent: afterDecline.consent, visitorConsent: afterDecline.visitorConsent });
      let since = h.now();
      await allow(first);
      await h.waitFor(() => pageViews(first, since).length >= 1, 15000);
      await h.sleep(1500);
      const afterAllow = await h.pageState(first);
      h.check('"Allow" here starts Google Analytics and leaves Visitor Intelligence\'s refusal as it was: nothing more is sent to its server',
        h.scripts(first).length === 1 && pageViews(first, since).length === 1 && afterAllow.visitorConsent === 'denied' && h.apiCalls(first, /visitor-intelligence\/track$/, since).length === 0,
        { visitorConsent: afterAllow.visitorConsent, tracked: h.apiCalls(first, /visitor-intelligence\/track$/, since).length });

      // 2. "Allow analytics" on the bar.
      const second = await device('visitor, Visitor Intelligence asks (allows its bar)');
      await h.goto(second, '/');
      await h.visible(h.bar(second), 15000);
      since = h.now();
      await button(h.bar(second), 'Allow analytics').click();
      const asked = await h.visible(h.prompt(second), 5000);
      await h.sleep(1500);
      const afterBar = await h.pageState(second);
      h.check('"Allow analytics" on the bar is not "Allow" here: the question appears, unanswered; no script, no cookie, the property switched off',
        asked && afterBar.consent === null && h.googleRequests(second).length === 0 && h.gaCookies(afterBar.cookies).length === 0 && afterBar.switches[`ga-disable-${ID}`] === true, { consent: afterBar.consent, google: h.googleRequests(second).length });
      await h.shot(second, 'B7-question-after-the-bar-was-answered');
      await button(h.prompt(second), 'No thanks').click();
      await h.hidden(h.prompt(second), 5000);
      since = h.now();
      await h.navigate(second, '/products');
      await h.sleep(2500);
      const tracked = h.apiCalls(second, /visitor-intelligence\/track$/, since);
      const afterNo = await h.pageState(second);
      h.check('"No thanks" here leaves Visitor Intelligence as its own answer set it: it goes on recording, and Google gets nothing',
        afterNo.visitorConsent === 'granted' && tracked.length >= 1 && tracked.every((entry) => entry.body && entry.body.consent === 'granted' && entry.answer && entry.answer.stored === true) && h.googleRequests(second).length === 0,
        { visitorConsent: afterNo.visitorConsent, tracked: tracked.map((entry) => ({ consent: entry.body && entry.body.consent, stored: entry.answer && entry.answer.stored })) });

      // 3. A slow Visitor Intelligence server: its bar appears after this question is already open.
      for (const size of [{ name: 'desktop', label: 'visitor, slow Visitor Intelligence server (desktop)', options: { visitorDelayMs: 6000 } },
        { name: 'phone', label: 'visitor, slow Visitor Intelligence server (phone)', options: { visitorDelayMs: 6000, viewport: { width: 390, height: 844 }, phone: true } }]) {
        const late = await device(size.label, size.options);
        await h.goto(late, '/');
        const promptFirst = await h.visible(h.prompt(late), 15000);
        const barAtThatTime = await h.isVisible(h.bar(late));
        const barLater = await h.waitFor(async () => (await late.page.evaluate(() => Boolean(document.querySelector('[role="dialog"][aria-label="Analytics privacy notice"]')))), 20000);
        await h.sleep(3000);
        const still = await h.isVisible(h.prompt(late));
        h.check(`${size.name}: with a server that takes six seconds, the question is asked first and stays when the bar then appears — it does not vanish under a finger`, promptFirst && !barAtThatTime && barLater && still, { promptFirst, barAtThatTime, barLater, still });
        const taps = { allow: await h.tapTarget(button(h.prompt(late), 'Allow')), no: await h.tapTarget(button(h.prompt(late), 'No thanks')) };
        h.check(`${size.name}: with both on the page, a tap on either button of the question lands on that button`, taps.allow.reachable && taps.allow.inView && taps.no.reachable && taps.no.inView, taps);
        const theirs = { decline: await h.tapTarget(button(h.bar(late), 'Decline')), allow: await h.tapTarget(button(h.bar(late), 'Allow analytics')) };
        h.observe(`${size.name}: whether the bar's own buttons can be tapped while the question is open (main's layout decides where the bar is)`, theirs);
        await h.shot(late, `B7-both-on-screen-${size.name}`);
        if (size.name === 'phone') {
          await button(h.prompt(late), 'No thanks').click();
          const closed = await h.hidden(h.prompt(late), 5000);
          const state = await h.pageState(late);
          h.check('phone: the question can be answered with a real tap, and that leaves the bar open and unanswered', closed && state.consent && state.consent.subjects.anon.status === 'denied' && state.visitorNoticeAnswered === null && state.visitorConsent === null,
            { closed, consent: state.consent, visitorNoticeAnswered: state.visitorNoticeAnswered });
          h.check('phone: nothing was requested from Google', h.googleRequests(late).length === 0, h.googleRequests(late).length);
          await h.shot(late, 'B7-phone-after-the-question-was-answered');
        }
      }

      // 4. On a phone, with the bar asking first.
      const small = await device('visitor on a phone, Visitor Intelligence asks', { viewport: { width: 390, height: 844 }, phone: true });
      await h.goto(small, '/');
      const smallBar = await h.waitFor(async () => (await small.page.evaluate(() => Boolean(document.querySelector('[role="dialog"][aria-label="Analytics privacy notice"]')))), 15000);
      const smallPrompt = await everVisible(h.prompt(small), 7000);
      h.check('phone: the question waits for the bar here too', smallBar && !smallPrompt && h.googleRequests(small).length === 0, { smallBar, smallPrompt });
      const barTaps = { decline: await h.tapTarget(button(h.bar(small), 'Decline')), allow: await h.tapTarget(button(h.bar(small), 'Allow analytics')) };
      h.observe('phone: whether Visitor Intelligence\'s bar can be answered at all — it is main\'s component and sits at the very bottom of the screen, where the site\'s navigation bar is', barTaps);
      data.visitorBarAnswerableOnPhone = barTaps.decline.reachable && barTaps.allow.reachable;
      await h.shot(small, 'B7-phone-visitor-intelligence-bar');
    } finally {
      const off = await visitorConfig({ consent_required: false });
      h.check('Visitor Intelligence is put back as delivered', off.status === 200, off.status);
    }
  });

  // =================================================================================================
  await scenario('B9 Beside the Meta Pixel\'s question (main\'s code, switched on for this scenario): one at a time', async () => {
    // The Meta Pixel is not part of this change. Its question is put on the screen here because this
    // integration waits for it — so whether it can be answered decides whether this one is ever asked.
    const setMeta = async (enabled) => {
      // A placeholder Pixel ID: not a real Pixel. Nothing is requested from Meta in this scenario — nobody chooses "Allow" there.
      const put = await call(superAdmin, 'PUT', '/admin/meta-pixel', { enabled, pixelId: '123456789012345', events: { sign_up: false, lead: false, purchase: enabled, booking: false } });
      return { status: put.status, config: (await call(null, 'GET', '/analytics/meta-pixel/config')).data };
    };
    const metaOn = await setMeta(true);
    h.check('the Meta Pixel is switched on, through its own API', metaOn.status === 200 && metaOn.config && metaOn.config.enabled === true, metaOn);
    try {
      const desk = await device('visitor, the Meta Pixel asks too (desktop)');
      await h.goto(desk, '/');
      const metaShown = await h.visible(h.marketingPrompt(desk), 20000);
      const oursMeanwhile = await everVisible(h.prompt(desk), 7000);
      h.check('the Meta Pixel\'s question is asked first; the Google Analytics question waits while it is there', metaShown && !oursMeanwhile, { metaShown, oursMeanwhile });
      await button(h.marketingPrompt(desk), 'No thanks').click();
      const then = await h.visible(h.prompt(desk), 8000);
      const state = await h.pageState(desk);
      h.check('once it is answered, the Google Analytics question appears — unanswered: "No thanks" to marketing is not an answer here', then && state.consent === null && h.googleRequests(desk).length === 0, { then, consent: state.consent });

      const small = await device('visitor, the Meta Pixel asks too (phone)', { viewport: { width: 390, height: 844 }, phone: true });
      await h.goto(small, '/');
      const smallMeta = await h.waitFor(async () => (await small.page.evaluate(() => Boolean(document.querySelector('section[aria-label="Marketing measurement consent"]')))), 20000);
      const smallOurs = await everVisible(h.prompt(small), 7000);
      h.check('phone: the Google Analytics question waits for the Meta Pixel\'s here too', smallMeta && !smallOurs, { smallMeta, smallOurs });
      const metaTaps = { allow: await h.tapTarget(button(h.marketingPrompt(small), 'Allow')), no: await h.tapTarget(button(h.marketingPrompt(small), 'No thanks')) };
      h.observe('phone: whether the Meta Pixel\'s question can be answered at all — it is main\'s component, placed where this integration\'s question was before this run', metaTaps);
      data.metaPromptAnswerableOnPhone = metaTaps.allow.reachable && metaTaps.no.reachable;
      await h.shot(small, 'B9-phone-meta-pixel-question');
    } finally {
      const metaOff = await setMeta(false);
      h.check('the Meta Pixel is switched off again', metaOff.status === 200 && metaOff.config && metaOff.config.enabled === false, metaOff);
    }
  });

  // =================================================================================================
  await scenario('B10 Beside Google Ads, switched on (main\'s code): one Google tag on the page, two destinations, two permissions', async () => {
    // Google Ads is not part of this change, and its code is used here exactly as it is. It is switched
    // on because it shares Google's tag with this integration: one queue, one consent state. It works
    // under the advertising permission, which the Meta Pixel's question asks for — so the Meta Pixel is
    // switched on too. Nothing is requested from Meta: the harness refuses every outside host.
    const view = (await call(superAdmin, 'GET', '/admin/google-ads')).data || {};
    const stored = view.settings || view;
    const adsBody = (enabled) => ({
      enabled, conversionId: ADS_ID, accountCustomerId: '1234567890', googleTagId: '', tagManagerId: '',
      remarketing: false, enhancedConversions: false, testMode: true, crossDomains: [],
      // Google Ads' own defaults — "analytics storage" among them, granted under the advertising permission.
      consent: { adStorage: true, analyticsStorage: true, adUserData: true, adPersonalization: true },
      events: Object.fromEntries(Object.keys(stored.events || {}).map((key) => [key, { enabled: enabled && key === 'page_view', label: '', conversionActionResource: '' }])),
    });
    const setAds = async (enabled) => {
      const put = await call(superAdmin, 'PUT', '/admin/google-ads', adsBody(enabled));
      return { status: put.status, error: put.error, config: (await call(null, 'GET', '/analytics/google-ads/config')).data };
    };
    const setMeta = async (enabled) => {
      const put = await call(superAdmin, 'PUT', '/admin/meta-pixel', { enabled, pixelId: '123456789012345', events: { sign_up: false, lead: false, purchase: enabled, booking: false } });
      return { status: put.status, config: (await call(null, 'GET', '/analytics/meta-pixel/config')).data };
    };
    const toUs = (target, since = 0) => h.hits(target, since).filter((hit) => hit.to === ID);
    const toAds = (target, since = 0) => h.hits(target, since).filter((hit) => hit.to === ADS_ID);
    const ids = (target) => h.scripts(target).map((entry) => entry.id);
    const consentCommands = (queue) => (queue || []).filter((entry) => Array.isArray(entry) && entry[0] === 'consent');
    /** The advertising question is the Meta Pixel's; the answer is the permission Google Ads works under. */
    const answerAdvertising = async (target, answer) => {
      const shown = await h.visible(h.marketingPrompt(target), 20000);
      const before = h.googleRequests(target).length;
      if (answer === 'Allow') target.adsAllowedAt = h.now();
      await button(h.marketingPrompt(target), answer).click();
      return { shown, before };
    };

    const adsOn = await setAds(true);
    const metaOn = await setMeta(true);
    h.check('Google Ads is switched on through its own API, and the Meta Pixel with it (its question asks for the advertising permission)',
      adsOn.status === 200 && adsOn.config && adsOn.config.enabled === true && metaOn.status === 200 && metaOn.config && metaOn.config.enabled === true, { adsOn, metaOn: metaOn.status });
    try {
      // ---- allows advertising, then Google Analytics --------------------------------------------------
      const both = await device('visitor, Google Ads on: allows advertising, then Google Analytics');
      await h.goto(both, '/');
      const asked = await answerAdvertising(both, 'Allow');
      const adsScript = await h.waitFor(() => ids(both).includes(ADS_ID), 15000);
      const ourQuestion = await h.visible(h.prompt(both), 12000);
      await h.waitFor(() => toAds(both).length >= 1, 8000);
      const adsOnly = await h.pageState(both);
      const adsOnlyTargets = adsOnly.standIn ? Object.keys(adsOnly.standIn.targets) : [];
      h.check('advertising allowed, this question still open: Google\'s tag is on the page for Google Ads — and the Google Analytics property is switched off on it, is not configured, has no cookie and receives nothing',
        asked.shown && asked.before === 0 && adsScript && ourQuestion && ids(both).every((id) => id === ADS_ID) && adsOnly.switches[`ga-disable-${ID}`] === true
          && adsOnlyTargets.includes(ADS_ID) && !adsOnlyTargets.includes(ID) && toUs(both).length === 0 && h.gaCookies(adsOnly.cookies).length === 0 && adsOnly.consent === null,
        { asked, adsScript, ourQuestion, scripts: ids(both), switches: adsOnly.switches, targets: adsOnlyTargets, toUs: toUs(both).length, cookies: adsOnly.cookies, consent: adsOnly.consent });
      await h.shot(both, 'B10-google-ads-on-question-open');

      await allow(both);
      const firstView = await h.waitFor(() => toUs(both).length >= 1, 15000);
      await h.sleep(1500);
      const after = await h.pageState(both);
      const targets = after.standIn ? after.standIn.targets : {};
      h.check('"Allow" here puts the Google Analytics property on the same tag in a group of its own; Google Ads\' destination stays where it was, in the default group',
        firstView && targets[ID] && targets[ID].groups.join() === 'wmpc_analytics' && targets[ADS_ID] && targets[ADS_ID].groups.join() === 'default' && after.switches[`ga-disable-${ID}`] === false,
        { firstView, groups: Object.fromEntries(Object.entries(targets).map(([id, target]) => [id, target.groups])), switches: after.switches });
      h.check('Google\'s script was asked for twice — by Google Ads after the advertising "Allow", by this integration after its own — and worked through one queue',
        ids(both).join() === [ADS_ID, ID].join() && after.standIn && after.standIn.loads === 2 && h.scripts(both)[1].t >= both.allowedAt, { scripts: h.scripts(both).map((entry) => ({ id: entry.id, t: entry.t })), allowedAt: both.allowedAt, loads: after.standIn && after.standIn.loads });
      const commands = consentCommands(after.queue);
      const defaults = commands.filter((entry) => entry[1] === 'default');
      const single = commands.filter((entry) => entry[1] === 'update' && Object.keys(entry[2]).length < 4);
      h.check('one consent default on the page, with everything denied — it was Google Ads\' and is not repeated; this integration\'s commands name analytics storage and nothing else',
        defaults.length === 1 && ['ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage'].every((type) => defaults[0][2][type] === 'denied') && single.length >= 1 && single.every((entry) => Object.keys(entry[2]).join() === 'analytics_storage'),
        { defaults, single });
      h.check('Google Analytics\' cookies exist now, and the page is reported to the Google Analytics property with analytics and advertising storage both allowed — each by its own permission',
        h.gaCookies(after.cookies).length === 2 && toUs(both).length === 1 && toUs(both)[0].event === 'page_view' && toUs(both)[0].gcs === 'G111' && toUs(both)[0].automatic === false,
        { cookies: after.cookies, hits: toUs(both).map((hit) => ({ event: hit.event, gcs: hit.gcs, location: hit.location })) });

      await h.navigate(both, '/products?email=someone%40example.test');
      await h.waitFor(() => toUs(both).length >= 2, 15000);
      await h.navigate(both, '/pharmacy');
      await h.sleep(3000);
      const onPharmacy = await h.pageState(both);
      const adsOnPharmacy = toAds(both).filter((hit) => hit.page === '/pharmacy').length;
      await h.navigate(both, '/about');
      await h.waitFor(() => toUs(both).length >= 3, 15000);
      await h.sleep(1500);
      const mine = toUs(both);
      const theirs = toAds(both);
      h.check('three pages reported to the Google Analytics property, once each, as cleaned addresses; nothing from the pharmacy page, which is not named as a referrer either',
        mine.length === 3 && mine.every((hit) => hit.event === 'page_view' && hit.automatic === false && hit.gcs === 'G111')
          && mine.map((hit) => new URL(hit.location).pathname).join() === ['/', '/products', '/about'].join() && mine.every((hit) => new URL(hit.location).search === '')
          && mine.every((hit) => !/pharmacy/.test(everything(hit))),
        mine.map((hit) => ({ event: hit.event, location: hit.location, referrer: hit.referrer, gcs: hit.gcs })));
      h.check('on the pharmacy page the Google Analytics property is switched off, while Google\'s tag stays on the page for Google Ads',
        onPharmacy.switches[`ga-disable-${ID}`] === true && mine.every((hit) => hit.page !== '/pharmacy'), { switches: onPharmacy.switches });
      h.check('neither receives the other\'s events: nothing of Google Ads\' reaches the Google Analytics property, and nothing of this integration\'s reaches Google Ads\' destination',
        theirs.length >= 3 && theirs.every((hit) => hit.params && hit.params.page_path !== undefined && hit.params.page_location === undefined && hit.params.allow_google_signals === undefined && !hit.location)
          && mine.every((hit) => hit.params && hit.params.page_path === undefined && hit.params.debug_mode === undefined && hit.params.allow_google_signals === false),
        { toGoogleAds: theirs.map((hit) => ({ event: hit.event, params: hit.params })), toGoogleAnalytics: mine.map((hit) => Object.keys(hit.params || {})) });
      h.observe('Google Ads (main) has no excluded areas: with the advertising permission its page view is sent from the pharmacy page too, with that page\'s path', { hitsFromThePharmacyPage: adsOnPharmacy, paths: theirs.map((hit) => hit.params && hit.params.page_path) });
      await h.shot(both, 'B10-google-ads-on-both-allowed');

      // ---- allows advertising, says no to Google Analytics ---------------------------------------------
      const adsYes = await device('visitor, Google Ads on: allows advertising, says no to Google Analytics');
      await h.goto(adsYes, '/');
      await answerAdvertising(adsYes, 'Allow');
      await h.waitFor(() => ids(adsYes).includes(ADS_ID), 15000);
      const askedToo = await h.visible(h.prompt(adsYes), 12000);
      await button(h.prompt(adsYes), 'No thanks').click();
      await h.navigate(adsYes, '/products');
      await h.sleep(2000);
      await h.navigate(adsYes, '/about');
      await h.sleep(2500);
      const refusedHere = await h.pageState(adsYes);
      const refusedTargets = refusedHere.standIn ? Object.keys(refusedHere.standIn.targets) : [];
      h.check('"No thanks" here with advertising allowed: Google\'s tag is on the page and reports for Google Ads; the Google Analytics property stays switched off on it, is never configured, gets no cookie and receives nothing',
        askedToo && refusedHere.consent && refusedHere.switches[`ga-disable-${ID}`] === true && !refusedTargets.includes(ID) && refusedTargets.includes(ADS_ID) && toUs(adsYes).length === 0
          && ids(adsYes).every((id) => id === ADS_ID) && h.gaCookies(refusedHere.cookies).length === 0 && toAds(adsYes).length >= 3,
        { askedToo, switches: refusedHere.switches, targets: refusedTargets, toUs: toUs(adsYes).length, toAds: toAds(adsYes).length, scripts: ids(adsYes), cookies: refusedHere.cookies });
      h.check('…and this integration wrote no consent command at all there: what Google\'s tag is told is Google Ads\' to say',
        consentCommands(refusedHere.queue).every((entry) => entry[1] === 'default' || Object.keys(entry[2]).length === 4), consentCommands(refusedHere.queue).filter((entry) => entry[1] !== 'default' && Object.keys(entry[2]).length < 4));
      h.observe('With advertising allowed and Google Analytics refused, analytics storage on the shared tag is what Google Ads\' own setting makes it (main; owner decision 3 in the guide)', refusedHere.standIn ? refusedHere.standIn.consent : null);

      // ---- says no to advertising, allows Google Analytics ---------------------------------------------
      const gaOnly = await device('visitor, Google Ads on: says no to advertising, allows Google Analytics');
      await h.goto(gaOnly, '/');
      await answerAdvertising(gaOnly, 'No thanks');
      await h.visible(h.prompt(gaOnly), 12000);
      const beforeAllow = h.googleRequests(gaOnly).length;
      await allow(gaOnly);
      await h.waitFor(() => toUs(gaOnly).length >= 1, 15000);
      await h.navigate(gaOnly, '/products');
      await h.waitFor(() => toUs(gaOnly).length >= 2, 15000);
      await h.navigate(gaOnly, '/about');
      await h.waitFor(() => toUs(gaOnly).length >= 3, 15000);
      await h.sleep(1500);
      const allowedHere = await h.pageState(gaOnly);
      const allowedTargets = allowedHere.standIn ? Object.keys(allowedHere.standIn.targets) : [];
      const denials = (allowedHere.queue || []).filter((entry) => Array.isArray(entry) && entry[0] === 'consent' && entry[1] === 'update' && Object.keys(entry[2]).length === 4 && entry[2].analytics_storage === 'denied').length;
      h.check('advertising refused, "Allow" here: one script, for the Google Analytics ID; Google Ads has no destination on the tag and receives nothing',
        beforeAllow === 0 && ids(gaOnly).join() === ID && allowedTargets.join() === ID && toAds(gaOnly).length === 0 && h.hits(gaOnly).every((hit) => hit.to === ID),
        { beforeAllow, scripts: ids(gaOnly), targets: allowedTargets, toAds: toAds(gaOnly).length });
      h.check('Google Ads\' code, switched on and refused, denies analytics storage again on every page — and every one of the three page views still goes out with analytics allowed and advertising denied',
        denials >= 3 && toUs(gaOnly).length === 3 && toUs(gaOnly).every((hit) => hit.event === 'page_view' && hit.gcs === 'G101') && allowedHere.standIn && allowedHere.standIn.consent.analytics_storage === 'granted'
          && ['ad_storage', 'ad_user_data', 'ad_personalization'].every((type) => allowedHere.standIn.consent[type] === 'denied'),
        { denials, hits: toUs(gaOnly).map((hit) => hit.gcs), consent: allowedHere.standIn && allowedHere.standIn.consent });
    } finally {
      const adsOff = await setAds(false);
      const metaOff = await setMeta(false);
      h.check('Google Ads and the Meta Pixel are switched off again', adsOff.status === 200 && adsOff.config && adsOff.config.enabled === false && metaOff.status === 200 && metaOff.config && metaOff.config.enabled === false, { adsOff: adsOff.status, metaOff: metaOff.status });
    }
  });

  // =================================================================================================
  await scenario('B8 An admin switches it off: browsers that had allowed it stop, and keep nothing', async () => {
    const visitor = await device('visitor who allowed, then it is switched off');
    await h.goto(visitor, '/');
    await h.visible(h.prompt(visitor), 20000);
    await allow(visitor);
    await h.waitFor(() => pageViews(visitor).length >= 1, 15000);
    await h.sleep(1000);
    const before = await h.pageState(visitor);
    h.check('before: allowed, the script loaded, a page view sent, cookies set', h.scripts(visitor).length === 1 && pageViews(visitor).length === 1 && h.gaCookies(before.cookies).length === 2, { cookies: before.cookies });

    await h.goto(admin, '/dashboard/admin/settings');
    const page = admin.page;
    await page.locator('#google-analytics-enabled').waitFor({ state: 'visible' });
    await h.waitFor(async () => (await page.locator('#google-analytics-enabled').getAttribute('aria-checked')) === 'true', 20000);
    await page.locator('#google-analytics-enabled').scrollIntoViewIfNeeded();
    await page.locator('#google-analytics-enabled').click();
    const since = h.now();
    await button(page, 'Save Google Analytics settings').click();
    await h.waitFor(() => h.apiCalls(admin, /admin\/google-analytics$/, since).some((entry) => entry.method === 'PUT' && entry.done), 20000);
    const config = await publicConfig();
    h.check('the admin switches it off on the settings page', config && config.enabled === false, config);
    await h.shot(admin, 'B8-admin-settings-switched-off');

    const reloadAt = h.now();
    await h.goto(visitor, '/');
    await h.sleep(6000);
    const after = await h.pageState(visitor);
    h.check('on the visitor\'s next page load nothing is requested from Google and nobody is asked', h.googleRequests(visitor, reloadAt).length === 0 && !(await h.isVisible(h.prompt(visitor))), h.googleRequests(visitor, reloadAt).length);
    h.check('…Google Analytics\' cookies are removed from that browser', h.gaCookies(after.cookies).length === 0, after.cookies);
    h.check('…and a site with Google Analytics off sets nothing: no off switch, and nothing of this integration in Google\'s queue', Object.keys(after.switches).length === 0 && ours(after.queue).length === 0, { switches: after.switches, ours: ours(after.queue) });
    const claims = await call(await login(A.email), 'POST', '/analytics/google-analytics/events/claim', { measurementId: ID, deviceConsent: { userId: A.id, grantedAt: new Date().toISOString(), policyVersion: 1 } });
    h.check('…and the server releases nothing while it is off', claims.status === 200 && claims.data && claims.data.status !== 'ok' && (!claims.data.events || claims.data.events.length === 0), claims.data);
  });

  // =================================================================================================
  h.setScenario('Totals across the whole run');
  const measured = devices.filter((made) => made.label !== 'control');
  const allHits = measured.flatMap((made) => h.hits(made).map((hit) => ({ ...hit, device: made.label })));
  // In B10 Google Ads (main) is switched on and has Google's tag on the page for itself. Its requests and
  // hits are its own, made under the advertising permission; they are told apart from this integration's
  // by the ID they are for, and judged only for staying apart.
  const adsAllowed = (made) => typeof made.adsAllowedAt === 'number';
  const byLabel = Object.fromEntries(measured.map((made) => [made.label, made]));
  const allScripts = measured.flatMap((made) => h.scripts(made).map((entry) => ({ ...entry, device: made.label, allowedAt: made.allowedAt, adsAllowedAt: adsAllowed(made) ? made.adsAllowedAt : null })));
  const ourScripts = allScripts.filter((entry) => entry.id === ID);
  const otherScripts = allScripts.filter((entry) => entry.id !== ID);
  h.check('every request for Google\'s script for the Google Analytics ID came from a browser whose user had chosen "Allow" here before it', ourScripts.length > 0 && ourScripts.every((entry) => entry.allowedAt !== null && entry.t >= entry.allowedAt),
    ourScripts.filter((entry) => !(entry.allowedAt !== null && entry.t >= entry.allowedAt)).map((entry) => ({ device: entry.device, t: entry.t, allowedAt: entry.allowedAt })));
  h.check('the only other requests for Google\'s script were Google Ads\' own (main), for its ID, after the advertising "Allow"', otherScripts.every((entry) => entry.id === ADS_ID && entry.adsAllowedAt !== null && entry.t >= entry.adsAllowedAt),
    otherScripts.map((entry) => ({ device: entry.device, id: entry.id, t: entry.t, adsAllowedAt: entry.adsAllowedAt })));
  h.check('browsers whose users allowed neither made no request to any host of Google\'s tag', measured.filter((made) => made.allowedAt === null && !adsAllowed(made)).every((made) => h.googleRequests(made).length === 0),
    measured.filter((made) => made.allowedAt === null && !adsAllowed(made)).map((made) => ({ device: made.label, google: h.googleRequests(made).length })));
  h.check('browsers whose users never chose "Allow" here asked for no script for the Google Analytics ID and sent nothing to its property, whatever else was on the page',
    measured.filter((made) => made.allowedAt === null).every((made) => h.scripts(made).every((entry) => entry.id !== ID) && h.hits(made).every((hit) => hit.to !== ID)),
    measured.filter((made) => made.allowedAt === null).map((made) => ({ device: made.label, hitsToTheProperty: h.hits(made).filter((hit) => hit.to === ID).length })));
  h.check('nothing but the script and the hits was requested from Google\'s hosts', measured.every((made) => h.googleRequests(made).every((entry) => entry.what === 'script' || entry.what === 'hit')), measured.flatMap((made) => h.googleRequests(made).filter((entry) => entry.what === 'other').map((entry) => entry.url)));
  const everyHit = allHits;
  const adsHits = everyHit.filter((hit) => hit.to !== ID);
  const wanted = (hit) => (adsAllowed(byLabel[hit.device]) ? 'G111' : 'G101');
  h.check('every hit to the Google Analytics property went out with analytics allowed — and advertising denied, unless that person had allowed advertising as well — and none was sent by Google\'s tag on its own',
    everyHit.some((hit) => hit.to === ID) && everyHit.filter((hit) => hit.to === ID).every((hit) => hit.gcs === wanted(hit) && hit.automatic === false),
    everyHit.filter((hit) => hit.to === ID && !(hit.gcs === wanted(hit) && hit.automatic === false)).map((hit) => ({ device: hit.device, event: hit.event, gcs: hit.gcs, automatic: hit.automatic })));
  h.check('nothing went anywhere else, except Google Ads\' own events (main) to Google Ads\' destination, from browsers whose users had allowed advertising — and none of those carries anything of this integration\'s',
    adsHits.every((hit) => hit.to === ADS_ID && adsAllowed(byLabel[hit.device]) && !hit.location && hit.params && hit.params.page_location === undefined && hit.params.allow_google_signals === undefined),
    adsHits.filter((hit) => !(hit.to === ADS_ID && adsAllowed(byLabel[hit.device]) && !hit.location)).map((hit) => ({ device: hit.device, to: hit.to, event: hit.event, location: hit.location })));
  const gaHits = everyHit.filter((hit) => hit.to === ID);
  const kept = (location) => { try { const url = new URL(location); return url.origin === h.ORIGIN && [...url.searchParams.keys()].every((key) => /^(utm_|gclid$|dclid$|gbraid$|wbraid$|gad_source$|srsltid$)/.test(key)) && url.hash === ''; } catch { return false; } };
  h.check('every address handed to Google is this site\'s, with no query string beyond campaign tags', gaHits.every((hit) => kept(hit.location)), [...new Set(gaHits.filter((hit) => !kept(hit.location)).map((hit) => hit.location))]);
  h.check('no hit names a page in an excluded area, as its address or as its referrer', gaHits.every((hit) => !EXCLUDED.test(new URL(hit.location).pathname) && !(hit.referrer && hit.referrer.startsWith(h.ORIGIN) && EXCLUDED.test(new URL(hit.referrer).pathname))),
    gaHits.filter((hit) => EXCLUDED.test(new URL(hit.location).pathname)).map((hit) => hit.location));
  h.check('no hit was sent from an excluded page', gaHits.every((hit) => !hit.page || !EXCLUDED.test(hit.page)), [...new Set(gaHits.filter((hit) => hit.page && EXCLUDED.test(hit.page)).map((hit) => hit.page))]);
  h.check('no hit contains an email address, a token from an address, an order number, or the name of the pharmacy product', gaHits.every((hit) => !SECRETS.some((secret) => everything(hit).includes(secret)) && !/Pain Relief/.test(everything(hit))),
    gaHits.filter((hit) => SECRETS.some((secret) => everything(hit).includes(secret))).map((hit) => ({ device: hit.device, event: hit.event })));
  h.check('no hit carries a user id', gaHits.every((hit) => !/user_id|userId|"uid"/.test(JSON.stringify(hit.params))), gaHits.filter((hit) => /user_id|userId/.test(JSON.stringify(hit.params))).length);
  const eventNames = {};
  for (const hit of gaHits) eventNames[hit.event] = (eventNames[hit.event] || 0) + 1;
  const KNOWN = ['page_view', 'view_item_list', 'view_item', 'select_item', 'search', 'login', 'sign_up', 'purchase', 'refund', 'add_to_cart', 'remove_from_cart', 'view_cart', 'begin_checkout', 'add_payment_info', 'add_to_wishlist', 'generate_lead', 'review_submitted', 'service_booking_requested'];
  h.check('only events from the integration\'s list of eighteen were sent', Object.keys(eventNames).every((name) => KNOWN.includes(name)), eventNames);
  const rows = await ledger();
  h.check('six orders were paid; three were reported, each once; the release record has one row for each', Object.keys(data.orders).length === 6 && gaHits.filter((hit) => hit.event === 'purchase').length === 3 && rows.length === 3 && Object.values(data.orders).filter((entry) => entry.released).length === 3,
    { purchases: gaHits.filter((hit) => hit.event === 'purchase').length, ledger: rows.length, orders: data.orders });
  const pageErrors = devices.flatMap((made) => made.errors.map((error) => ({ device: made.label, ...error })));
  h.check('no uncaught error on any page came from this integration', pageErrors.every((error) => !/analytics|gtag|dataLayer|ga-disable/i.test(error.message)), pageErrors.filter((error) => /analytics|gtag|dataLayer/i.test(error.message)));
  h.observe('Uncaught page errors during the run, whatever their source', pageErrors.slice(0, 20));
  const outside = {};
  for (const made of devices) for (const entry of made.thirdParty) { const host = new URL(entry.url).hostname; outside[host] = (outside[host] || 0) + 1; }
  h.observe('Requests the pages made to other outside hosts (refused by the harness; none is Google\'s tag)', outside);

  for (const made of measured) {
    const byEvent = {};
    for (const hit of h.hits(made).filter((entry) => entry.to === ID)) byEvent[hit.event] = (byEvent[hit.event] || 0) + 1;
    const toGoogleAds = h.hits(made).filter((entry) => entry.to !== ID).length;
    data.devices[made.label] = { allowed: made.allowedAt !== null, scriptRequests: h.scripts(made).length, hits: byEvent, pageErrors: made.errors.length };
    if (adsAllowed(made)) data.devices[made.label].advertisingAllowed = true;
    if (toGoogleAds > 0) data.devices[made.label].hitsToGoogleAds = toGoogleAds;
  }
  const consents = await all(`select user_id, consent_type, status, version from consent_records order by id`);
  await browser.close();
  await db.end();
  const failed = h.save({ ...(ONLY.length > 0 ? { partial: ONLY } : {}), measurementId: ID, googleAdsId: ADS_ID, hitsToGoogleAds: adsHits.length, browser: 'Chromium (headless), driven by Playwright', control: process.env.WMPC_CONTROL || null, events: eventNames, orders: data.orders, timings: data.timings, statusAfterSave: data.statusAfterSave, seenOnMain: { visitorIntelligenceBarAnswerableOnPhone: data.visitorBarAnswerableOnPhone, metaPixelQuestionAnswerableOnPhone: data.metaPromptAnswerableOnPhone }, devices: data.devices, releaseLedgerRows: rows.length, consentRecords: consents });
  console.log(`\n${h.checks.length - failed.length} of ${h.checks.length} checks passed`);
  if (ONLY.length > 0) { console.log(`PARTIAL RUN (${ONLY.join(', ')}): not evidence`); process.exit(3); }
  process.exit(failed.length === 0 ? 0 : 1);
})().catch((error) => { console.error(error); process.exit(2); });
