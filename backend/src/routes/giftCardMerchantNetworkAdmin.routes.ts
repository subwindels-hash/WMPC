import { Router } from 'express';
import * as c from '../controllers/giftCardMerchantApi.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

// ============================================================
// WMPC Gift Card Merchant Network — admin console (JWT + roles)
// Mounted at /api/v1/gift-cards/admin/merchant-network.
// ============================================================

const router = Router();
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));

router.post('/credentials/:onboardingId', c.issueCredentials);
router.get('/intents', c.adminListIntents);
router.get('/payments', c.adminListPayments);
router.get('/refunds', c.adminListRefunds);
router.get('/settlements', c.adminListSettlements);
router.get('/ledger', c.adminListLedger);
router.get('/webhook-events', c.adminListWebhookEvents);
router.get('/reconcile', c.reconcile);
router.post('/webhooks/process', c.processWebhookQueue);
router.post('/settlements/:settlementId/settle', c.settleMerchantSettlement);

export { router as giftCardMerchantNetworkAdminRoutes };
