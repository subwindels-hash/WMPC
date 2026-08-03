import { Router } from 'express';
import * as adminController from '../controllers/admin.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// All admin routes require authentication + role check
router.use(authenticate);

// Admin management (Super Admin only)
router.post(
  '/accounts',
  requireRoles('SUPER_ADMIN'),
  adminController.createAdmin
);
router.get(
  '/accounts',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  adminController.listAdmins
);

// Platform stats (Admin & Super Admin)
router.get(
  '/stats',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  adminController.getPlatformStats
);

// Financial overview (Session 4 — admin/super-admin dashboard widget)
router.get(
  '/financial-overview',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  adminController.getFinancialOverview
);

export { router as adminRoutes };
