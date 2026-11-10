// WMPC Meta Pixel — real-browser verification harness (Playwright + Chromium).
// See ../README.md for how to run it. Environment:
//   WMPC_BASE          site under test (default http://127.0.0.1:3000)
//   WMPC_EVIDENCE      where results.json, network-log.json and screenshots/ are written (default: ./out)
//   WMPC_CHROMIUM      path to a Chromium binary (default: the one Playwright has installed)
//   WMPC_CHROMIUM_LIB  optional directory of shared libraries for that binary
//   WMPC_FONTCONFIG    optional fontconfig file for that binary
const fs = require('fs');
const path = require('path');
const REPO = path.resolve(__dirname, '..', '..', '..', '..', '..');
const { chromium } = require(path.join(REPO, 'frontend', 'node_modules', 'playwright-core'));

const BASE = process.env.WMPC_BASE || 'http://127.0.0.1:3000';
const OUT = process.env.WMPC_EVIDENCE || path.join(__dirname, 'out');
const STAND_IN = fs.readFileSync(path.join(__dirname, 'fbevents-stand-in.js'), 'utf8');
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const META_HOST = /(^|\.)(facebook\.com|facebook\.net|fbcdn\.net|fb\.com|meta\.com)$/i;
const t0 = Date.now();
const log = [];           // every Meta-bound and Meta-Pixel-API request, in order, all devices
const checks = [];        // { scenario, name, pass, detail }
let scenario = '';

