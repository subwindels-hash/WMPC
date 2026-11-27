import express, { Router } from 'express';
import * as c from '../controllers/paymentExecution.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { captureRawBody } from '../middleware/rawBody.middleware.js';

const router = Router();

// Public engine webhook gateway (Session 30 contract) — exact raw bytes for
// signature verification inside the service; mounted BEFORE authenticate.
router.post(
  '/webhooks/:provider',
  express.raw({ type: '*/*', limit: '2mb' }),
  captureRawBody,
  c.engineWebhook
);
// Blockonomics callbacks use GET query parameters (the provider does not POST JSON).
router.get('/webhooks/:provider', c.engineWebhook);

router.use(authenticate);
router.post('/intents/:id/execute', c.executeIntent);
router.post('/intents/:id/confirm', c.confirmIntent);
router.post('/providers/sync', requireRoles('ADMIN', 'SUPER_ADMIN'), c.syncProviders);
router.get('/providers/execution', c.executionModes);

export { router as paymentExecutionRoutes };
