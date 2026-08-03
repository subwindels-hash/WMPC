import { Router } from 'express';
import * as commissionController from '../controllers/commission.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';

const router = Router();

// Checkout resolver (used by order flow)
router.post('/resolve', authenticate, commissionController.resolveRate);

// Vendor
router.get('/vendor/summary', authenticate, requirePermission('orders', 'read'), commissionController.vendorSummary);

// Admin
router.get('/admin/records', authenticate, requirePermission('admin', 'manage'), commissionController.adminList);
router.get('/rules', authenticate, requirePermission('admin', 'manage'), commissionController.listRules);
router.post('/rules', authenticate, requirePermission('admin', 'manage'), commissionController.createRule);
router.put('/rules/:id', authenticate, requirePermission('admin', 'manage'), commissionController.updateRule);

export { router as commissionRoutes };
