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
// Credentials come from the environment only; nothing is hardcoded:
//   AUDIT_<ROLE>_EMAIL / AUDIT_<ROLE>_PASSWORD   (e.g. AUDIT_VENDOR_EMAIL)
// Supply real accounts from a non-production environment.
const AUDIT_ROLES = ['CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'];
const accounts = {};
const passwords = {};
for (const role of AUDIT_ROLES) {
  const email = process.env[`AUDIT_${role}_EMAIL`];
  const pass = process.env[`AUDIT_${role}_PASSWORD`];
  if (email && pass) {
    accounts[role] = email;
    passwords[role] = pass;
  }
}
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
  if (!accounts[role]) throw new Error(`Set AUDIT_${role}_EMAIL and AUDIT_${role}_PASSWORD to audit ${role} routes.`);
  const response = await fetch(`${apiURL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': '1' },
    body: JSON.stringify({ email: accounts[role], password: passwords[role] }),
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
const results = [];
let active = null;
try {
  for (const role of rolePriority.filter((item) => selected.some((entry) => entry.role === item))) {
    const tokens = await login(role);
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
      isMobile: mobile,
      hasTouch: mobile,
      serviceWorkers: 'block',
    });
    await context.addInitScript((session) => {
      if (window !== window.top) return;
      localStorage.setItem('wmpc_access_token', session.accessToken);
      localStorage.setItem('wmpc_refresh_token', session.refreshToken);
      localStorage.setItem('wmpc_tenant_id', '1');
    }, tokens);
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    page.on('pageerror', (error) => active?.pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') active?.consoleErrors.push(message.text().slice(0, 1000));
    });
    page.on('response', (response) => {
      if (response.url().startsWith(baseURL) && response.status() >= 400) {
        active?.httpErrors.push({ status: response.status(), method: response.request().method(), url: response.url().slice(baseURL.length) });
      }
    });
    page.on('requestfailed', (request) => active?.requestFailures.push({ url: request.url(), error: request.failure()?.errorText }));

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
        requestFailures: [],
        navigationError: null,
        overflow: null,
        workspaceOpened: false,
        errorText: [],
      };
      results.push(active);
      console.log(`[${results.length}/${selected.length}] ${role} ${entry.route}`);
      try {
        const response = await page.goto(`${baseURL}${entry.route}`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
        active.documentStatus = response?.status() ?? null;
        await page.waitForLoadState('networkidle', { timeout: 6_000 }).catch(() => undefined);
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
      fs.writeFileSync(output, JSON.stringify({ generatedAt: new Date().toISOString(), manifest: manifest.map(({ route, dashboard, role, workspace }) => ({ route, dashboard, role, workspace })), results }, null, 2));
    }
    await context.close();
  }
} finally {
  await browser.close();
}

const failures = results.filter((result) => result.navigationError || result.pageErrors.length || result.httpErrors.length || result.requestFailures.length || result.finalUrl !== result.route || (result.workspace && !result.workspaceOpened));
console.log(`Evidence written to ${output}`);
console.log(JSON.stringify({ dashboardRoutes: selected.length, dynamicWorkflowRoutesPending: dynamicDashboardRoutes, totalPages: manifest.length, failures: failures.length, output }, null, 2));
if (failOnError && failures.length) process.exitCode = 1;
