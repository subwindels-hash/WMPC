import { Router } from 'express';
import * as ngController from '../controllers/nigerianService.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public catalog + authoritative quote (no customer data or payment mutation)
router.get('/services', ngController.listCatalog);
router.post('/services/quote', ngController.quote);

// Authenticated customer
router.use(authenticate);
router.post('/services/purchase', ngController.purchase);
router.get('/orders', ngController.listMyOrders);
router.post('/orders/:id/poll', ngController.pollStatus);
router.get('/orders/:id/logs', ngController.orderLogs);

// Super-admin
router.get('/admin/services', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminListCatalog);
router.put('/admin/services', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminUpsertCatalog);
router.get('/admin/usage', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminUsage);

export { router as nigerianServiceRoutes };
