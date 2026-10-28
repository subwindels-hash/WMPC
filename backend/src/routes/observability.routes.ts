
import { createHash, timingSafeEqual } from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import * as c from '../controllers/observability.controller.js';
import { prometheusMetricsText } from '../services/observability.service.js';
import { businessMetricsText } from '../services/businessMetrics.service.js';
import { prometheusPerfText } from '../utils/perfMetrics.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { env } from '../config/env.js';
const router = Router();

/**
 * Scrape-token check for `/metrics`.
 *
 * - `configuredToken` defaults to OBSERVABILITY_METRICS_TOKEN. Passing `''` or
 *   `undefined` explicitly is NOT a request for "no check": the default only
 *   applies to `undefined`, and an empty string is rejected at startup by env
 *   validation (min 24 chars), so there is no silent fallback to another secret.
 * - No token configured: open in development and test only. In production the
 *   endpoint FAILS CLOSED, so an unset token can never expose metrics publicly.
 * - Token configured: the bearer value must match. Both sides are hashed to a
 *   fixed 32-byte digest before `timingSafeEqual`, so neither the comparison time
 *   nor the failure path reveals the configured token's length.
 * - The secret itself is never logged or returned.
 */
export function evaluateMetricsToken(
  authorization: string | undefined,
  configuredToken: string | undefined,
  nodeEnv: string,
): boolean {
  if (!configuredToken) return nodeEnv !== 'production';
  if (!authorization?.startsWith('Bearer ')) return false;
  const supplied = createHash('sha256').update(authorization.slice(7)).digest();
  const expected = createHash('sha256').update(configuredToken).digest();
  return timingSafeEqual(supplied, expected);
}

export function metricsTokenValid(authorization: string | undefined, configuredToken = env.OBSERVABILITY_METRICS_TOKEN): boolean {
  return evaluateMetricsToken(authorization, configuredToken, env.NODE_ENV);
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
    return res.send(`${prometheusMetricsText()}${prometheusPerfText()}${business}`);
  } catch (error) { return next(error); }
});
router.use(authenticate);
router.get('/summary', c.summary);
router.post('/logs', c.createLog);
router.post('/metrics', c.createMetric);
router.post('/health', c.health);
router.get('/anomalies', c.anomalies);
export { router as observabilityRoutes };
