
import { timingSafeEqual } from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import * as c from '../controllers/observability.controller.js';
import { prometheusMetricsText } from '../services/observability.service.js';
import { businessMetricsText } from '../services/businessMetrics.service.js';
import { prometheusRouteMetrics } from '../middleware/perf.middleware.js';
import { prometheusCacheMetrics, prometheusDatabasePoolMetrics } from '../services/cacheMetrics.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { env } from '../config/env.js';
const router = Router();

export function metricsTokenValid(authorization: string | undefined, configuredToken = env.OBSERVABILITY_METRICS_TOKEN): boolean {
  if (!configuredToken) return true; // local/development scrape
  if (!authorization?.startsWith('Bearer ')) return false;
  const supplied = Buffer.from(authorization.slice(7));
  const expected = Buffer.from(configuredToken);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

// Prometheus scrape endpoint. Production can require a dedicated bearer token.
router.get('/metrics', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!metricsTokenValid(req.headers.authorization)) return res.status(401).json({ success: false, error: { code: 'METRICS_UNAUTHORIZED', message: 'Valid metrics scrape token required' } });
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    // Technical metrics are in-memory and cannot fail. Business metrics read
    // financial tables, so they are cached, timeout-bounded and degrade to
    // explicit staleness gauges — a scrape never fails because of them.
    const business = await businessMetricsText();
    // Request latency + cache effectiveness are process-local counters and
    // cannot fail; a scrape never depends on the database.
    return res.send(`${prometheusMetricsText()}${business}${prometheusRouteMetrics()}${prometheusCacheMetrics()}${prometheusDatabasePoolMetrics()}`);
  } catch (error) { return next(error); }
});
router.use(authenticate);
router.get('/summary', c.summary);
router.post('/logs', c.createLog);
router.post('/metrics', c.createMetric);
router.post('/health', c.health);
router.get('/anomalies', c.anomalies);
export { router as observabilityRoutes };
