import { Router } from 'express';
import * as c from '../controllers/adminRetail.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Super Admin / Admin — WMPC POS & Omnichannel Retail Management console.
router.use(authenticate, requireRoles('SUPER_ADMIN', 'ADMIN', 'CONTROL_ADMIN'));

router.get('/overview', c.platformOverview);
router.get('/terminals', c.platformTerminals);
router.post('/terminals/:id/status', c.suspendTerminal);
router.get('/transactions', c.platformTransactions);
router.get('/refunds', c.platformRefunds);
router.get('/audit-movements', c.platformAuditMovements);
router.post('/reconcile', c.runReconciliation);
router.get('/demo-batches', c.listDemos);
router.post('/demo/purge', requireRoles('SUPER_ADMIN'), c.purgeDemo);

export { router as adminRetailRoutes };
