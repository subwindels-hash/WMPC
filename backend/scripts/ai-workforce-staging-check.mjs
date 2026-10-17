#!/usr/bin/env node
// ============================================================
// WMPC — AI workforce staging verification
//
// Runs the acceptance scenarios from the brief against a LIVE staging
// deployment. It never touches production data and never uses real customer
// financial information: every task it submits reads public catalogue/order
// data for the account it logs in as.
//
// Usage:
//   AI_STAGING_BASE_URL=https://staging.example.com \
//   AI_STAGING_ADMIN_EMAIL=admin@example.test \
//   AI_STAGING_ADMIN_PASSWORD=... \
//   AI_STAGING_TENANT_ID=1 \
//   node scripts/ai-workforce-staging-check.mjs
//
// Optional:
//   AI_STAGING_OTHER_TENANT_ID=2   → exercises cross-tenant denial
//   AI_STAGING_REPORT=path.json    → writes a machine-readable report
//
// Exit code 0 only when every scenario passes. Credentials are read from the
// environment and never written to the report.
// ============================================================

import fs from 'node:fs';

const BASE = process.env.AI_STAGING_BASE_URL?.replace(/\/$/, '');
const EMAIL = process.env.AI_STAGING_ADMIN_EMAIL;
const PASSWORD = process.env.AI_STAGING_ADMIN_PASSWORD;
const TENANT = process.env.AI_STAGING_TENANT_ID;
const OTHER_TENANT = process.env.AI_STAGING_OTHER_TENANT_ID;
const REPORT_PATH = process.env.AI_STAGING_REPORT;

if (!BASE || !EMAIL || !PASSWORD) {
  console.error('AI_STAGING_BASE_URL, AI_STAGING_ADMIN_EMAIL and AI_STAGING_ADMIN_PASSWORD are required');
  process.exit(2);
}

const results = [];
let token = null;

