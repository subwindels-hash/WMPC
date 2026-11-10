import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as tracking from '../services/visitorTracking.service.js';
import * as analytics from '../services/visitorAnalytics.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// WMPC — Visitor Intelligence controllers.
//
// Two surfaces in one module:
//   • PUBLIC  — /track and /session/end. Anonymous, rate-limited
//     at the router, privacy-preserving (validated keys, no raw
//     IP in the response, tracking switches honoured);
//   • ADMIN   — Who's Online, live map, analytics, traffic
//     sources, reports, realtime stream (ADMIN + SUPER_ADMIN)
//     and configuration (SUPER_ADMIN only, route-enforced).
//
// Every admin handler re-derives the caller's role from the
// verified token (req.user.roleName) and passes it down — the
// service decides what an Admin may see, never the client.
// ============================================================

const keySchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/, 'Invalid visitor key');

const trackBodySchema = z.object({
  sessionKey: keySchema,
  visitorKey: keySchema,
  path: z.string().max(500).optional(),
  referrer: z.string().max(1000).optional(),
  pageUrl: z.string().max(1000).optional(),
  consent: z.enum(['granted', 'denied', 'not_required']).optional(),
  activity: z
    .enum(['pageview', 'heartbeat', 'product_view', 'store_view', 'category_view', 'service_view', 'add_to_cart', 'checkout', 'search'])
    .optional(),
  entityType: z.string().max(50).optional(),
  entityId: z.number().int().positive().optional(),
});

const rangeQuerySchema = z.object({
  range: z.enum(['today', 'yesterday', 'last_7', 'last_30', 'last_90', 'this_year', 'custom']).default('last_7'),
  from: z.string().max(40).optional(),
  to: z.string().max(40).optional(),
});

const configPatchSchema = z
  .object({
    tracking_enabled: z.boolean().optional(),
    live_map_enabled: z.boolean().optional(),
    online_monitoring_enabled: z.boolean().optional(),
    session_timeout_seconds: z.number().int().min(30).max(3600).optional(),
    heartbeat_interval_seconds: z.number().int().min(10).max(300).optional(),
    retention_days: z.number().int().min(7).max(730).optional(),
    excluded_ip_hashes: z.array(z.string().max(64)).max(500).optional(),
    exclude_admin_traffic: z.boolean().optional(),
    consent_required: z.boolean().optional(),
    privacy_notice: z.string().max(4000).nullable().optional(),
    export_role: z.enum(['ADMIN', 'SUPER_ADMIN']).optional(),
  })
  .strict();

/** CDN country header — trusted only when the platform runs behind that CDN. */
function countryHeaderFrom(req: Request): string | null {
  const raw = req.headers['cf-ipcountry'] ?? req.headers['x-vercel-ip-country'] ?? req.headers['x-ip-country'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && /^[A-Za-z]{2}$/.test(value) ? value.toUpperCase() : null;
}

// ------------------------------------------------------------------
// PUBLIC — tracking
// ------------------------------------------------------------------

/**
 * Register / heartbeat / page-view a visitor session.
 * Responds with the effective tracking configuration so the browser can
 * align its heartbeat cadence (and learn immediately when Super Admin
 * disables tracking).
 */
export async function track(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = trackBodySchema.parse(req.body ?? {});
    const result = await tracking.trackVisitor({
      sessionKey: body.sessionKey,
      visitorKey: body.visitorKey,
      path: body.path,
      referrer: body.referrer,
      pageUrl: body.pageUrl,
      countryHeader: countryHeaderFrom(req),
      userAgent: req.headers['user-agent'],
      consent: body.consent,
      activity: body.activity,
      entityType: body.entityType,
      entityId: body.entityId,
      ip: req.ip,
      userId: req.user?.userId ?? null,
      roleName: req.user?.roleName ?? null,
    });
    successResponse(res, result, result.stored ? 201 : 200);
  } catch (error) {
    next(error);
  }
}

/**
 * Close a session (browser unload). Accepts a JSON body, a form body or a
 * query parameter so `navigator.sendBeacon` works unchanged.
 */
export async function endSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const sessionKey =
      (typeof raw.sessionKey === 'string' && raw.sessionKey) ||
      (typeof req.query.sessionKey === 'string' && req.query.sessionKey) ||
      '';
    const result = await tracking.endVisitorSession(sessionKey);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ------------------------------------------------------------------
// ADMIN — Who's Online / live map
// ------------------------------------------------------------------

