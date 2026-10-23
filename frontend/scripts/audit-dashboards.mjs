#!/usr/bin/env node
/**
 * Web dashboard end-to-end smoke audit.
 *
 * Loads real dashboard pages from the running Next.js server in a DOM, signs in
 * with a real backend account for the role each page allows, and records:
 *   - the page heading that rendered
 *   - every /api request the page made, with its status
 *   - role=alert banners and visible failure copy
 *   - uncaught page errors
 *
 * Usage (server must be running on :3000 and the API on :5000):
 *   node scripts/audit-dashboards.mjs                 # every dashboard page
 *   node scripts/audit-dashboards.mjs /dashboard/admin /dashboard/vendor
 *   BASE=http://localhost:3000 node scripts/audit-dashboards.mjs
 *
 * Exit code 1 when any page fails to render its data or makes a failing call.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { webcrypto } from 'node:crypto';
import { TextEncoder, TextDecoder } from 'node:util';
import { ReadableStream, WritableStream, TransformStream } from 'node:stream/web';
import { JSDOM, VirtualConsole } from 'jsdom';

const BASE = process.env.BASE ?? 'http://localhost:3000';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(REPO, 'frontend/src/app');

// Credentials for the audit accounts come from the environment only:
//   AUDIT_<ROLE>_EMAIL / AUDIT_<ROLE>_PASSWORD   (e.g. AUDIT_VENDOR_EMAIL)
// Nothing is hardcoded; supply real accounts from a non-production environment.
const AUDIT_ROLES = ['SUPER_ADMIN', 'ADMIN', 'VENDOR', 'DELIVERY', 'CUSTOMER', 'CONTROL_ADMIN'];
const ACCOUNTS = Object.fromEntries(
  AUDIT_ROLES.flatMap((role) => {
    const email = process.env[`AUDIT_${role}_EMAIL`];
    const password = process.env[`AUDIT_${role}_PASSWORD`];
    return email && password ? [[role, [email, password]]] : [];
  }),
);
if (Object.keys(ACCOUNTS).length === 0) {
  console.error('Set AUDIT_<ROLE>_EMAIL and AUDIT_<ROLE>_PASSWORD for at least one role (ROLE in ' + AUDIT_ROLES.join(', ') + ').');
  process.exit(2);
}

const ROLE_ORDER = ['ADMIN', 'SUPER_ADMIN', 'VENDOR', 'DELIVERY', 'CUSTOMER', 'CONTROL_ADMIN'];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function dashboardPages() {
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'page.tsx') {
        const route = full.replace(APP, '').replace(/\/page\.tsx$/, '') || '/';
        const src = fs.readFileSync(full, 'utf8');
        const guard = src.match(/allowedRoles=\{?\[([^\]]*)\]/);
        const roles = guard ? guard[1].split(',').map((r) => r.trim().replace(/['"]/g, '')) : null;
        out.push({ route, roles, file: path.relative(REPO, full) });
      }
    }
  };
  walk(path.join(APP, 'dashboard'));
  return out.sort((a, b) => a.route.localeCompare(b.route));
}

const tokens = new Map();
async function login(role) {
  if (tokens.has(role)) return tokens.get(role);
  const [email, password] = ACCOUNTS[role];
  const response = await fetch(`${BASE}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await response.json();
  if (!response.ok || !body?.data?.accessToken) {
    throw new Error(`login failed for ${role} (${email}): ${response.status} ${JSON.stringify(body).slice(0, 200)}`);
  }
  tokens.set(role, body.data);
  return body.data;
}

async function auditPage({ route, role, session }) {
  const pageErrors = [];
  const apiCalls = [];
  const consoleErrors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (error) => {
    const message = error?.message ?? String(error);
    if (/Could not parse CSS|Not implemented: navigation|Not implemented: window\.scrollTo/.test(message)) return;
    pageErrors.push(message.slice(0, 300));
  });
  vc.on('error', (...args) => {
    const message = args.map(String).join(' ').slice(0, 300);
    if (/Not implemented|Could not parse CSS/.test(message)) return;
    consoleErrors.push(message);
  });

  const started = Date.now();
  const dom = await JSDOM.fromURL(`${BASE}${route}`, {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(window) {
      window.TextEncoder = TextEncoder;
      window.TextDecoder = TextDecoder;
      try {
        if (!window.crypto?.randomUUID) {
          Object.defineProperty(window, 'crypto', { configurable: true, value: { randomUUID: () => webcrypto.randomUUID() } });
        }
      } catch { /* jsdom already exposes a crypto object */ }
      window.structuredClone = window.structuredClone ?? ((v) => JSON.parse(JSON.stringify(v)));
      window.ReadableStream = ReadableStream;
      window.WritableStream = WritableStream;
      window.TransformStream = TransformStream;
      window.Request = Request;
      window.Response = Response;
      window.Headers = Headers;
      window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
      window.scrollTo = () => {};
      window.HTMLElement.prototype.scrollIntoView = () => {};
      window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      window.HTMLFormElement.prototype.requestSubmit = function () {
        this.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
      };
      if (session) {
        window.localStorage.setItem('wmpc_access_token', session.accessToken);
        window.localStorage.setItem('wmpc_refresh_token', session.refreshToken);
      }

      const record = (method, url, status, errorCode) => {
        const match = String(url).match(/\/api\/v1(\/[^?#]*)/);
        if (!match) return;
        apiCalls.push({ method: (method ?? 'GET').toUpperCase(), path: match[1], status, ...(errorCode ? { errorCode } : {}) });
      };
      // Deployment gates answer 503 with a machine-readable code. Record the
      // code so a deliberately-disabled capability is reported as a gate
      // instead of a page failure — without hiding the response.
      const codeFrom = (payload) => {
        try {
          const parsed = typeof payload === 'string' ? JSON.parse(payload) : payload;
          return parsed?.error?.code ?? null;
        } catch { return null; }
      };
      const open = window.XMLHttpRequest.prototype.open;
      window.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
        this.__audit = { method, url };
        return open.call(this, method, url, ...rest);
      };
      const send = window.XMLHttpRequest.prototype.send;
      window.XMLHttpRequest.prototype.send = function (...args) {
        this.addEventListener('loadend', () => {
          let body = '';
          try { body = this.responseType === '' || this.responseType === 'text' ? this.responseText : ''; } catch { /* unreadable body */ }
          if (this.__audit) record(this.__audit.method, this.__audit.url, this.status, codeFrom(body));
        });
        return send.apply(this, args);
      };
      if (typeof window.fetch === 'function') {
        const originalFetch = window.fetch.bind(window);
        window.fetch = (input, init) => {
          const url = typeof input === 'string' ? input : input?.url ?? String(input);
          const method = init?.method ?? (typeof input === 'object' ? input?.method : 'GET');
          return originalFetch(input, init).then((response) => {
            response.clone().json()
              .then((payload) => record(method, url, response.status, payload?.error?.code ?? null))
              .catch(() => record(method, url, response.status));
            return response;
          }, (error) => {
            record(method, url, 0);
            throw error;
          });
        };
      }
    },
  });

  const window = dom.window;
  // Wait for auth bootstrap, data requests and chart rendering, but stop early
  // once the page has been quiet for a while.
  let lastCount = -1;
  for (let i = 0; i < 24; i++) {
    await sleep(500);
    if (apiCalls.length === lastCount && i > 6) break;
    lastCount = apiCalls.length;
  }
  await sleep(800);

  const document = window.document;
  const bodyText = (document.body.textContent ?? '').replace(/\s+/g, ' ').trim();
  // Inline `role="status"` notices explain a degraded-but-expected capability
  // (e.g. the payout gate). Their wording must not be read as a page failure;
  // `role="alert"` banners still count.
  const bodyWithoutNotices = (() => {
    const clone = document.body.cloneNode(true);
    clone.querySelectorAll('[role="status"]').forEach((node) => node.remove());
    return (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
  })();
  const headings = [...document.querySelectorAll('h1, h2')]
    .map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 4);
  const alerts = [...document.querySelectorAll('[role="alert"]')]
    .map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 6);

  const failureCopy = [
    'could not be loaded',
    'could not load',
    'failed to load',
    'unable to load',
    'something went wrong',
    'is unavailable',
    'temporarily unavailable',
    'access denied',
  ].filter((phrase) => bodyWithoutNotices.toLowerCase().includes(phrase));

  const EXPECTED_GATES = new Set(['GIFT_CARD_TRADING_DISABLED', 'QUEUE_UNAVAILABLE']);
  const expectedGates = apiCalls.filter((call) => EXPECTED_GATES.has(call.errorCode));
  const apiFailures = apiCalls.filter((call) => (call.status === 0 || call.status >= 500) && !EXPECTED_GATES.has(call.errorCode));
  const permissionFailures = apiCalls.filter((call) => call.status === 401 || call.status === 403);
  const missingRoutes = apiCalls.filter((call) => call.status === 404);
  const others = apiCalls.filter((call) => call.status >= 400 && ![401, 403, 404].includes(call.status) && call.status < 500);

  const verdict = apiFailures.length || failureCopy.length || alerts.length || pageErrors.length
    ? 'FAIL'
    : permissionFailures.length || missingRoutes.length || others.length || expectedGates.length
      ? 'WARN'
      : 'PASS';

  dom.window.close();

  return {
    route,
    role,
    verdict,
    ms: Date.now() - started,
    headings,
    apiCalls,
    apiFailures,
    expectedGates,
    permissionFailures,
    missingRoutes,
    others,
    alerts,
    failureCopy,
    pageErrors,
    consoleErrors: consoleErrors.slice(0, 4),
    textSample: bodyText.slice(0, 240),
  };
}