function setScenario(name) { scenario = name; console.log(`\n=== ${name}`); }
function check(name, pass, detail) {
  checks.push({ scenario, name, pass: Boolean(pass), detail: detail === undefined ? null : detail });
  console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${name}${detail === undefined || pass ? '' : '  -> ' + JSON.stringify(detail)}`);
}

async function launch() {
  if (process.env.WMPC_CHROMIUM_LIB) process.env.LD_LIBRARY_PATH = process.env.WMPC_CHROMIUM_LIB;
  if (process.env.WMPC_FONTCONFIG) process.env.FONTCONFIG_FILE = process.env.WMPC_FONTCONFIG;
  return chromium.launch({
    ...(process.env.WMPC_CHROMIUM ? { executablePath: process.env.WMPC_CHROMIUM } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-zygote'],
  });
}

/** One "device": a browser profile with its own storage, cookies and network log. */
async function newDevice(browser, label, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'en-GB', timezoneId: 'Africa/Lagos' });
  const device = { label, context, meta: [], api: [], thirdParty: [], errors: [], blockScript: Boolean(options.blockScript) };
  await context.route((url) => META_HOST.test(url.hostname), async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const entry = { t: Date.now() - t0, device: label, scenario, kind: 'meta', method: request.method(), url: request.url(), resourceType: request.resourceType() };
    if (url.hostname === 'connect.facebook.net') {
      if (device.blockScript) { entry.answer = 'blocked (as a content blocker would)'; device.meta.push(entry); log.push(entry); return route.abort('blockedbyclient'); }
      entry.answer = 'stand-in script served';
      device.meta.push(entry); log.push(entry);
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: STAND_IN });
    }
    entry.answer = 'answered locally (1x1 gif)';
    entry.query = Object.fromEntries(url.searchParams.entries());
    device.meta.push(entry); log.push(entry);
    return route.fulfill({ status: 200, contentType: 'image/gif', body: GIF });
  });
  // Meta-Pixel-related API calls are logged when the page SENDS them (`t`), and completed when the
  // answer arrives (`tResponse`, `status`, `answer`, `done`), so the log is in the order the page acted.
  const inFlight = new Map();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin === new URL(BASE).origin) {
      if (!/\/api\/v1\/(analytics\/meta-pixel|consent-center\/consents|admin\/meta-pixel)/.test(url.pathname)) return;
      let body = null;
      try { body = request.postDataJSON(); } catch { /* no body */ }
      const entry = { t: Date.now() - t0, tResponse: null, device: label, scenario, kind: 'api', method: request.method(), path: url.pathname, status: null, body, answer: null, done: false };
      device.api.push(entry); log.push(entry); inFlight.set(request, entry);
      return;
    }
    if (META_HOST.test(url.hostname) || url.protocol === 'data:' || url.protocol === 'blob:') return;
    device.thirdParty.push({ t: Date.now() - t0, scenario, url: request.url() });
  });
  context.on('response', async (response) => {
    const entry = inFlight.get(response.request());
    if (!entry) return;
    entry.tResponse = Date.now() - t0;
    entry.status = response.status();
    try { entry.answer = (await response.json()).data; } catch { /* not json */ }
    entry.done = true;
  });
  context.on('requestfailed', (request) => {
    const entry = inFlight.get(request);
    if (entry && !entry.done) { entry.failed = (request.failure() && request.failure().errorText) || 'failed'; entry.done = true; }
  });
  device.page = await context.newPage();
  device.page.on('pageerror', (error) => device.errors.push({ scenario, message: String(error.message).slice(0, 300) }));
  device.page.setDefaultTimeout(45000);
  device.page.setDefaultNavigationTimeout(90000);
  return device;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function goto(device, route) {
  await device.page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
  await device.page.waitForLoadState('load').catch(() => {});
}

/** Wait until the component has asked for the public configuration at least `n` times on this device. */
async function settle(device, ms = 4000) { await sleep(ms); }

async function shot(device, name) {
  const file = path.join(OUT, 'screenshots', `${name}.jpg`);
  await device.page.screenshot({ path: file, type: 'jpeg', quality: 62 });
  return path.relative(OUT, file);
}

const prompt = (device) => device.page.locator('section[aria-label="Marketing measurement consent"]');
async function promptVisible(device, timeout = 15000) {
  try { await prompt(device).waitFor({ state: 'visible', timeout }); return true; } catch { return false; }
}

/** Sign in through the site's own form. Staff use their own portal (e.g. '/admin/login'). */
async function signIn(device, email, password = 'Password123!', loginPath = '/login') {
  await goto(device, loginPath);
  // The production page is server-rendered: wait until React has attached to the form, or the click is a plain HTML submit.
  await device.page.waitForFunction(() => {
    const form = document.querySelector('form');
    return Boolean(form) && Object.keys(form).some((key) => key.startsWith('__reactProps$'));
  }, null, { timeout: 60000 });
  // A late re-render can reset a field typed into too early: type, wait, and confirm both values held.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await device.page.locator('#email').fill(email);
    await device.page.locator('#password').fill(password);
    await sleep(400);
    const held = (await device.page.locator('#email').inputValue()) === email && (await device.page.locator('#password').inputValue()) === password;
    if (held) break;
  }
  await Promise.all([
    device.page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 90000 }),
    device.page.locator('form button[type="submit"]').first().click(),
  ]);
  await device.page.waitForLoadState('load').catch(() => {});
}

/** What the page holds: consent records, the stand-in's record of fbq calls, cookies, script tags. */
async function pageState(device) {
  const inPage = await device.page.evaluate(() => {
    const read = (key) => { try { return JSON.parse(window.localStorage.getItem(key) || 'null'); } catch { return 'unparseable'; } };
    const standIn = window.__metaStandIn || null;
    return {
      url: location.pathname,
      consent: read('wmpc:marketing-measurement-consent:v2'),
      fired: read('wmpc:meta-pixel:fired:v1'),
      hasToken: Boolean(window.localStorage.getItem('wmpc_access_token')),
      metaScriptTags: Array.from(document.scripts).filter((s) => /facebook|fbevents/i.test(s.src)).map((s) => s.src),
      fbqDefined: typeof window.fbq === 'function',
      fbqStubQueue: window.fbq && window.fbq.queue ? JSON.parse(JSON.stringify(window.fbq.queue)) : null,
      standIn: standIn ? { calls: standIn.calls, sent: standIn.sent, held: standIn.held, consent: standIn.consent } : null,
      documentCookie: document.cookie.split('; ').filter(Boolean).map((c) => c.split('=')[0]),
    };
  });
  const cookies = (await device.context.cookies()).map((c) => c.name);
  return { ...inPage, cookies };
}

const metaRequests = (device, since = 0) => device.meta.filter((entry) => entry.t >= since);
const apiCalls = (device, pattern, since = 0) => device.api.filter((entry) => entry.t >= since && pattern.test(entry.path));
const now = () => Date.now() - t0;

function save(extra = {}) {
  fs.mkdirSync(OUT, { recursive: true });
  const failed = checks.filter((item) => !item.pass);
  fs.writeFileSync(path.join(OUT, 'network-log.json'), JSON.stringify(log, null, 1));
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ ranAt: new Date().toISOString(), base: BASE, total: checks.length, passed: checks.length - failed.length, failed: failed.length, checks, ...extra }, null, 1));
  return failed;
}

module.exports = { REPO, BASE, OUT, launch, newDevice, goto, settle, shot, prompt, promptVisible, signIn, pageState, metaRequests, apiCalls, now, check, setScenario, save, sleep, log, checks };
