import { Router } from 'express';
import * as analyticsController from '../controllers/analytics.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';

const router = Router();

// Public tracking endpoint (anonymous sessions allowed)
router.post('/track', optionalAuthenticate, analyticsController.trackEvent);

// Vendor analytics
router.get('/vendor/dashboard', authenticate, requirePermission('products', 'read'), analyticsController.vendorDashboard);
router.get('/vendor/products/:productId', authenticate, requirePermission('products', 'read'), analyticsController.productPerformance);

// Admin platform stats
router.get('/admin/stats', authenticate, requirePermission('admin', 'manage'), analyticsController.adminPlatformStats);
router.get('/admin/events', authenticate, requirePermission('admin', 'manage'), analyticsController.listEvents);

export { router as analyticsRoutes };
