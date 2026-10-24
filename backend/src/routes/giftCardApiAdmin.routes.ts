import { Router } from 'express';
import * as c from '../controllers/giftCardApiAdmin.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

// ============================================================
// Super Admin — Gift Card Public API management (approve/revoke apps,
// credential kill switches, quotas + rate limits, usage/health stats,
// audit review). Admins never see API secrets here.
// ============================================================
const router = Router();
//
// Read access (apps, usage, audit) and the protective "revoke compromised
// key" action are open to ADMIN + SUPER_ADMIN. Anything that GRANTS access or
// money-moving capability (production approval, account governance, scopes,
// limits, re-enabling keys) is SUPER_ADMIN only.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));
const superAdminOnly = requireRoles('SUPER_ADMIN');

router.get('/apps', c.listApps);
router.post('/apps/:userId/approval', superAdminOnly, c.approveApp);
router.patch('/apps/:userId', superAdminOnly, c.configureApp);
router.patch('/keys/:keyId', superAdminOnly, c.configureKey);
router.post('/keys/:keyId/revoke', c.revokeKey);
router.get('/usage', c.usageStats);
router.get('/audit', c.auditLog);

export { router as giftCardApiAdminRoutes };
