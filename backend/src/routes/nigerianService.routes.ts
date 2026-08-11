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
router.post('/services/vtpass/verify', ngController.verifyVtpassDestination);
router.get('/orders', ngController.listMyOrders);
router.post('/orders/:id/poll', ngController.pollStatus);
router.get('/orders/:id/logs', ngController.orderLogs);

// Super-admin
router.get('/admin/services', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminListCatalog);
router.put('/admin/services', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminUpsertCatalog);
router.get('/admin/usage', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminUsage);
router.get('/admin/providers/vtpass', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminGetVtpassConfig);
router.put('/admin/providers/vtpass', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminSaveVtpassConfig);
router.post('/admin/providers/vtpass/test', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminTestVtpass);
router.get('/admin/providers/vtpass/variations', requireRoles('ADMIN', 'SUPER_ADMIN'), ngController.adminVtpassVariations);

export { router as nigerianServiceRoutes };
