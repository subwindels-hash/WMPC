import { Router } from 'express';
import * as subscriptionController from '../controllers/subscription.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';

const router = Router();

// Public
router.get('/plans', subscriptionController.listPlans);

// Customer (self-service)
router.get('/me', authenticate, subscriptionController.getMySubscription);
router.post('/subscribe', authenticate, subscriptionController.subscribe);
router.post('/cancel', authenticate, subscriptionController.cancelSubscription);
router.post('/pause', authenticate, subscriptionController.pauseSubscription);
router.post('/resume', authenticate, subscriptionController.resumeSubscription);
router.post('/change-plan', authenticate, subscriptionController.upgradeDowngrade);
router.get('/me/invoices', authenticate, subscriptionController.myInvoices);

// Admin
router.post('/plans', authenticate, requirePermission('admin', 'manage'), subscriptionController.createPlan);
router.put('/plans/:id', authenticate, requirePermission('admin', 'manage'), subscriptionController.updatePlan);
router.get('/admin/plans', authenticate, requirePermission('admin', 'manage'), subscriptionController.adminListPlans);
router.get('/admin/stats', authenticate, requirePermission('admin', 'manage'), subscriptionController.adminSubscriptionStats);
router.get('/admin/all', authenticate, requirePermission('admin', 'manage'), subscriptionController.adminListSubscriptions);

export { router as subscriptionRoutes };
