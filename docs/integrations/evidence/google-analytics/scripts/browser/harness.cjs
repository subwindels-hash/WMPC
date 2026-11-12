// WMPC Google Analytics 4 — real-browser verification harness (Playwright + Chromium).
// How to run it: ../../README.md ("The run in a real browser"). Environment:
//   WMPC_BASE          site under test (default http://127.0.0.1:3000)
//   WMPC_EVIDENCE      where results.json, network-log.json and screenshots/ are written
//                      (default: ../../real-browser)
//   WMPC_CHROMIUM      path to a Chromium binary (default: the one Playwright has installed)
//   WMPC_CHROMIUM_LIB  optional directory of shared libraries for that binary
//   WMPC_FONTCONFIG    optional fontconfig directory for that binary
//
// Google cannot be reached from the verification sandbox, and must not be: every request a page
// makes to a host of Google's tag is answered here — the script with the labelled stand-in in
// google-tag-stand-in.js, everything else with an empty answer — and written to the log, whichever
// code made it. Requests to any other outside host are refused and listed.
const fs = require('fs');
const path = require('path');
const REPO = path.resolve(__dirname, '..', '..', '..', '..', '..', '..');
const { chromium } = require(path.join(REPO, 'frontend', 'node_modules', 'playwright-core'));

const BASE = process.env.WMPC_BASE || 'http://127.0.0.1:3000';
const ORIGIN = new URL(BASE).origin;
const OUT = process.env.WMPC_EVIDENCE || path.resolve(__dirname, '..', '..', 'real-browser');
const STAND_IN = fs.readFileSync(path.join(__dirname, 'google-tag-stand-in.js'), 'utf8');
/** Hosts Google's tag is loaded from or reports to. */
const TAG_HOST = /(^|\.)(googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net|googleadservices\.com|googlesyndication\.com)$/i;
const isTagRequest = (url) => TAG_HOST.test(url.hostname) || (/(^|\.)google\.com$/i.test(url.hostname) && /^\/(g\/collect|ccm\/|pagead\/|gtag\/)/.test(url.pathname));
/** Calls to WMPC's own API that this verification is about. */
const WATCHED_API = /\/api\/v1\/(analytics\/google-analytics|consent-center\/consents|admin\/google-analytics|visitor-intelligence)/;
const t0 = Date.now();
const log = [];     // every request to a Google tag host and every watched API call, in order, all devices
const checks = [];  // { scenario, name, pass, detail }
const observations = []; // things seen that are recorded but not judged
let scenario = '';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const now = () => Date.now() - t0;

