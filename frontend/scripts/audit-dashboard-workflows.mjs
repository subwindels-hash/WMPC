#!/usr/bin/env node
/** Live, non-mocked dashboard workflow checks against a real API/database. */
import fs from 'node:fs';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';

const frontend = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const baseURL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3100';
const apiURL = process.env.E2E_API_URL || 'http://127.0.0.1:5000/api/v1';
// Credentials come from the environment only; nothing is hardcoded:
//   AUDIT_<ROLE>_EMAIL / AUDIT_<ROLE>_PASSWORD  (ROLE: ADMIN, CUSTOMER, VENDOR)
// Supply real accounts from a non-production environment.
const credentialsByEmail = new Map();
function account(role) {
  const email = process.env[`AUDIT_${role}_EMAIL`];
  const pass = process.env[`AUDIT_${role}_PASSWORD`];
  if (!email || !pass) throw new Error(`Set AUDIT_${role}_EMAIL and AUDIT_${role}_PASSWORD to run these workflow checks.`);
  credentialsByEmail.set(email, pass);
  return email;
}
const runId = `${Date.now()}`;
const output = path.join(frontend, 'test-results', 'dashboard-workflows.json');
const results = [];
const runtimeErrors = [];
const failedResponses = [];
let activeRoute = '';
const sessions = new Map();

async function login(email) {
  if (sessions.has(email)) return sessions.get(email);
  const response = await fetch(`${apiURL}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': '1' },
    body: JSON.stringify({ email, password: credentialsByEmail.get(email) }),
  });
  const body = await response.json();
  if (!response.ok || !body.data?.accessToken) throw new Error(`Login failed for ${email}: ${response.status} ${JSON.stringify(body)}`);
  sessions.set(email, body.data);
  return body.data;
}

async function api(pathname, token, init = {}) {
  const response = await fetch(`${apiURL}${pathname}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': '1', Authorization: `Bearer ${token}`, ...(init.headers || {}) },
  });
  const body = await response.json();
  return { status: response.status, body };
}

const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader'],
});

async function withPage(email, fn) {
  const session = await login(email);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
  await context.addInitScript((tokens) => {
    if (window !== window.top) return;
    localStorage.setItem('wmpc_access_token', tokens.accessToken);
    localStorage.setItem('wmpc_refresh_token', tokens.refreshToken);
    localStorage.setItem('wmpc_tenant_id', '1');
  }, session);
  const page = await context.newPage();
  page.on('pageerror', error => runtimeErrors.push({ route: activeRoute, message: error.message, stack: error.stack }));
  page.on('response', response => {
    if (response.status() >= 400 && response.url().includes('/api/')) {
      failedResponses.push({ route: activeRoute, status: response.status(), url: response.url() });
    }
  });
  try {
    await fn(page, session);
  } finally {
    await context.close();
  }
}