export async function online(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const snapshot = await analytics.getOnlineSnapshot(req.user?.roleName);
    successResponse(res, snapshot);
    // Audit admin ACCESS to the detailed session list (spec: audit logging of
    // admin access to detailed sessions). One entry per HTTP read — the SSE
    // stream audits its own connection open below, never per tick.
    const { recordAdminAudit } = await import('../services/adminAudit.service.js');
    await recordAdminAudit(
      req.user?.userId ?? null,
      'visitor_online.view',
      'visitor_session',
      null,
      { sessions: snapshot.sessions.length, enabled: snapshot.enabled },
    );
  } catch (error) {
    next(error);
  }
}

export async function liveMap(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    successResponse(res, await analytics.getLiveMapData(req.user?.roleName));
  } catch (error) {
    next(error);
  }
}

// ------------------------------------------------------------------
// ADMIN — analytics / sources / reports
// ------------------------------------------------------------------

export async function analyticsSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = rangeQuerySchema.parse(req.query);
    const range = analytics.resolveRange(query.range, query.from, query.to);
    successResponse(res, await analytics.getVisitorAnalytics(range));
  } catch (error) {
    next(error);
  }
}

export async function trafficSources(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = rangeQuerySchema.parse(req.query);
    const range = analytics.resolveRange(query.range, query.from, query.to);
    successResponse(res, await analytics.getTrafficSources(range));
  } catch (error) {
    next(error);
  }
}

/**
 * Visitor report rows. `?format=csv` exports, gated by the configurable
 * `export_role` (Super Admin by default) and audit-logged on the way out.
 */
export async function reports(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = rangeQuerySchema.parse(req.query);
    const format = typeof req.query.format === 'string' ? req.query.format : 'json';
    const range = analytics.resolveRange(query.range, query.from, query.to);
    const payload = await analytics.getVisitorReports(range);

    if (format === 'csv') {
      await analytics.assertExportAllowed(req.user?.roleName ?? '');
      const { recordAdminAudit } = await import('../services/adminAudit.service.js');
      await recordAdminAudit(
        req.user?.userId ?? null,
        'visitor_report.export',
        'visitor_analytics_daily',
        null,
        { range: range.label, rows: payload.rows.length },
      );
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="wmpc-visitor-report-${stamp}.csv"`);
      res.status(200).send(analytics.reportRowsToCsv(payload));
      return;
    }
    successResponse(res, payload);
  } catch (error) {
    next(error);
  }
}

// ------------------------------------------------------------------
// SUPER ADMIN — configuration
// ------------------------------------------------------------------

export async function getConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    successResponse(res, await analytics.getTrackingConfigForAdmin());
  } catch (error) {
    next(error);
  }
}

export async function updateConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const patch = configPatchSchema.parse(req.body ?? {});
    const result = await analytics.updateTrackingConfig(patch, req.user?.userId ?? null);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ------------------------------------------------------------------
// ADMIN — Server-Sent Events realtime stream
// ------------------------------------------------------------------

/**
 * One SSE connection per open dashboard. Emits `snapshot` events every
 * five seconds (plus `: ping` keep-alives), filtered to what this
 * caller's role may see, and tears the subscription down on disconnect.
 */
export async function realtimeStream(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const role = req.user.roleName ?? 'ADMIN';

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const send = (event: string, data: unknown): void => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      // When compression is active it exposes flush(); without it this is a
      // no-op and events still leave on the next socket write.
      (res as Response & { flush?: () => void }).flush?.();
    };

    const { unsubscribe, snapshot } = analytics.subscribeRealtime(role, (payload) => send('snapshot', payload));

    // Audit the connection open (not each 5 s tick): an administrator opened
    // the live detailed-session stream.
    const { recordAdminAudit } = await import('../services/adminAudit.service.js');
    await recordAdminAudit(
      req.user?.userId ?? null,
      'visitor_realtime.stream_open',
      'visitor_session',
      null,
      { role },
    );

    // Immediate snapshot so the dashboard paints without waiting a tick.
    void snapshot()
      .then((payload) => send('snapshot', payload))
      .catch((error) => send('error', { message: (error as Error).message }));

    const heartbeat = setInterval(() => {
      if (res.writableEnded) return;
      res.write(': ping\n\n');
      (res as Response & { flush?: () => void }).flush?.();
    }, 15_000);
    heartbeat.unref?.();

    const cleanup = (): void => {
      clearInterval(heartbeat);
      unsubscribe();
      if (!res.writableEnded) res.end();
    };
    req.on('close', cleanup);
    req.on('aborted', cleanup);
    res.on('close', cleanup);
  } catch (error) {
    next(error);
  }
}
