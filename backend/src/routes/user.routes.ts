import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// ---- Self-service routes (authenticated user) ----
router.get('/profile', authenticate, userController.getProfile);
router.put('/profile', authenticate, userController.updateProfile);
router.put('/change-password', authenticate, userController.changePassword);

// ---- Admin routes ----
// The user LIST is also visible to CONTROL_ADMIN (read-only operational
// oversight of vendors/customers). Status and role mutations below stay
// ADMIN/SUPER_ADMIN-only.
router.get(
  '/',
  authenticate,
  requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'),
  userController.listUsers
);
router.get(
  '/:id',
  authenticate,
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  userController.getUserById
);
router.put(
  '/:id/status',
  authenticate,
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  userController.updateUserStatus
);
router.put(
  '/:id/role',
  authenticate,
  requireRoles('SUPER_ADMIN'), // Only Super Admin can change roles
  userController.updateUserRole
);

export { router as userRoutes };
