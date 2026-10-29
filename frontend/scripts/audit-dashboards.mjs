#!/usr/bin/env node
/**
 * Live dashboard route evidence collector.
 *
 * This does not certify a route merely because it renders. It records the
 * role, final URL, runtime/HTTP failures, workspace expansion, controls and
 * viewport overflow for every statically discoverable dashboard page. CRUD,
 * validation and persistence workflows are separate follow-up gates.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const frontend = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const appDir = path.join(frontend, 'src/app');
const baseURL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3100';
const apiURL = process.env.E2E_API_URL || 'http://127.0.0.1:5000/api/v1';
const mobile = process.argv.includes('--mobile');
const only = process.argv.find((arg) => arg.startsWith('--only='))?.slice('--only='.length);
const failOnError = process.argv.includes('--fail-on-error');
const password = process.env.WMPC_AUDIT_PASSWORD || 'Password123!';
const accounts = {
  CUSTOMER: 'customer@windels.test',
  VENDOR: 'vendor@windels.test',
  DELIVERY: 'delivery@windels.test',
  ADMIN: 'admin@windels.test',
  SUPER_ADMIN: 'superadmin@windels.test',
  CONTROL_ADMIN: 'controladmin@windels.test',
};
const rolePriority = ['CONTROL_ADMIN', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'SUPER_ADMIN'];

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function routeFor(file) {
  const relative = path.relative(appDir, file).replace(/\\/g, '/').replace(/\/page\.tsx$/, '');
  return relative ? `/${relative}` : '/';
}

function roleRequirements(route, pageFile) {
  const directory = path.dirname(pageFile);
  const relativeDirectory = path.relative(appDir, directory);
  const segments = relativeDirectory ? relativeDirectory.split(path.sep) : [];
  const sources = [];
  for (let index = 0; index <= segments.length; index += 1) {
    const dir = path.join(appDir, ...segments.slice(0, index));
    for (const name of ['layout.tsx', index === segments.length ? 'page.tsx' : '']) {
      if (!name) continue;
      const file = path.join(dir, name);
      if (fs.existsSync(file)) sources.push(fs.readFileSync(file, 'utf8'));
    }
  }
  const text = sources.join('\n');
  const requirements = [];
  for (const match of text.matchAll(/allowedRoles=\{\[([^\]]+)\]\}/g)) {
    requirements.push([...match[1].matchAll(/'([^']+)'/g)].map((item) => item[1]));
  }
  for (const match of text.matchAll(/requiredRole=\{?['"]([A-Z_]+)['"]\}?/g)) requirements.push([match[1]]);
  let candidates = requirements.length
    ? rolePriority.filter((role) => requirements.every((roles) => roles.includes(role)))
    : [];
  const workspace = /workspace=\{/.test(text);
  if (!candidates.length && workspace) candidates = ['ADMIN'];
  if (!candidates.length && /(?:^|\/)(?:vendor|dashboard\/vendor)(?:\/|$)/.test(route)) candidates = ['VENDOR'];
  if (!candidates.length && /(?:^|\/)(?:dashboard\/)?(?:super-admin|admin)(?:\/|$)/.test(route)) candidates = ['SUPER_ADMIN'];
  if (!candidates.length && /(?:^|\/)(?:dashboard\/)?control-admin(?:\/|$)/.test(route)) candidates = ['CONTROL_ADMIN'];
  if (!candidates.length && /(?:^|\/)(?:dashboard\/)?delivery(?:\/|$)/.test(route)) candidates = ['DELIVERY'];
  if (!candidates.length) candidates = ['CUSTOMER'];
  const dashboard = requirements.length > 0 || workspace || /ProtectedRoute|PortalGuard|DashboardLayout/.test(text);
  return { dashboard, role: candidates[0], requirements, workspace };
}

const manifest = walk(appDir)
  .filter((file) => file.endsWith('/page.tsx'))
  .map((file) => ({ route: routeFor(file), file, ...roleRequirements(routeFor(file), file) }))
  .sort((a, b) => a.route.localeCompare(b.route));
const dynamicDashboardRoutes = manifest.filter((entry) => entry.dashboard && entry.route.includes('[')).map((entry) => entry.route);
// Dynamic editors require records created by their own workflow tests; a
// literal "[id]" navigation would be a false 404, not product evidence.
const selected = manifest.filter((entry) => entry.dashboard && !entry.route.includes('[') && (!only || entry.route === only));
const output = path.join(frontend, 'test-results', mobile ? 'dashboard-routes-mobile.json' : 'dashboard-routes-desktop.json');
fs.mkdirSync(path.dirname(output), { recursive: true });

async function login(role) {
  const response = await fetch(`${apiURL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': '1' },
    body: JSON.stringify({ email: accounts[role], password }),
  });
  const body = await response.json();
  if (!response.ok || !body.data?.accessToken) throw new Error(`${role} login failed (${response.status}): ${JSON.stringify(body)}`);
  return body.data;
}

const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader'],
});
// Capability-gate contract: these endpoints answer 503 when the feature is
// switched off for the environment or when an optional provider probe says the
// runtime is unavailable. Their pages must render without the capability and
// tell the user why, so the response is recorded as a gate (still reported in
// the JSON and the summary) rather than as an unexplained HTTP failure.
// Anything outside this list — including a 500 on these same paths — stays a
// failure.
const CAPABILITY_GATES = [
  { path: '/api/v1/ai-agent/runtime/health', statuses: [503], code: 'AI_RUNTIME_UNAVAILABLE' },
  { path: '/api/v1/gift-card-trading/payouts/banks', statuses: [503], code: 'GIFT_CARD_TRADING_DISABLED' },
  { path: '/api/v1/gift-card-trading/payouts/withdrawability', statuses: [503], code: 'GIFT_CARD_TRADING_DISABLED' },
];
// The Nigerian-services launch gate answers 503 SERVICE_NOT_LAUNCHED for a whole
// surface whose provider is not verified in this environment. It is classified by
// its documented error code from the response body (below) rather than by path,
// so every gated endpoint is covered without hardcoding each one.
const LAUNCH_GATE_CODE = 'SERVICE_NOT_LAUNCHED';

function capabilityGate(url, status) {
  const pathname = url.slice(baseURL.length).split('?')[0];
  return CAPABILITY_GATES.find((gate) => gate.path === pathname && gate.statuses.includes(status)) ?? null;
}
// A cancelled same-origin RSC prefetch is the router dropping a speculative
// fetch (navigation finished first), not a broken request.
function isAbortedPrefetch(request) {
  return request.failure()?.errorText === 'net::ERR_ABORTED'
    && request.url().startsWith(baseURL)
    && /[?&]_rsc=/.test(request.url());
}

const results = [];
let active = null;
try {
  for (const role of rolePriority.filter((item) => selected.some((entry) => entry.role === item))) {
    // Access tokens live 15 minutes. A full sweep can outlast that, so the
    // session is refreshed proactively and the route is retried once if a 401
    // still appears — otherwise every page after expiry looks like a failure.
    // A mutable holder is what the init script reads, so a re-login is picked up
    // by the next navigation instead of being captured once at context creation.
    const session = { tokens: await login(role) };
    let sessionIssuedAt = Date.now();
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
      isMobile: mobile,
      hasTouch: mobile,
      serviceWorkers: 'block',
    });
    await context.addInitScript((holder) => {
      if (window !== window.top) return;
      localStorage.setItem('wmpc_access_token', holder.tokens.accessToken);
      localStorage.setItem('wmpc_refresh_token', holder.tokens.refreshToken);
      localStorage.setItem('wmpc_tenant_id', '1');
    }, session);
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    // Re-login only when the token is nearly expired, and always follow it with
    // a full navigation: the app boots its session from localStorage, so writing
    // the keys alone would leave the in-memory token stale. (A fresh login also
    // rotates the refresh token, which invalidates the one the open page holds —
    // another reason not to do this mid-run unless necessary.)
    const refreshSession = async () => {
      session.tokens = await login(role);
      sessionIssuedAt = Date.now();
      return session.tokens;
    };
    page.on('pageerror', (error) => active?.pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') active?.consoleErrors.push(message.text().slice(0, 1000));
    });
    page.on('response', (response) => {
      if (!active || !response.url().startsWith(baseURL) || response.status() < 400) return;
      const entry = { status: response.status(), method: response.request().method(), url: response.url().slice(baseURL.length) };
      const gate = capabilityGate(response.url(), response.status());
      if (gate) { active.capabilityGates.push({ ...entry, code: gate.code }); return; }
      if (response.status() === 503) {
        // Read the body to see whether this is the documented launch gate.
        active.pendingInspections.push(
          response.json()
            .then((body) => {
              const code = body?.error?.code;
              if (code === LAUNCH_GATE_CODE) active.capabilityGates.push({ ...entry, code });
              else active.httpErrors.push(entry);
            })
            .catch(() => active.httpErrors.push(entry)),
        );
        return;
      }
      active.httpErrors.push(entry);
    });
    page.on('requestfailed', (request) => {
      if (!active) return;
      if (isAbortedPrefetch(request)) active.abortedPrefetches.push({ url: request.url() });
      else active.requestFailures.push({ url: request.url(), error: request.failure()?.errorText });
    });

    for (const entry of selected.filter((item) => item.role === role)) {
      active = {
        route: entry.route,
        role,
        viewport: mobile ? '390x844' : '1440x1000',
        dynamic: /\[[^]]+\]/.test(entry.route),
        workspace: entry.workspace,
        finalUrl: null,
        headings: [],
        controls: {},
        pageErrors: [],
        consoleErrors: [],
        httpErrors: [],
        capabilityGates: [],
        pendingInspections: [],
        abortedPrefetches: [],
        requestFailures: [],
        navigationError: null,
        overflow: null,
        workspaceOpened: false,
        errorText: [],
      };
      results.push(active);
      console.log(`[${results.length}/${selected.length}] ${role} ${entry.route}`);
      try {
        // Refresh before navigating if the token is old, then retry once if the
        // page still comes back unauthenticated.
        if (Date.now() - sessionIssuedAt > 8 * 60 * 1000) await refreshSession();
        const navigate = () => page.goto(`${baseURL}${entry.route}`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
        let response = await navigate();
        active.documentStatus = response?.status() ?? null;
        await page.waitForLoadState('networkidle', { timeout: 6_000 }).catch(() => undefined);
        await Promise.all(active.pendingInspections);
        const unauthenticated = active.httpErrors.some((error) => error.status === 401);
        if (unauthenticated) {
          await refreshSession();
          // Discard the 401 noise from the stale attempt so the retry is judged
          // on its own responses.
          active.httpErrors.length = 0;
          active.capabilityGates.length = 0;
          active.pendingInspections.length = 0;
          active.pageErrors.length = 0;
          active.consoleErrors.length = 0;
          active.requestFailures.length = 0;
          response = await navigate();
          active.documentStatus = response?.status() ?? null;
          await page.waitForLoadState('networkidle', { timeout: 6_000 }).catch(() => undefined);
          active.authenticatedRetry = true;
        }
        if (entry.workspace) {
          const opener = page.getByRole('button', { name: 'Open interactive console', exact: true });
          if (await opener.count()) {
            await opener.click();
            active.workspaceOpened = true;
            await page.waitForLoadState('networkidle', { timeout: 6_000 }).catch(() => undefined);
          }
        }
        await page.waitForTimeout(350);
        active.finalUrl = page.url().slice(baseURL.length);
        active.headings = (await page.locator('h1, h2').allTextContents()).slice(0, 20).map((text) => text.trim()).filter(Boolean);
        active.controls = {
          buttons: await page.getByRole('button').count(),
          links: await page.getByRole('link').count(),
          forms: await page.locator('form').count(),
          inputs: await page.locator('input, select, textarea').count(),
        };
        active.overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
        const body = await page.locator('body').innerText();
        active.errorText = [...new Set(body.split('\n').map((line) => line.trim()).filter((line) => /something went wrong|failed to|unable to|error|access denied|not found|forbidden|unauthorized/i.test(line)))].slice(0, 20);
      } catch (error) {
        active.navigationError = String(error?.message || error);
        active.finalUrl = page.url().slice(baseURL.length);
      }
      // Let any in-flight 503 body inspections land before the record is written.
      await Promise.all(active.pendingInspections);
      delete active.pendingInspections;
      fs.writeFileSync(output, JSON.stringify({ generatedAt: new Date().toISOString(), manifest: manifest.map(({ route, dashboard, role, workspace }) => ({ route, dashboard, role, workspace })), results }, null, 2));
    }
    await context.close();
  }
} finally {
  await browser.close();
}

const failures = results.filter((result) => result.navigationError || result.pageErrors.length || result.httpErrors.length || result.requestFailures.length || result.finalUrl !== result.route || (result.workspace && !result.workspaceOpened));
const gated = results.filter((result) => result.capabilityGates?.length).map((result) => ({ route: result.route, role: result.role, gates: result.capabilityGates }));
const aborted = results.reduce((total, result) => total + (result.abortedPrefetches?.length ?? 0), 0);
console.log(`Evidence written to ${output}`);
console.log(JSON.stringify({
  dashboardRoutes: selected.length,
  dynamicWorkflowRoutesPending: dynamicDashboardRoutes,
  totalPages: manifest.length,
  failures: failures.length,
  failedRoutes: failures.map((result) => `${result.role} ${result.route}`),
  capabilityGatedRoutes: gated,
  abortedPrefetches: aborted,
  output,
}, null, 2));
if (failOnError && failures.length) process.exitCode = 1;
