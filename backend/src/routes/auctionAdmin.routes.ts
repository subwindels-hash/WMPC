import { Router } from 'express';
import * as auctionController from '../controllers/auction.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

// ============================================================
// Admin / Super Admin auction controls (Session 37)
// Mounted at /api/v1/admin/auctions so the RBAC boundary is explicit
// and separate from the public catalogue router.
//
// Every route requires staff authentication plus one of the auction
// staff roles. Configuration additionally requires SUPER_ADMIN.
// There is deliberately NO route that accepts an auction status, a
// winner or a bid edit — only discrete, audited actions.
// ============================================================

const router = Router();

router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

// Configuration is SUPER_ADMIN-only (financial + platform-wide).
router.get('/config', requireRoles('SUPER_ADMIN'), auctionController.adminGetConfig);
router.patch('/config', requireRoles('SUPER_ADMIN'), auctionController.adminUpdateConfig);

router.get('/', auctionController.adminListAuctions);
router.post('/lifecycle/run', requireRoles('ADMIN', 'SUPER_ADMIN'), auctionController.adminRunLifecycle);
router.post('/:id/cancel', requireRoles('ADMIN', 'SUPER_ADMIN'), auctionController.adminCancelAuction);
router.post('/:id/dispute', requireRoles('ADMIN', 'SUPER_ADMIN'), auctionController.adminFlagDispute);
router.post('/:id/resolve', requireRoles('ADMIN', 'SUPER_ADMIN'), auctionController.adminResolveDispute);

export { router as auctionAdminRoutes };
