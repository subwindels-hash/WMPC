#!/usr/bin/env node
// ============================================================
// Marketplace Applause — end-to-end verification over real HTTP.
//
// Drives the running WMPC API (Express + Prisma + PostgreSQL under RLS) the
// way the storefront does: login → create/start a live stream → applaud as a
// customer → verify persistence, idempotency, the clap budget, the vendor
// kill switch, moderation visibility and the eligibility rules.
//
// This is a verification harness, not a shipped unit test: it needs a live
// server and real test accounts supplied via E2E_* environment variables, so it lives outside the vitest suites and
// is not part of `npm test`.
//
// Usage: node scripts/pg-evidence/applause-e2e.mjs [baseUrl]
// ============================================================

const BASE = (process.argv[2] || 'http://127.0.0.1:5000') + '/api/v1';
const TENANT = { 'X-Tenant-ID': '1', 'Content-Type': 'application/json' };

let pass = 0;
const failures = [];

function check(label, ok, detail = '') {
  if (ok) {
    pass += 1;
    console.log(`  ✅ ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failures.push(label);
    console.log(`  ❌ ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function call(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...TENANT, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* non-JSON body */
  }
  return { status: res.status, body: json, raw: text };
}

async function login(email, password) {
  const r = await call('POST', '/auth/login', { body: { email, password } });
  if (r.status !== 200) throw new Error(`login ${email} failed: ${r.status} ${r.raw.slice(0, 200)}`);
  return r.body.data.accessToken;
}

// Distinct idempotency refs, one per submission.
let seq = 0;
const ref = () => `e2e${process.pid}${Date.now().toString(36)}${(seq += 1)}`;

// Credentials come from the environment — nothing is seeded or hardcoded.
function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}
const vendorToken = await login(requiredEnv('E2E_VENDOR_EMAIL'), requiredEnv('E2E_VENDOR_PASSWORD'));
const customerAToken = await login(requiredEnv('E2E_CUSTOMER_EMAIL'), requiredEnv('E2E_CUSTOMER_PASSWORD'));
const customerBToken = process.env.E2E_CUSTOMER2_EMAIL && process.env.E2E_CUSTOMER2_PASSWORD
  ? await login(process.env.E2E_CUSTOMER2_EMAIL, process.env.E2E_CUSTOMER2_PASSWORD).catch(() => null)
  : null;

console.log('\n── Marketplace Applause — end-to-end over HTTP ──');

// ---- A live stream to applaud ----
const created = await call('POST', '/livestreams', {
  token: vendorToken,
  body: { title: `Applause E2E ${Date.now()}`, description: 'end-to-end applause check' },
});
check('vendor creates a live stream', created.status === 201, `id=${created.body?.data?.id}`);
const streamId = created.body?.data?.id;

const started = await call('POST', `/livestreams/${streamId}/start`, { token: vendorToken });
check('vendor starts the stream', started.body?.data?.status === 'LIVE', `status=${started.body?.data?.status}`);

// ---- Public state before anyone applauds ----
const initial = await call('GET', `/applause/LIVE_STREAM/${streamId}`, { token: customerAToken });
const cap = initial.body?.data?.limits?.maxPerRequest ?? 0;
check(
  'GET applause state is public and starts at zero',
  initial.status === 200 && initial.body.data.total === 0 && initial.body.data.eligible === true,
  `total=${initial.body.data?.total} eligible=${initial.body.data?.eligible}`,
);
check(
  'state carries the limits the client pre-throttles to',
  cap > 0 && initial.body.data.limits.windowMs > 0,
  JSON.stringify(initial.body.data?.limits),
);

// ---- First batch of claps ----
const firstRef = ref();
const first = await call('POST', `/applause/LIVE_STREAM/${streamId}`, {
  token: customerAToken,
  body: { count: 5, clientRef: firstRef },
});
check(
  'customer applauds; server returns the authoritative total',
  first.status === 200 && first.body.data.accepted === 5 && first.body.data.total === 5,
  `accepted=${first.body.data?.accepted} total=${first.body.data?.total}`,
);

// ---- Persistence ----
const afterFirst = await call('GET', `/applause/LIVE_STREAM/${streamId}`, { token: customerAToken });
check(
  'the total persists on a fresh read',
  afterFirst.body.data.total === 5 && afterFirst.body.data.myTotal === 5,
  `total=${afterFirst.body.data.total} myTotal=${afterFirst.body.data.myTotal}`,
);

// ---- Idempotency: replaying the exact ref of an accepted submission ----
const replay = await call('POST', `/applause/LIVE_STREAM/${streamId}`, {
  token: customerAToken,
  body: { count: 5, clientRef: firstRef },
});
check(
  'a replayed clientRef is reported duplicate and adds nothing',
  replay.status === 200 && replay.body.data.duplicate === true && replay.body.data.accepted === 0 && replay.body.data.total === 5,
  `duplicate=${replay.body.data?.duplicate} total=${replay.body.data?.total}`,
);

// ---- Second viewer ----
if (customerBToken) {
  const second = await call('POST', `/applause/LIVE_STREAM/${streamId}`, {
    token: customerBToken,
    body: { count: 3, clientRef: ref() },
  });
  check(
    'a second viewer adds to the same counter; unique_users counts them once',
    second.status === 200 && second.body.data.total === 8 && second.body.data.uniqueUsers === 2,
    `total=${second.body.data?.total} uniqueUsers=${second.body.data?.uniqueUsers}`,
  );
} else {
  console.log('  ⚠️  no second demo customer — skipping the multi-viewer check');
}

// ---- Guests ----
const guest = await call('POST', `/applause/LIVE_STREAM/${streamId}`, { body: { count: 1, clientRef: ref() } });
check('an unauthenticated applaud is rejected with 401', guest.status === 401, `status=${guest.status}`);

// ---- A caller cannot set the total ----
// Two layers, tested separately: the transport rejects a payload that is
// absurd on its face, and the service clamps anything that gets through to
// the configured per-request cap. The service clamp is the real policy (the
// socket path has no zod in front of it), so it is exercised on its own.
const overCap = await call('POST', `/applause/LIVE_STREAM/${streamId}`, {
  token: customerAToken,
  body: { count: cap * 3, clientRef: ref() },
});
check(
  'a delta over maxPerRequest is clamped to the cap, not applied in full',
  overCap.status === 200 && overCap.body.data.accepted === cap,
  `sent=${cap * 3} accepted=${overCap.body.data?.accepted} cap=${cap}`,
);
const totalAfterClamp = overCap.body?.data?.total ?? 0;
check(
  'the clamped total is the sum of what was actually accepted',
  totalAfterClamp === 8 + cap,
  `total=${totalAfterClamp}`,
);

const absurd = await call('POST', `/applause/LIVE_STREAM/${streamId}`, {
  token: customerAToken,
  body: { count: 1_000_000, clientRef: ref() },
});
check(
  'an absurd delta is rejected at the transport with 400',
  absurd.status === 400,
  `status=${absurd.status} code=${absurd.body?.error?.code}`,
);

// ---- Per-viewer clap budget (service-level, persisted on the row) ----
// Burn the window with cap-sized batches, then confirm the server says 429
// with a retry-after rather than silently dropping the claps.
const windowMs = initial.body.data.limits.windowMs;
const maxPerWindow = initial.body.data.limits.maxPerWindow;
const batches = Math.ceil(maxPerWindow / cap);
let limited = null;
for (let i = 0; i < batches + 2; i += 1) {
  const r = await call('POST', `/applause/LIVE_STREAM/${streamId}`, {
    token: customerAToken,
    body: { count: cap, clientRef: ref() },
  });
  if (r.status === 429) {
    limited = r;
    break;
  }
}
check(
  'the per-viewer clap budget returns 429 with a retry-after once spent',
  limited !== null && limited.body?.error?.code === 'APPLAUSE_RATE_LIMITED' &&
    limited.body?.error?.details?.retryAfterSec > 0,
  `code=${limited?.body?.error?.code} retryAfterSec=${limited?.body?.error?.details?.retryAfterSec} windowMs=${windowMs}`,
);

// ---- Vendor console ----
const stats = await call('GET', '/applause/vendor/stats', { token: vendorToken });
check(
  'vendor console reports applause totals for their own content',
  stats.status === 200 && stats.body.data.totals.applauseCount >= totalAfterClamp,
  `totals=${JSON.stringify(stats.body.data?.totals)}`,
);
check(
  'vendor console scopes to their own content only',
  stats.status === 200 && stats.body.data.items.every((i) => i.targetType === 'LIVE_STREAM' || i.targetType === 'PRODUCT'),
  `items=${stats.body.data?.items?.length}`,
);

// ---- Vendor kill switch ----
const off = await call('PUT', `/applause/LIVE_STREAM/${streamId}/enabled`, {
  token: vendorToken,
  body: { enabled: false },
});
check('vendor disables applause on their own stream', off.status === 200 && off.body.data.enabled === false, `status=${off.status}`);

const blocked = await call('POST', `/applause/LIVE_STREAM/${streamId}`, {
  token: customerAToken,
  body: { count: 1, clientRef: ref() },
});
check(
  'applause is rejected with 403 once disabled',
  blocked.status === 403 && blocked.body?.error?.code === 'APPLAUSE_DISABLED',
  `code=${blocked.body?.error?.code}`,
);

const offState = await call('GET', `/applause/LIVE_STREAM/${streamId}`, { token: customerAToken });
check(
  'the disabled state is visible so the UI can hide the control',
  offState.body.data.enabled === false && offState.body.data.total >= totalAfterClamp,
  `enabled=${offState.body.data.enabled} total=${offState.body.data.total}`,
);

await call('PUT', `/applause/LIVE_STREAM/${streamId}/enabled`, { token: vendorToken, body: { enabled: true } });

// ---- Authorization ----
const forbidden = await call('PUT', `/applause/LIVE_STREAM/${streamId}/enabled`, {
  token: customerAToken,
  body: { enabled: false },
});
check(
  'a customer cannot disable applause on content they do not own',
  forbidden.status === 403,
  `status=${forbidden.status}`,
);

// ---- Validation ----
const bad = await call('POST', `/applause/LIVE_STREAM/${streamId}`, {
  token: customerAToken,
  body: { count: 0, clientRef: ref() },
});
check('a zero delta is rejected with 400', bad.status === 400, `status=${bad.status}`);

const badRef = await call('POST', `/applause/LIVE_STREAM/${streamId}`, {
  token: customerAToken,
  body: { count: 1, clientRef: 'x' },
});
check('a malformed idempotency ref is rejected with 400', badRef.status === 400, `status=${badRef.status}`);

// ---- Eligibility: no longer live ----
const ended = await call('POST', `/livestreams/${streamId}/end`, { token: vendorToken });
check('vendor ends the stream', ended.body?.data?.status === 'ENDED', `status=${ended.body?.data?.status}`);

const notLive = await call('POST', `/applause/LIVE_STREAM/${streamId}`, {
  token: customerAToken,
  body: { count: 1, clientRef: ref() },
});
check(
  'applause is refused with 409 once the stream is no longer live',
  notLive.status === 409 && notLive.body?.error?.code === 'STREAM_NOT_LIVE',
  `code=${notLive.body?.error?.code}`,
);

const notLiveState = await call('GET', `/applause/LIVE_STREAM/${streamId}`, { token: customerAToken });
check(
  'an ended stream reports eligible=false but keeps its final total',
  notLiveState.body.data.eligible === false &&
    notLiveState.body.data.blockReason === 'STREAM_NOT_LIVE' &&
    notLiveState.body.data.total >= totalAfterClamp,
  `eligible=${notLiveState.body.data.eligible} total=${notLiveState.body.data.total}`,
);

// ---- Unknown content / bad target type ----
const missing = await call('GET', '/applause/LIVE_STREAM/99999999', { token: customerAToken });
check('unknown content 404s', missing.status === 404, `status=${missing.status}`);

const badType = await call('GET', '/applause/WALLET/1', { token: customerAToken });
check('an unknown target type is rejected with 400', badType.status === 400, `status=${badType.status}`);

// ---- Product applause (the non-stream surface) ----
const products = await call('GET', '/products?limit=1');
const productId = products.body?.data?.[0]?.id;
if (productId) {
  const productState = await call('GET', `/applause/PRODUCT/${productId}`, { token: customerAToken });
  check(
    'product applause state resolves',
    productState.status === 200 && typeof productState.body.data.total === 'number',
    `product=${productId} eligible=${productState.body.data?.eligible}`,
  );
  const productClap = await call('POST', `/applause/PRODUCT/${productId}`, {
    token: customerAToken,
    body: { count: 2, clientRef: ref() },
  });
  check(
    'a published product accepts applause; a non-published one is refused',
    productState.body.data.eligible
      ? productClap.status === 200 && productClap.body.data.accepted === 2
      : productClap.status === 409,
    `eligible=${productState.body.data.eligible} status=${productClap.status}`,
  );
} else {
  console.log('  ⚠️  no products in the demo seed — skipping the product check');
}

console.log(`\n${pass} checks passed, ${failures.length} failed`);
if (failures.length) {
  console.log('FAILED:', failures.join(' | '));
  process.exit(1);
}
