import './loadEnv.js';

import { env, validateEnv } from './config/env.js';

// Validate environment on startup
validateEnv();

import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { router } from './routes/index.js';
// Session 32 — register default financial event consumers (Revenue Guardian ↔
// Payment Intent Engine ↔ Vendor Settlement). Side-effect import: registers
// handlers on the bus registry; no export surface.
import './services/financialEventConsumers.js';
import { initPlatformFeatureControl, materializeScheduledFeatures } from './services/platformFeatureControl.service.js';
import { initAiInference } from './services/aiInference.service.js';
import { healthPayload } from './utils/health.js';
import { globalErrorHandler } from './middleware/errorHandler.js';
import { rateLimiter, publicCatalogLimiter } from './middleware/rateLimit.middleware.js';
import { apiUsageMonitor } from './middleware/apiUsage.middleware.js';
import { smmResellerRoutes } from './routes/smmReseller.routes.js';
import { noStoreApiResponses } from './middleware/noStore.middleware.js';
import { tenantMiddleware } from './middleware/tenant.middleware.js';
import { databaseContextMiddleware } from './middleware/databaseContext.middleware.js';
import { requestMetrics } from './middleware/requestMetrics.middleware.js';
import { registerPoolQueryHook, closeSharedPgPools } from './config/prismaAdapter.js';
import { recordDbQuery } from './utils/perfMetrics.js';
import { getStorageDir, serveUpload } from './middleware/upload.middleware.js';
import { initSocketServer } from './socket/index.js';
import { startWorkers } from './queue/queue.js';

const app = express();

// ---- Security & Parsing ----
// Express must know how many proxies sit in front of it BEFORE anything reads
// req.ip. In production the ALB terminates the connection, so without this
// every request looks like it came from the load balancer: one shared bucket
// for the whole platform, meaning a single client can exhaust the global
// limit and lock everyone out, while genuine per-IP throttling never happens.
// A hop count is used rather than `true` so a forged X-Forwarded-For cannot
// let a caller invent a new identity per request.
app.set('trust proxy', env.TRUST_PROXY_HOPS);
// ── Performance: disable Express' default query parser overhead on static
// paths and enable strong ETags for JSON (hashed by httpCache middleware
// for public routes; private routes use the built-in weak etag fallback).
app.set('etag', 'strong');
app.use(helmet({
  // Helmet's default CSP reportOnly is fine; we keep headers but disable
  // cross-origin isolation (CORP/COEP) that blocks pop-out payment flows
  // and Shopify-style embedded checkouts — those are business-critical.
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
// ── Performance: gzip compression (threshold 256B, level 6).
// Skips already-compressed image/video/zip and tiny bodies where the
// gzip header would bloat the payload. Threshold lowered from 1024→256
// because typical product list payloads are 400-800B after Prisma select
// pruning and benefit from compression on 3G. Level 6 is the sweet
// spot: 95% of level-9 size at ~40% less CPU.
app.use(compression({
  threshold: 256,
  level: 6,
  filter: (req, res) => {
    if (req.headers['x-no-compression']) return false;
    const type = res.getHeader('Content-Type');
    if (typeof type === 'string' && /^(image|video|audio|font)\//.test(type)) return false;
    // Use the default filter for everything else (checks Accept-Encoding)
    return compression.filter(req, res);
  },
}));
app.use(cors({
  // Development only: also accept sandbox preview hosts (e.g. the Expo web
  // client served from https://<port>-<sandbox>.e2b.app) so browser clients
  // can call this API cross-origin. Production stays locked to FRONTEND_URL.
  origin: env.NODE_ENV === 'development'
    ? [env.FRONTEND_URL, /^https:\/\/\d+-[a-z0-9]+\.e2b\.app$/]
    : env.FRONTEND_URL,
  credentials: true,
}));
// Session 32 fix: stash exact raw bytes during global JSON parsing so webhook
// HMAC/signature checks (Step 17 + engine gateway) verify against the original
// payload. Previously express.json consumed the stream first, so route-level
// express.raw never saw the bytes (signature verification could never pass
// for JSON webhooks). captureRawBody remains as a non-JSON fallback.
app.use(express.json({
  limit: '10mb',
  verify: (req, _res, buf) => {
    (req as typeof req & { rawBody?: string }).rawBody = buf.toString('utf8');
  },
}));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ---- Logging ----
if (env.NODE_ENV !== 'test') {
  app.use(morgan(env.NODE_ENV === 'development' ? 'dev' : 'combined'));
}

// ---- Rate Limiting ----
// Public, cache-backed catalog reads are budgeted separately from page traffic
// (they are the storefront's furniture — see rateLimit.middleware.ts), so an
// exhausted page-traffic bucket can no longer blank the category tree.
app.use(publicCatalogLimiter);
app.use(rateLimiter);
app.use(apiUsageMonitor); // Session 7 — API usage monitoring (in-memory window)
app.use(requestMetrics); // p50/p95/p99 per route + X-Response-Time (no PII)

// Register the driver-level DB timing hook once. Every statement issued
// through the shared pg pool is now counted in the performance metrics.
registerPoolQueryHook((durationMs, sql, success) => {
  recordDbQuery(durationMs, sql, success);
});

// ---- Tenant Context (WMPC Isolation Foundation) ----
// Resolves tenant from X-Tenant-ID / subdomain before auth, then
// wraps the request in AsyncLocalStorage for RLS GUC propagation.
// Order: tenant resolution → optional/mandatory auth → database context → routes
app.use(tenantMiddleware);
app.use(databaseContextMiddleware);

// ---- Health Check ----
app.get('/health', (_req, res) => {
  res.json({
    success: true,
    data: healthPayload(),
  });
});

// ---- API Routes ----
// ---- API cache policy ----
// Set before the routes so no API response is served stale from a browser
// cache; a handler may still override it deliberately.
app.use('/api', noStoreApiResponses);

app.use('/api/v1', router);

// ---- SMM reseller API (v2) ----
// Deliberately mounted OUTSIDE /api/v1: it speaks the standard SMM panel
// contract (flat JSON, api-key auth, form or JSON body) rather than the WMPC
// envelope, so an existing reseller integration works unchanged.
app.use('/api/v2/smm', express.urlencoded({ extended: false }), smmResellerRoutes);

// ---- Uploaded files (chat attachments, delivery proofs) ----
// S3 remains private and is streamed by serveUpload; local disk is a
// development fallback only.
app.get('/uploads/:filename', serveUpload);
if (env.STORAGE_PROVIDER === 'local') {
  app.use('/uploads', express.static(getStorageDir(), { maxAge: '7d' }));
}

// ---- 404 Handler ----
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'The requested resource was not found',
    },
  });
});