const requested = process.argv.slice(2).filter((arg) => arg.startsWith('/'));
const pages = dashboardPages().filter((page) => !requested.length || requested.includes(page.route));
const results = [];

const cleanup = [];
/**
 * `[id]` pages are only meaningful with a real record. A literal `[id]` in the
 * URL exercises the page's missing-parameter branch, not the editor, so create
 * a disposable builder document (SUPER_ADMIN) and delete it afterwards.
 */
async function resolveRoute(page, role) {
  if (!page.route.includes('[id]')) return page.route;
  if (!page.route.startsWith('/dashboard/store-builder/')) return page.route;
  // Create the fixture with the SAME role that will open the page: platform
  // (NULL-tenant) documents written by a SUPER_ADMIN are hidden from a tenant
  // admin by RLS, so a cross-role fixture would 404 through no fault of the UI.
  const session = await login(role);
  const headers = { authorization: `Bearer ${session.accessToken}`, 'content-type': 'application/json' };
  const list = await fetch(`${BASE}/api/v1/builder/documents`, { headers }).then((r) => r.json());
  // Archived rows stay openable, but the audit should exercise a live draft.
  let id = (list?.data ?? []).find((doc) => doc.status !== 'ARCHIVED')?.id;
  let created = false;
  if (!id) {
    const response = await fetch(`${BASE}/api/v1/builder/documents`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ kind: 'PAGE', title: `Dashboard audit page ${Date.now()}` }),
    });
    const body = await response.json();
    id = body?.data?.id;
    created = true;
  }
  if (!id) return page.route;
  if (created) cleanup.push({ id, headers });
  return page.route.replace('[id]', String(id));
}