async function openWorkspace(page, route) {
  activeRoute = route;
  await page.goto(`${baseURL}${route}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const open = page.getByRole('button', { name: 'Open interactive console' });
  if (await open.count()) {
    await expect(open).toBeVisible({ timeout: 20000 });
    await open.click();
  }
  await page.waitForTimeout(900);
}

async function reloadWorkspace(page, route) {
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const open = page.getByRole('button', { name: 'Open interactive console' });
  if (await open.count()) {
    await expect(open).toBeVisible({ timeout: 20000 });
    await open.click();
  }
  await page.waitForTimeout(900);
}

async function step(name, fn) {
  const errorStart = runtimeErrors.length;
  const responseStart = failedResponses.length;
  const startedAt = new Date().toISOString();
  try {
    const details = await fn();
    results.push({ name, status: 'passed', startedAt, details, runtimeErrors: runtimeErrors.slice(errorStart), failedResponses: failedResponses.slice(responseStart) });
    console.log(`PASS ${name}`);
  } catch (error) {
    results.push({ name, status: 'failed', startedAt, error: error instanceof Error ? error.message : String(error), runtimeErrors: runtimeErrors.slice(errorStart), failedResponses: failedResponses.slice(responseStart) });
    console.error(`FAIL ${name}: ${error instanceof Error ? error.message : error}`);
  }
}

const admin = await login(account('ADMIN'));
const customer = await login(account('CUSTOMER'));

await step('feature flag create and reload persistence', async () => withPage(account('ADMIN'), async page => {
  const key = `audit_flag_${runId}`;
  await openWorkspace(page, '/feature-management');
  await page.getByLabel('Feature flag key').fill(key);
  await page.getByRole('button', { name: 'Add Flag' }).click();
  await expect(page.getByRole('status')).toContainText(key, { timeout: 15000 });
  await reloadWorkspace(page, '/feature-management');
  await expect(page.getByText(key, { exact: false }).first()).toBeVisible({ timeout: 15000 });
  return { key };
}));

await step('AI model create and reload persistence', async () => withPage(account('ADMIN'), async page => {
  const name = `audit-model-${runId}`;
  await openWorkspace(page, '/ai-models');
  await page.getByLabel('Model name').fill(name);
  await page.getByLabel('Model provider').selectOption('local');
  await page.getByRole('button', { name: 'Register Model' }).click();
  await expect(page.getByRole('status')).toContainText(name, { timeout: 15000 });
  await reloadWorkspace(page, '/ai-models');
  await expect(page.getByText(name, { exact: false }).first()).toBeVisible({ timeout: 15000 });
  return { name };
}));

await step('managed document create and reload persistence', async () => withPage(account('ADMIN'), async page => {
  const name = `Audit agreement ${runId}`;
  const fileUrl = 'https://www.windelslife.com/brand/windels-social-card.png';
  await openWorkspace(page, '/documents');
  await page.getByLabel('Document name').fill(name);
  await page.getByLabel('Document type').selectOption('report');
  await page.getByLabel('Document file URL').fill(fileUrl);
  await page.getByLabel('Document MIME type').fill('image/png');
  await page.getByRole('button', { name: 'Add Document' }).click();
  await expect(page.getByRole('status')).toContainText(name, { timeout: 15000 });
  await reloadWorkspace(page, '/documents');
  await expect(page.getByRole('link', { name })).toHaveAttribute('href', fileUrl, { timeout: 15000 });
  return { name, fileUrl };
}));

await step('B2B account/team create, persistence, and non-owner denial', async () => withPage(account('ADMIN'), async page => {
  const company = `Audit Buying ${runId}`;
  const team = `Procurement ${runId}`;
  await openWorkspace(page, '/b2b');
  await page.getByLabel('Company name').fill(company);
  await page.getByLabel('B2B contact email').fill(`audit-b2b-${runId}@example.com`);
  await page.getByRole('button', { name: 'Create B2B Account' }).click();
  await expect(page.getByRole('status')).toContainText(company, { timeout: 15000 });
  await page.getByLabel('Team name').fill(team);
  await page.getByRole('button', { name: 'Create Team' }).click();
  await expect(page.getByRole('status')).toContainText(team, { timeout: 15000 });
  await reloadWorkspace(page, '/b2b');
  await expect(page.getByText(`${company} —`, { exact: false })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(`Team: ${team}`, { exact: false })).toBeVisible({ timeout: 15000 });

  const accounts = await api('/b2b/accounts', admin.accessToken);
  const account = accounts.body.data?.find(item => item.company_name === company);
  if (!account) throw new Error('Created B2B account was not returned by the API');
  const denied = await api('/b2b/teams', customer.accessToken, {
    method: 'POST', body: JSON.stringify({ accountId: account.id, name: `Denied ${runId}`, members: [] }),
  });
  if (denied.status !== 403) throw new Error(`Non-owner team create returned ${denied.status}, expected 403: ${JSON.stringify(denied.body)}`);
  const hidden = await api(`/b2b/teams?accountId=${account.id}`, customer.accessToken);
  if (hidden.status !== 200 || !Array.isArray(hidden.body.data) || hidden.body.data.length !== 0) throw new Error(`Non-owner team list was not empty: ${JSON.stringify(hidden)}`);
  return { company, team, accountId: account.id, nonOwnerCreateStatus: denied.status, nonOwnerListCount: hidden.body.data.length };
}));

await step('localization numeric conversion and refresh', async () => withPage(account('ADMIN'), async page => {
  await openWorkspace(page, '/localization');
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'NGN → USD' }) });
  await form.locator('input[type="number"]').fill('1250.5');
  await form.getByRole('button', { name: 'NGN → USD' }).click();
  await expect(page.getByText('1250.5 NGN', { exact: false })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('0.78 USD', { exact: false })).toBeVisible();
  await reloadWorkspace(page, '/localization');
  await expect(page.getByText('1000 NGN', { exact: false })).toBeVisible({ timeout: 15000 });
  return { amount: 1250.5, converted: 0.78, refreshedDefaultAmount: 1000 };
}));

await step('IAM elevation create and reload persistence', async () => withPage(account('ADMIN'), async page => {
  const reason = `Audit incident ${runId}`;
  await openWorkspace(page, '/iam');
  const submit = page.getByRole('button', { name: 'Request JIT Elevation' });
  await expect(submit).toBeEnabled({ timeout: 20000 });
  await page.getByLabel('Elevation justification').fill(reason);
  await submit.click();
  await expect(page.getByRole('status')).toContainText('submitted for approval', { timeout: 15000 });
  await reloadWorkspace(page, '/iam');
  await expect(page.getByText(reason, { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('JIT SUPER_ADMIN — PENDING', { exact: true }).first()).toBeVisible();
  return { reason, status: 'PENDING' };
}));

await step('governance technology radar renders without server errors', async () => withPage(account('ADMIN'), async page => {
  await openWorkspace(page, '/governance-repository');
  await expect(page.getByText(/Technology Radar/i).first()).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(500);
  return { runtimeErrorCount: runtimeErrors.filter(item => item.route === '/governance-repository').length };
}));

await step('newsletter preview remains isolated without storage runtime errors', async () => withPage(account('ADMIN'), async page => {
  await openWorkspace(page, '/dashboard/admin/newsletters');
  const preview = page.getByTitle('Newsletter preview');
  await expect(preview).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(1200);
  const frame = page.frames().find(item => item !== page.mainFrame());
  const frameDetails = frame ? { url: frame.url(), scripts: await frame.locator('script').count(), title: await frame.title() } : null;
  const errors = runtimeErrors.filter(item => item.route === '/dashboard/admin/newsletters');
  if (errors.length) throw new Error(`Newsletter runtime errors: ${JSON.stringify(errors)}`);
  return { frame: frameDetails };
}));

await step('vendor boost workspace uses numeric vendor ID', async () => withPage(account('VENDOR'), async page => {
  await openWorkspace(page, '/vendor/promotions');
  await expect(page.getByText('Boost a product (Featured placement)', { exact: true })).toBeVisible({ timeout: 15000 });
  const alerts = (await page.getByRole('alert').allTextContents()).filter(text => text.trim());
  if (alerts.length) throw new Error(`Vendor boost alerts: ${JSON.stringify(alerts)}`);
  const productResponse = failedResponses.find(item => item.route === '/vendor/promotions' && item.url.includes('/products'));
  if (productResponse) throw new Error(`Product list failed: ${JSON.stringify(productResponse)}`);
  return { boostPurchaseCertified: false, reason: 'No real vendor product was created in this focused workflow' };
}));

const summary = {
  generatedAt: new Date().toISOString(),
  baseURL,
  apiURL,
  passed: results.filter(item => item.status === 'passed').length,
  failed: results.filter(item => item.status === 'failed').length,
  results,
  runtimeErrors,
  failedResponses,
};
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(summary, null, 2));
await browser.close();
console.log(JSON.stringify({ passed: summary.passed, failed: summary.failed, runtimeErrors: runtimeErrors.length, failedResponses: failedResponses.length, output }, null, 2));
if (summary.failed || runtimeErrors.length || failedResponses.length) process.exitCode = 1;