// ---- Global Error Handler ----
app.use(globalErrorHandler);

// ---- Start Server ----
const PORT = env.APP_PORT;

const server = http.createServer(app);

// ---- Step 19 — Real-time Socket.io layer ----
initSocketServer(server);

// Local development keeps the historical all-in-one process. Hosted
// environments set PROCESS_ROLE=api and run dist/worker.js independently.
if (env.NODE_ENV !== 'test' && env.PROCESS_ROLE === 'all') {
  void startWorkers().catch((error) => {
    console.error('[queue] worker startup failed:', (error as Error).message);
  });
}

// ---- Real-time platform sync dispatcher (outbox → sockets) ----
// The dispatcher is started by initSocketServer() above (see
// src/socket/realtimeOutbox.ts). It used to also be invoked here through a
// `./realtime/index.js` module that does not exist in this repository, which
// made `node src/index.ts` fail at import time before the API ever listened.
// Push is an optimisation: clients also converge through GET /realtime/events.

// ---- Platform Feature Control System — sync registry, run schedule materializer ----
if (env.NODE_ENV !== 'test') {
  void initPlatformFeatureControl();
  // Configure the WMPC-private local Ollama inference adapter.
  // Startup does not require the model to be online; /ai-agent/runtime/health reports availability.
  initAiInference();
  setInterval(() => {
    materializeScheduledFeatures().catch((err) =>
      console.error('[feature-control] scheduler tick failed:', (err as Error).message)
    );
  }, 60_000).unref();
}

// ---- Google Ads verified conversion reconciliation and API retry delivery ----
if (env.NODE_ENV !== 'test') {
  void import('./services/googleAds/googleAds.worker.js')
    .then((m) => m.startGoogleAdsWorker())
    .catch((error) => console.error('[google-ads] worker startup failed:', (error as Error).message));
}

// ---- Scheduled product publication (Product Management Engine) ----
if (env.NODE_ENV !== 'test') {
  const productScheduleSweep = () =>
    import('./jobs/productSchedule.job.js')
      .then((m) => m.runProductScheduleSweep())
      .catch((err) => console.error('[product-schedule] sweep failed:', (err as Error).message));
  setTimeout(() => { void productScheduleSweep(); }, 20_000).unref();
  setInterval(() => { void productScheduleSweep(); }, 60_000).unref();
}

