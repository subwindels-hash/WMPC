
import { Router, Request, Response, NextFunction } from 'express';
import * as c from '../controllers/observability.controller.js';
import { prometheusMetricsText } from '../services/observability.service.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
// Prometheus scrape endpoint (public) — feeds the hosted Grafana stack.
router.get('/metrics', (_req: Request, res: Response, next: NextFunction) => { try { res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8'); res.send(prometheusMetricsText()); } catch (error) { next(error); } });
router.use(authenticate);
router.post('/logs', c.createLog);
router.post('/metrics', c.createMetric);
router.post('/health', c.health);
router.get('/anomalies', c.anomalies);
export { router as observabilityRoutes };