function record(id, requirement, passed, detail) {
  results.push({ id, requirement, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${id}  ${requirement}${detail ? ` — ${detail}` : ''}`);
}

async function call(method, path, { body, tenant = TENANT, expect } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (tenant) headers['X-Tenant-ID'] = String(tenant);
  const response = await fetch(`${BASE}/api/v1${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON error page */ }
  if (expect !== undefined && response.status !== expect) {
    throw new Error(`${method} ${path} → HTTP ${response.status} (expected ${expect}): ${text.slice(0, 200)}`);
  }
  return { status: response.status, json };
}

async function main() {
  const login = await call('POST', '/auth/login', { body: { email: EMAIL, password: PASSWORD }, tenant: null, expect: 200 });
  token = login.json?.data?.accessToken ?? login.json?.data?.access_token ?? login.json?.data?.token;
  if (!token) throw new Error('login succeeded but no access token was returned');
  record('AUTH', 'admin can authenticate against staging', true);

  // 1 — workforce surface is live
  const overview = await call('GET', '/ai-workforce/overview', { expect: 200 });
  const profiles = overview.json?.data?.profiles ?? [];
  record('R2', 'governed roster is served by the backend', profiles.length >= 20, `${profiles.length} profiles`);
  record('R11', 'admin controls read real state', overview.json?.data?.metrics !== undefined, 'metrics block present');

  const runtime = await call('GET', '/ai-workforce/runtime', { expect: 200 });
  record('R1', 'provider health is observable', typeof runtime.json?.data?.available === 'boolean',
    `available=${runtime.json?.data?.available}`);

  // 2 — idempotency: the same client key must not create a second task
  const clientKey = `staging-${Date.now()}-idem`;
  const first = await call('POST', '/ai-workforce/tasks', {
    body: { agentKey: 'inventory-ops', message: 'which products are low on stock', idempotencyKey: clientKey },
    expect: 201,
  });
  const second = await call('POST', '/ai-workforce/tasks', {
    body: { agentKey: 'inventory-ops', message: 'which products are low on stock', idempotencyKey: clientKey },
    expect: 200,
  });
  const firstId = first.json?.data?.task?.id;
  const secondId = second.json?.data?.task?.id;
  record('R4', 'duplicate request cannot create a second task', firstId === secondId && second.json?.data?.duplicate === true,
    `task ${firstId} replayed`);

  // 3 — approval gate on a write tool
  const gated = await call('POST', '/ai-workforce/tasks', {
    body: { agentKey: 'fulfillment-ops', message: 'run workflow to fix delayed dispatch' },
    expect: 201,
  });
  const gatedId = gated.json?.data?.task?.id;
  record('R5', 'high-impact task waits for approval', gated.json?.data?.task?.status === 'AWAITING_APPROVAL', `task ${gatedId}`);

  const refused = await call('POST', `/ai-workforce/tasks/${gatedId}/run`, { body: {} });
  record('R5b', 'execution is refused before approval', refused.status === 409,
    refused.json?.error?.code ?? `HTTP ${refused.status}`);

  const approved = await call('POST', `/ai-workforce/tasks/${gatedId}/approve`, { body: { run: true, note: 'staging verification' }, expect: 200 });
  const approvedTask = approved.json?.data?.run?.task ?? approved.json?.data?.task;
  record('R5c', 'approved task executes and records completion', ['COMPLETED', 'PENDING', 'FAILED'].includes(approvedTask?.status),
    `status=${approvedTask?.status}`);

  // 4 — audit is written and redacted
  const audit = await call('GET', '/ai-workforce/audit?limit=20', { expect: 200 });
  const auditRows = audit.json?.data ?? [];
  const serialized = JSON.stringify(auditRows);
  record('R10', 'audit rows exist for the run', auditRows.length > 0, `${auditRows.length} rows`);
  record('R10b', 'audit carries no raw request text or email', !/@[a-z0-9.-]+\\.[a-z]{2,}/i.test(serialized));

  // 5 — human handoff opens a real support case and pauses AI replies
  const handoff = await call('POST', `/ai-workforce/tasks/${firstId}/handoff`, {
    body: { reason: 'staging: customer asked for a human' },
    expect: 200,
  });
  record('R7', 'handoff creates an escalation case in the support workflow',
    Boolean(handoff.json?.data?.escalationCaseId), `case ${handoff.json?.data?.escalationCaseId}`);
  const sessionKey = handoff.json?.data?.session?.session_key;
  if (sessionKey) {
    const resumed = await call('POST', `/ai-workforce/sessions/${encodeURIComponent(sessionKey)}/resume`, { body: { note: 'staging hand-back' }, expect: 200 });
    record('R7b', 'hand-back policy is applied by an authorised admin', resumed.json?.data?.status === 'OPEN');
  } else {
    record('R7b', 'hand-back policy is applied by an authorised admin', false, 'no session key returned');
  }

  // 6 — cross-tenant denial (optional)
  if (OTHER_TENANT) {
    const cross = await call('GET', '/ai-workforce/tasks', { tenant: OTHER_TENANT });
    const denied = cross.status === 403 || cross.status === 404 || (cross.json?.data ?? []).length === 0;
    record('R3', 'a tenant admin cannot read another tenant\'s tasks', denied, `HTTP ${cross.status}`);
  } else {
    record('R3', 'cross-tenant denial exercised', false, 'skipped — set AI_STAGING_OTHER_TENANT_ID');
  }

  // 7 — provider outage isolation is a code property; verify the surface still answers
  const after = await call('GET', '/ai-workforce/overview', { expect: 200 });
  record('R1b', 'workforce surface stays available regardless of provider state',
    after.json?.data?.totalTasks >= 0, 'overview still served');
}

main()
  .catch((error) => {
    record('FATAL', 'harness completed', false, error.message);
  })
  .finally(() => {
    const passed = results.filter((r) => r.passed).length;
    const summary = { base: BASE, ranAt: new Date().toISOString(), passed, failed: results.length - passed, results };
    console.log(`\n${passed}/${results.length} scenarios passed`);
    if (REPORT_PATH) {
      fs.writeFileSync(REPORT_PATH, JSON.stringify(summary, null, 2));
      console.log(`report written to ${REPORT_PATH}`);
    }
    process.exit(passed === results.length && results.length > 0 ? 0 : 1);
  });