// ---- Vehicle reservation expiry (refunds lapsed deposits) ----
if (env.NODE_ENV !== 'test') {
  const automotiveSweep = () =>
    import('./jobs/automotive.job.js')
      .then((m) => m.runAutomotiveExpirySweep())
      .catch((err) => console.error('[automotive] expiry sweep failed:', (err as Error).message));
  setTimeout(() => { void automotiveSweep(); }, 30_000).unref();
  setInterval(() => { void automotiveSweep(); }, 60_000).unref();
}

// ---- Scheduled exchange-rate refresh (automatic country/currency) ----
// Populates fx_rates from a real provider so visitor-currency display
// conversion never has to fall back to the bundled estimate table. Only the
// API/worker roles own the schedule; `startFxSyncScheduler` also guards
// against overlapping cycles.
if (env.NODE_ENV !== 'test') {
  void import('./jobs/fxSync.job.js')
    .then((m) => m.startFxSyncScheduler())
    .catch((err) => console.error('[fx-sync] scheduler failed to start:', (err as Error).message));
}

// ---- Security PIN automatic rotation sweep (24h) ----
// Also rotates on-demand via rotatePinIfDue() at every verification surface,
// but this background job ensures expired PINs are invalidated even for
// dormant accounts and that the previous PIN is immediately unusable.
if (env.NODE_ENV !== 'test') {
  const pinSweep = () =>
    import('./services/identitySecurity/securityPin.service.js')
      .then((m) => m.sweepPinRotations())
      .catch((err) => console.error('[security-pin] sweep failed:', (err as Error).message));
  void pinSweep();
  setInterval(() => { void pinSweep(); }, 60 * 60 * 1000).unref();
}

// ---- Website content sync fallback for API-only deployments ----
// When PROCESS_ROLE=worker or all, sweeps.job.ts runs the 2-minute sweep.
// When PROCESS_ROLE=api runs without a separate worker container, this
// PostgreSQL-lease-coordinated fallback ensures scheduled posts/builder pages
// and retries still converge without duplicate runs when workers ARE online.
if (env.NODE_ENV !== 'test' && env.PROCESS_ROLE === 'api') {
  const cleanupUnverifiedAccounts = () => import('./services/auth.service.js')
    .then(({ cleanupExpiredUnverifiedAccounts }) => cleanupExpiredUnverifiedAccounts())
    .catch((err: Error) => console.error('[auth] unverified-account cleanup failed:', err.message));
  void cleanupUnverifiedAccounts();
  setInterval(() => { void cleanupUnverifiedAccounts(); }, 24 * 60 * 60 * 1000).unref();

  const apiContentSweep = () =>
    import('./services/websiteContentIndex.service.js')
      .then(({ runWebsiteContentSyncSweep }) =>
        runWebsiteContentSyncSweep({ minSweepIntervalMs: 90_000 })
      )
      .catch((err: Error) => console.error('[website-index] api fallback sweep failed:', err.message));
  setTimeout(() => { void apiContentSweep(); }, 15_000).unref();
  setInterval(() => { void apiContentSweep(); }, 2 * 60 * 1000).unref();
}

// Scheduled homepage publications. Due work is claimed under a database lock,
// so running this in more than one process publishes once.
if (env.NODE_ENV !== 'test') {
  setInterval(() => {
    void import('./services/homepageBuilder.service.js')
      .then(({ runHomepageSchedule }) => runHomepageSchedule())
      .catch((err: Error) => console.error('[homepage-builder] schedule failed:', err.message));
  }, 30_000).unref();
}

const BIND_HOST = process.env.APP_BIND_HOST || '0.0.0.0';
// ── Performance: keep-alive tuning for HTTP/1.1 persistent connections.
// Default Node timeouts (5s) close idle keep-alive sockets before ALB's
// 60s idle timeout, causing unnecessary TLS/TCP handshakes. Setting both
// slightly above the ALB keeps connections reused across requests.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.listen(PORT, BIND_HOST, () => {
  console.log(`🚀 WMPC API running on ${BIND_HOST}:${PORT} [${env.NODE_ENV}]`);
});

// ---- Graceful shutdown ----
// Stop accepting new connections, then release the shared pg pool so the
// container exits cleanly instead of leaking sockets (or being SIGKILLed
// mid-query). In-flight requests get a bounded drain window.
let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[shutdown] ${signal} received — draining`);
  server.close(() => {
    void closeSharedPgPools().finally(() => process.exit(0));
  });
  // Hard stop if graceful drain stalls.
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

export { app, server };
