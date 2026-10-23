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
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));

router.get('/apps', c.listApps);
router.post('/apps/:userId/approval', c.approveApp);
router.patch('/keys/:keyId', c.configureKey);
router.post('/keys/:keyId/revoke', c.revokeKey);
router.get('/usage', c.usageStats);
router.get('/audit', c.auditLog);

export { router as giftCardApiAdminRoutes };
