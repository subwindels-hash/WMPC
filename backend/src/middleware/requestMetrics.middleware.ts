// ============================================================
// WMPC — Request performance metrics middleware
//
// Adds an X-Response-Time header (cheap, immediately useful to API clients
// and the web/mobile data layers) and records per-route latency histograms
// in the in-process metrics registry (see utils/perfMetrics.ts).
//
// Mounted before the router so total middleware + handler time is captured.
// Only timing/status/route labels are recorded — never bodies, query values,
// headers, tokens or personal data.
// ============================================================

import type { Request, Response, NextFunction } from 'express';
import { recordRequest } from '../utils/perfMetrics.js';

export function requestMetrics(req: Request, res: Response, next: NextFunction): void {
  const start = performance.now();
  // The header must be written BEFORE the first response byte, so wrap
  // res.end rather than listening for 'finish' (where headers are already
  // sent and setHeader throws ERR_HTTP_HEADERS_SENT).
  const originalEnd = res.end;
  res.end = function patchedEnd(this: Response, ...args: unknown[]): Response {
    const durationMs = performance.now() - start;
    if (!res.headersSent) {
      res.setHeader('X-Response-Time', `${Math.round(durationMs)}ms`);
    }
    // Prefer the matched Express route (with mount prefix); fall back to the
    // path with numeric ids stripped so label cardinality stays bounded.
    const routePath = req.route
      ? `${req.baseUrl}${req.route.path}`
      : (req.originalUrl.split('?')[0] ?? req.path);
    try {
      recordRequest(req.method, routePath, res.statusCode, durationMs);
    } catch {
      /* metrics must never break a response */
    }
    return originalEnd.apply(this, args as never) as Response;
  } as Response['end'];
  next();
}

export default requestMetrics;