for (const page of pages) {
  // Choose the least-privileged role the page admits so permission gaps surface.
  const role = ROLE_ORDER.find((candidate) => !page.roles || page.roles.includes(candidate));
  if (!role) {
    results.push({ route: page.route, role: 'NONE', verdict: 'SKIP', reason: 'no test role mapped', apiCalls: [] });
    continue;
  }
  let session = null;
  try {
    session = await login(role);
  } catch (error) {
    results.push({ route: page.route, role, verdict: 'FAIL', reason: String(error.message), apiCalls: [] });
    continue;
  }
  process.stdout.write(`· ${routePad(page.route)} ${role.padEnd(13)} `);
  try {
    const target = await resolveRoute(page, role);
    const result = await auditPage({ route: target, role, session });
    result.route = page.route;
    result.auditedUrl = target;
    results.push(result);
    const failing = result.apiCalls.filter((call) => call.status >= 400).length;
    console.log(`${result.verdict.padEnd(5)} ${result.ms}ms api=${result.apiCalls.length} failed=${failing} ${result.headings[0] ?? ''}`);
    for (const call of result.apiCalls.filter((c) => c.status >= 400)) {
      console.log(`    ${call.status} ${call.method} ${call.path}${call.errorCode ? ` (${call.errorCode})` : ''}`);
    }
    for (const alert of result.alerts) console.log(`    alert: ${alert.slice(0, 160)}`);
    for (const error of result.pageErrors) console.log(`    error: ${error.slice(0, 160)}`);
  } catch (error) {
    results.push({ route: page.route, role, verdict: 'FAIL', reason: String(error?.stack ?? error), apiCalls: [] });
    console.log('FAIL  threw', String(error?.message ?? error));
  }
}

function routePad(route) {
  return route.length > 44 ? route.slice(0, 43) + '…' : route.padEnd(44);
}

for (const { id, headers } of cleanup) {
  const response = await fetch(`${BASE}/api/v1/builder/documents/${id}`, { method: 'DELETE', headers }).catch(() => null);
  if (!response || !response.ok) console.warn(`cleanup: could not delete builder document ${id}`);
}

const summary = {
  generatedAt: new Date().toISOString(),
  base: BASE,
  pages: results.length,
  pass: results.filter((r) => r.verdict === 'PASS').length,
  warn: results.filter((r) => r.verdict === 'WARN').length,
  fail: results.filter((r) => r.verdict === 'FAIL').length,
  skip: results.filter((r) => r.verdict === 'SKIP').length,
};

fs.writeFileSync('/tmp/dashboard-audit.json', JSON.stringify({ summary, results }, null, 2));
console.log('\nSummary:', summary);
console.log('Details: /tmp/dashboard-audit.json');
process.exit(summary.fail ? 1 : 0);
