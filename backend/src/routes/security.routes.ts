import { Router } from 'express';
import * as securityController from '../controllers/security.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate);

// Two-factor authentication
router.get('/2fa/status', securityController.getTwoFactorStatus);
router.post('/2fa/setup', securityController.startTwoFactorSetup);
router.post('/2fa/confirm', securityController.confirmTwoFactorSetup);
router.post('/2fa/disable', securityController.disableTwoFactor);

// Login activity & devices
router.get('/login-activity', securityController.getLoginActivity);
router.get('/devices', securityController.getDevices);
router.delete('/devices/:id', securityController.revokeDevice);

// Admin IP risk overview
router.get('/admin/ip-overview', requireRoles('ADMIN', 'SUPER_ADMIN'), securityController.adminIpOverview);

export { router as securityRoutes };