function setScenario(name) { scenario = name; console.log(`\n=== ${name}`); }
function check(name, pass, detail) {
  checks.push({ scenario, name, pass: Boolean(pass), detail: detail === undefined ? null : detail });
  console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${name}${detail === undefined || pass ? '' : '  -> ' + JSON.stringify(detail).slice(0, 600)}`);
}
function observe(name, detail) {
  observations.push({ scenario, name, detail });
  console.log(`  NOTE  ${name}: ${JSON.stringify(detail).slice(0, 300)}`);
}
async function waitFor(condition, timeout = 15000, step = 100) {
  const deadline = Date.now() + timeout;
  for (;;) {
    if (await condition()) return true;
    if (Date.now() > deadline) return false;
    await sleep(step);
  }
}

async function launch() {
  if (process.env.WMPC_CHROMIUM_LIB) process.env.LD_LIBRARY_PATH = [process.env.WMPC_CHROMIUM_LIB, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
  if (process.env.WMPC_FONTCONFIG) process.env.FONTCONFIG_PATH = process.env.WMPC_FONTCONFIG;
  return chromium.launch({
    ...(process.env.WMPC_CHROMIUM ? { executablePath: process.env.WMPC_CHROMIUM } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-zygote'],
  });
}

/**
 * One "device": a browser profile with its own storage, cookies and network log.
 * `visitorDelayMs` holds back the answers of Visitor Intelligence's server by that long (a slow server).
 */
async function newDevice(browser, label, options = {}) {
  const context = await browser.newContext({
    viewport: options.viewport || { width: 1280, height: 860 },
    locale: 'en-GB',
    timezoneId: 'Africa/Lagos',
    ...(options.phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
  });
  const device = { label, context, google: [], api: [], thirdParty: [], errors: [], visitorDelayMs: options.visitorDelayMs || 0, blockScript: Boolean(options.blockScript) };

  await context.route((url) => url.origin !== ORIGIN && /^https?:$/.test(url.protocol), async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (!isTagRequest(url)) {
      device.thirdParty.push({ t: now(), scenario, url: request.url(), resourceType: request.resourceType() });
      return route.abort('blockedbyclient');
    }
    const entry = { t: now(), device: label, scenario, kind: 'google', method: request.method(), host: url.hostname, path: url.pathname, url: request.url(), resourceType: request.resourceType(), page: null };
    try { entry.page = new URL(request.frame().url()).pathname; } catch { /* no frame */ }
    if (/\/(gtag\/js|gtm\.js)$/.test(url.pathname)) {
      entry.what = 'script';
      entry.id = url.searchParams.get('id');
      if (device.blockScript) {
        entry.answer = 'blocked (as a content blocker would)';
        device.google.push(entry); log.push(entry);
        return route.abort('blockedbyclient');
      }
      entry.answer = 'stand-in script served';
      device.google.push(entry); log.push(entry);
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: STAND_IN });
    }
    if (/\/collect$/.test(url.pathname)) {
      entry.what = 'hit';
      entry.to = url.searchParams.get('tid');
      entry.event = url.searchParams.get('en');
      entry.location = url.searchParams.get('dl');
      entry.referrer = url.searchParams.get('dr');
      entry.title = url.searchParams.get('dt');
      entry.gcs = url.searchParams.get('gcs');
      entry.automatic = url.searchParams.get('auto') === '1';
      try { const body = request.postDataJSON(); entry.params = body.params; entry.consent = body.consent; } catch { entry.params = null; }
    } else {
      entry.what = 'other';
    }
    entry.answer = 'answered locally (empty)';
    device.google.push(entry); log.push(entry);
    return route.fulfill({ status: 204, body: '' });
  });

  // A slow Visitor Intelligence server, when asked for: its answers are held back, nothing else is changed.
  await context.route((url) => url.origin === ORIGIN && /\/api\/v1\/visitor-intelligence\/track$/.test(url.pathname), async (route) => {
    if (device.visitorDelayMs > 0) await sleep(device.visitorDelayMs);
    try { await route.continue(); } catch { /* the page went away meanwhile */ }
  });

  // Watched API calls are logged when the page SENDS them (`t`) and completed when the answer
  // arrives (`tResponse`, `status`, `answer`), so the log is in the order the page acted.
  const inFlight = new Map();
  context.on('request', (request) => {
    let url;
    try { url = new URL(request.url()); } catch { return; }
    if (url.origin !== ORIGIN || !WATCHED_API.test(url.pathname)) return;
    let body = null;
    try { body = request.postDataJSON(); } catch { /* no body */ }
    const entry = { t: now(), tResponse: null, device: label, scenario, kind: 'api', method: request.method(), path: url.pathname, query: url.search || undefined, status: null, body, answer: null, done: false };
    device.api.push(entry); log.push(entry); inFlight.set(request, entry);
  });
  context.on('response', async (response) => {
    const entry = inFlight.get(response.request());
    if (!entry) return;
    entry.tResponse = now();
    entry.status = response.status();
    try { entry.answer = (await response.json()).data; } catch { /* not json */ }
    entry.done = true;
  });
  context.on('requestfailed', (request) => {
    const entry = inFlight.get(request);
    if (entry && !entry.done) { entry.failed = (request.failure() && request.failure().errorText) || 'failed'; entry.done = true; }
  });

  device.page = await context.newPage();
  device.page.on('pageerror', (error) => device.errors.push({ t: now(), scenario, message: String(error.message).slice(0, 400) }));
  device.page.setDefaultTimeout(45000);
  device.page.setDefaultNavigationTimeout(90000);
  return device;
}

/** A full page load, as when an address is typed or a link is opened from outside. */
async function goto(device, route) {
  await device.page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
  await device.page.waitForLoadState('load').catch(() => {});
  await hydrated(device);
}

/** The production page is server-rendered: wait until React has attached to it. */
async function hydrated(device, timeout = 60000) {
  await device.page.waitForFunction(() => {
    const root = document.body && document.body.firstElementChild;
    const probe = document.querySelector('a[href], button, form');
    return Boolean(root) && Boolean(probe) && Object.keys(probe).some((key) => key.startsWith('__reactProps$') || key.startsWith('__reactFiber$'));
  }, null, { timeout }).catch(() => {});
}

/** Move to another page inside the site without a page load, as a click on a link does. */
async function navigate(device, href) {
  const moved = await device.page.evaluate((target) => {
    const router = window.next && window.next.router;
    if (router && typeof router.push === 'function') { router.push(target); return 'router'; }
    return null;
  }, href);
  if (!moved) throw new Error('the site router is not reachable from the page');
  const wanted = new URL(BASE + href);
  await device.page.waitForFunction((expected) => window.location.pathname === expected.pathname && window.location.search === expected.search, { pathname: wanted.pathname, search: wanted.search }, { timeout: 60000 });
  await sleep(400);
}

async function shot(device, name, options = {}) {
  const file = path.join(OUT, 'screenshots', `${name}.jpg`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await device.page.screenshot({ path: file, type: 'jpeg', quality: 62, ...options });
  return path.relative(OUT, file);
}

/** This integration's question. */
const prompt = (device) => device.page.locator('section[aria-label="Google Analytics consent"]');
/** Visitor Intelligence's own question (main's component): a bar across the bottom. */
const bar = (device) => device.page.locator('[role="dialog"][aria-label="Analytics privacy notice"]');
/** The Meta Pixel's own question (main's component). */
const marketingPrompt = (device) => device.page.locator('section[aria-label="Marketing measurement consent"]');
/** The control on the Privacy page. */
const preference = (device) => device.page.locator('section[aria-label="Google Analytics preference"]');
const visible = async (locator, timeout = 15000) => {
  try { await locator.waitFor({ state: 'visible', timeout }); return true; } catch { return false; }
};
const hidden = async (locator, timeout = 15000) => {
  try { await locator.waitFor({ state: 'hidden', timeout }); return true; } catch { return false; }
};
const isVisible = (locator) => locator.isVisible().catch(() => false);

/** Sign in through the site's own form. Staff use their own portal (e.g. '/admin/login'). */
async function signIn(device, email, password = 'Password123!', loginPath = '/login') {
  await goto(device, loginPath);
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
  await hydrated(device);
}

/** What the page holds: consent records, Google's queue and switches, the stand-in's record, cookies, script tags. */
async function pageState(device) {
  const inPage = await device.page.evaluate(() => {
    const read = (key) => { try { return JSON.parse(window.localStorage.getItem(key) || 'null'); } catch { return 'unparseable'; } };
    const raw = (key) => { try { return window.localStorage.getItem(key); } catch { return 'unreadable'; } };
    const standIn = window.__googleTagStandIn || null;
    const switches = {};
    for (const key of Object.keys(window)) if (key.startsWith('ga-disable-')) switches[key] = window[key];
    return {
      url: location.pathname + location.search,
      consent: read('wmpc:analytics-measurement-consent:v1'),
      visitorConsent: raw('wmpc_vi_consent'),
      visitorNoticeAnswered: raw('wmpc_vi_consent_notice_dismissed'),
      hasToken: Boolean(raw('wmpc_access_token')),
      switches,
      queueLength: Array.isArray(window.dataLayer) ? window.dataLayer.length : null,
      // Google's queue as it stands, whoever wrote to it (gtag commands are `arguments` objects).
      queue: Array.isArray(window.dataLayer)
        ? Array.from(window.dataLayer).map((entry) => {
          try { return JSON.parse(JSON.stringify(Object.prototype.toString.call(entry) === '[object Arguments]' ? Array.from(entry) : entry)); } catch { return String(entry); }
        })
        : null,
      gtagDefined: typeof window.gtag === 'function',
      googleScriptTags: Array.from(document.scripts).map((s) => s.src).filter((src) => /googletagmanager|google-analytics/i.test(src)),
      standIn: standIn ? { loads: standIn.loads, src: standIn.src, commands: standIn.commands, ignored: standIn.ignored, hits: standIn.hits, held: standIn.held, targets: standIn.targets, globals: standIn.globals, consent: standIn.consent() } : null,
      documentCookies: document.cookie.split('; ').filter(Boolean).map((c) => c.split('=')[0]),
    };
  });
  const cookies = (await device.context.cookies()).map((c) => c.name);
  return { ...inPage, cookies };
}

const googleRequests = (device, since = 0) => device.google.filter((entry) => entry.t >= since);
const scripts = (device, since = 0) => googleRequests(device, since).filter((entry) => entry.what === 'script');
const hits = (device, since = 0) => googleRequests(device, since).filter((entry) => entry.what === 'hit');
const apiCalls = (device, pattern, since = 0) => device.api.filter((entry) => entry.t >= since && pattern.test(entry.path));
const gaCookies = (names) => names.filter((name) => /^(_ga|_ga_.+|_gid|_gat.*)$/.test(name));

/**
 * What a tap at the middle of an element would land on: the element itself (or something inside
 * it), or whatever lies above it there.
 */
async function tapTarget(locator) {
  return locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const top = document.elementFromPoint(x, y);
    const describe = (node) => (node ? `${node.tagName.toLowerCase()}${node.getAttribute('aria-label') ? `[aria-label="${node.getAttribute('aria-label')}"]` : ''}: ${(node.textContent || '').trim().slice(0, 40)}` : null);
    const inView = box.width > 0 && box.height > 0 && y >= 0 && y <= window.innerHeight && x >= 0 && x <= window.innerWidth;
    return { reachable: Boolean(top) && (top === element || element.contains(top)), inView, lands: describe(top), box: { left: Math.round(box.left), top: Math.round(box.top), width: Math.round(box.width), height: Math.round(box.height) } };
  });
}

function save(extra = {}) {
  fs.mkdirSync(OUT, { recursive: true });
  const failed = checks.filter((item) => !item.pass);
  fs.writeFileSync(path.join(OUT, 'network-log.json'), JSON.stringify(log, null, 1));
  fs.writeFileSync(path.join(OUT, process.env.WMPC_RESULTS_FILE || 'results.json'), JSON.stringify({
    ranAt: new Date().toISOString(), base: BASE, total: checks.length, passed: checks.length - failed.length, failed: failed.length,
    googleReached: false,
    note: 'Google was not involved. Its tag was replaced by the stand-in in scripts/browser/google-tag-stand-in.js and every request to its hosts was answered locally.',
    checks, observations, ...extra,
  }, null, 1));
  return failed;
}

module.exports = {
  REPO, BASE, ORIGIN, OUT, launch, newDevice, goto, hydrated, navigate, shot, prompt, bar, marketingPrompt, preference, visible, hidden, isVisible, signIn, pageState,
  googleRequests, scripts, hits, apiCalls, gaCookies, tapTarget, now, sleep, waitFor, check, observe, setScenario, save, log, checks, observations,
};
