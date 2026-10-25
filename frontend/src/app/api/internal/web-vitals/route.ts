import { NextResponse } from 'next/server';

/**
 * Privacy-safe Core Web Vitals collector.
 *
 * Accepts the small, fixed-shape batches posted by `WebVitalsReporter`.
 * It deliberately never reads cookies, authorization headers, user ids,
 * query strings or hashes — only the metric name/value/rating and a bare
 * pathname (numeric ids are collapsed to :id to bound label cardinality).
 * Each accepted metric is emitted as one structured JSON log line so the
 * existing log aggregator can derive p75 LCP/INP/CLS without a new service.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ALLOWED_METRICS = new Set([
  'CLS',
  'LCP',
  'INP',
  'FCP',
  'TTFB',
  'Next.js-hydration',
  'Next.js-render',
  'Next.js-route-change-to-render',
  'app-bundle-cache-ratio',
]);
const ALLOWED_RATINGS = new Set(['good', 'needs-improvement', 'poor']);
const ALLOWED_NAV_TYPES = new Set(['navigate', 'reload', 'back-forward', 'prerender']);
const MAX_BATCH = 25;
const MAX_PATH_LENGTH = 120;

type IncomingMetric = {
  name?: unknown;
  id?: unknown;
  rating?: unknown;
  value?: unknown;
  delta?: unknown;
  navigationType?: unknown;
  path?: unknown;
};

/** /product/115 -> /product/:id ; keeps cardinality bounded. */
function redactPath(raw: string): string {
  const pathOnly = raw.split('?')[0].split('#')[0] ?? '/';
  const collapsed = pathOnly
    .split('/')
    .map((segment) => (/^\d+$/.test(segment) ? ':id' : segment))
    .join('/');
  const safe = collapsed || '/';
  return safe.length > MAX_PATH_LENGTH ? safe.slice(0, MAX_PATH_LENGTH) : safe;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ accepted: 0, reason: 'invalid-json' }, { status: 400 });
  }

  if (!Array.isArray(body)) {
    return NextResponse.json({ accepted: 0, reason: 'expected-array' }, { status: 400 });
  }

  const accepted: Array<Record<string, string | number>> = [];

  for (const entry of body.slice(0, MAX_BATCH) as IncomingMetric[]) {
    if (!entry || typeof entry !== 'object') continue;
    const name = typeof entry.name === 'string' ? entry.name : '';
    if (!ALLOWED_METRICS.has(name)) continue;

    const value = typeof entry.value === 'number' && Number.isFinite(entry.value)
      ? Math.round(entry.value * 100) / 100
      : null;
    const delta = typeof entry.delta === 'number' && Number.isFinite(entry.delta)
      ? Math.round(entry.delta * 100) / 100
      : null;
    if (value === null || delta === null) continue;

    const rating = ALLOWED_RATINGS.has(entry.rating as string)
      ? (entry.rating as string)
      : 'unrated';
    const navigationType = ALLOWED_NAV_TYPES.has(entry.navigationType as string)
      ? (entry.navigationType as string)
      : 'unknown';
    const path = typeof entry.path === 'string' ? redactPath(entry.path) : '/';
    // The metric id is Next.js's random per-load identifier — useful to
    // correlate metrics from one page load, and contains no user identity.
    const loadId = typeof entry.id === 'string' ? entry.id.slice(0, 32) : 'unknown';

    const clean = {
      type: 'web-vital',
      name,
      rating,
      value,
      delta,
      navigationType,
      path,
      loadId,
      emittedAt: new Date().toISOString(),
    };
    accepted.push(clean);
    // Structured single line for log/Prometheus-pipeline ingestion.
    console.log(JSON.stringify(clean));
  }

  return NextResponse.json({ accepted: accepted.length }, { status: 202 });
}

// Collector must never be cached or prefetched into edge caches.
export const fetchCache = 'force-no-store';
