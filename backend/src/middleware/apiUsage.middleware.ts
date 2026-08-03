import { Request, Response, NextFunction } from 'express';
import { recordApiUsage } from '../utils/apiUsage.js';

// ============================================================
// Session 7 follow-up — API usage monitoring middleware (Step 78)
// Records method/route/status/latency into the in-memory rolling window.
// Mounted early; near-zero overhead (map increment).
// ============================================================

export function apiUsageMonitor(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  res.on('finish', () => {
    // Normalise dynamic params out of the path so buckets stay grouped.
    const route = (req.route?.path || req.path || '/').replace(/\d+/g, ':id');
    recordApiUsage(req.method, route, res.statusCode, Date.now() - start);
  });
  next();
}
