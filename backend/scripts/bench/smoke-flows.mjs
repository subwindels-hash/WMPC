// ============================================================
// Critical-flow smoke test against a running local API.
//
// Verifies the performance work did not break functionality or
// authorization: public catalog (cache hot paths), full auth cycle,
// authenticated private endpoints, payment config reads, realtime event
// access and the admin authorization boundary. Never executes a real
// charge/withdrawal — payment/wallet mutating endpoints are not called.
//
// Usage: node scripts/bench/smoke-flows.mjs
// ============================================================

const BASE = process.env.BENCH_BASE_URL ?? 'http://127.0.0.1:5000';
const API = `${BASE}/api/v1`;
const TENANT = '1';
const stamp = Date.now();
const email = `perf-smoke-${stamp}@example.test`;
const password = 'SmokeTest!2026';

let failures = 0;
const log = (ok, name, detail = '') => {
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
};

async function call(method, path, { token, body, tenant = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (tenant) headers['X-Tenant-ID'] = TENANT;
  if (token) headers.Authorization = `Bearer ${token}`;
  const started = performance.now();
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const latencyMs = Math.round(performance.now() - started);
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON */ }
  return { status: res.status, json, text, latencyMs, headers: res.headers };
}

// ---- 1. Public catalog (the cached read models) -------------------------
{
  const r1 = await call('GET', '/products/categories');
  log(r1.status === 200, 'public categories', `${r1.latencyMs}ms`);

  const r2a = await call('GET', '/search?q=wireless&limit=20');
  const r2b = await call('GET', '/search?q=wireless&limit=20');
  // Functional check: both succeed and the cache serves identical result
  // rows. The per-request measurement token in `meta` is deliberately fresh
  // on every call and must NOT be part of the comparison. Warm latency is
  // validated by the benchmark harness, not by jittery single-sample order.
  const samePayload = JSON.stringify(r2a.json?.data) === JSON.stringify(r2b.json?.data);
  log(
    r2a.status === 200 && r2b.status === 200 && samePayload,
    'search twice returns identical cached payload',
    `${r2a.latencyMs}ms / ${r2b.latencyMs}ms`,
  );

  const r3 = await call('GET', '/storefront/feed?limit=24');
  log(r3.status === 200, 'storefront feed', `${r3.latencyMs}ms`);

  const r4 = await call('GET', '/products?limit=20');
  log(r4.status === 200, 'product list (keyset pagination params accepted)', `${r4.latencyMs}ms`);

  const listed = r4.json?.data;
  const sampleId = (Array.isArray(listed) ? listed[0]?.id : listed?.items?.[0]?.id) ?? 1;
  const r5 = await call('GET', `/products/${sampleId}`);
  const detail = r5.json?.data ?? r5.json;
  log(r5.status === 200 && detail?.id === sampleId, `product detail ${sampleId}`, `${r5.latencyMs}ms`);
}

// ---- 2. Auth: register + login ------------------------------------------
let accessToken = null;
{
  const reg = await call('POST', '/auth/register', {
    tenant: false,
    body: { email, password, firstName: 'Perf', lastName: 'Smoke', roleName: 'CUSTOMER' },
  });
  // Tenant header may be required; retry with tenant if first rejected.
  const reg2 = reg.status === 201 || reg.status === 200
    ? reg
    : await call('POST', '/auth/register', {
        body: { email, password, firstName: 'Perf', lastName: 'Smoke', roleName: 'CUSTOMER' },
      });
  log(
    reg2.status === 201 || reg2.status === 200,
    'customer registration',
    `HTTP ${reg2.status} ${reg2.status >= 400 ? reg2.text.slice(0, 120) : ''}`,
  );

  const login = await call('POST', '/auth/login', { body: { email, password } });
  const loginData = login.json?.data ?? login.json;
  accessToken = loginData?.accessToken ?? loginData?.access_token ?? loginData?.tokens?.accessToken;
  log(Boolean(accessToken), 'customer login issues access token', `HTTP ${login.status}`);
}

// ---- 3. Authenticated private endpoints ---------------------------------
if (accessToken) {
  const wallet = await call('GET', '/wallet', { token: accessToken });
  log(wallet.status === 200, 'wallet read (private, never cached)', `HTTP ${wallet.status} ${wallet.latencyMs}ms`);

  const orders = await call('GET', '/orders', { token: accessToken });
  log(orders.status === 200, 'orders list (private, never cached)', `HTTP ${orders.status}`);

  const gateways = await call('GET', '/payments/gateways', { token: accessToken });
  log([200, 201].includes(gateways.status), 'payment gateway config read', `HTTP ${gateways.status}`);

  const events = await call('GET', '/realtime/events', { token: accessToken });
  log(events.status === 200, 'realtime event stream access', `HTTP ${events.status}`);

  // ---- 4. Authorization boundary: customer must NOT reach admin --------
  const admin = await call('GET', '/admin/settings', { token: accessToken });
  log([401, 403].includes(admin.status), 'admin route denies customer', `HTTP ${admin.status}`);

  // ---- 5. Auth boundary on a private route without a token -------------
  const anon = await call('GET', '/wallet');
  log([401, 403].includes(anon.status), 'wallet rejects anonymous access', `HTTP ${anon.status}`);
}

// ---- 6. Tenant boundary: unknown tenant is rejected ---------------------
{
  const bad = await fetch(`${API}/products/categories`, { headers: { 'X-Tenant-ID': '99999999' } });
  log([403, 404].includes(bad.status), 'unknown tenant header rejected', `HTTP ${bad.status}`);
}

console.log(`\n${failures === 0 ? '🎉 All critical-flow smoke checks passed' : `💥 ${failures} check(s) failed`}`);
process.exit(failures === 0 ? 0 : 1);
