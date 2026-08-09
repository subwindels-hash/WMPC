import { Router } from 'express';
import * as c from '../controllers/paymentIntentEngine.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();
router.use(authenticate);
router.post('/intents', c.createIntent);
router.get('/intents', c.listIntents);
// Session 30 DB2 — admin control center: status flips schedule real settlements
// (payment_intent.succeeded → vendor settlement) and gate money landing, so the
// manual-override and audit-trail mutations are ADMIN/SUPER_ADMIN only.
router.patch('/intents/:id/status', requireRoles('ADMIN', 'SUPER_ADMIN'), c.updateStatus);
router.post('/intents/:id/provider', requireRoles('ADMIN', 'SUPER_ADMIN'), c.selectProvider);
router.post('/attempts', requireRoles('ADMIN', 'SUPER_ADMIN'), c.recordAttempt);
router.get('/attempts', c.listAttempts);
router.post('/providers', requireRoles('ADMIN', 'SUPER_ADMIN'), c.upsertProvider);
router.get('/providers', c.listProviders);
router.post('/health', requireRoles('ADMIN', 'SUPER_ADMIN'), c.recordHealth);
router.get('/health', c.listHealth);
router.post('/geo-rules', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createGeoRule);
router.get('/geo-rules', c.listGeoRules);
router.post('/reconciliation', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createReconciliation);
router.get('/reconciliation', c.listReconciliations);
router.post('/reconciliation-cases', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createReconCase);
router.get('/reconciliation-cases', c.listReconCases);
router.post('/reconciliation-cases/:id/resolve', requireRoles('ADMIN', 'SUPER_ADMIN'), c.resolveReconCase);
router.post('/disputes', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createDispute);
router.get('/disputes', c.listDisputes);
router.post('/disputes/:id/resolve', requireRoles('ADMIN', 'SUPER_ADMIN'), c.resolveDispute);
// Manual webhook ingest writes VERIFIED audit rows — admin-only (Session 30 DB2)
router.post('/webhooks', requireRoles('ADMIN', 'SUPER_ADMIN'), c.ingestWebhook);
router.get('/webhooks', c.listWebhooks);
router.post('/webhooks/:id/processed', requireRoles('ADMIN', 'SUPER_ADMIN'), c.markWebhookProcessed);
router.post('/currencies', requireRoles('ADMIN', 'SUPER_ADMIN'), c.upsertCurrency);
router.get('/currencies', c.listCurrencies);
export { router as paymentIntentEngineRoutes };
