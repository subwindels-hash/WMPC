import { Router } from 'express';
import * as c from '../controllers/externalGiftCardPayment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();
router.use(authenticate);
// Merchant-facing payment API
router.post('/payments', c.createPayment);
router.get('/payments', c.listPayments);
router.get('/payments/:id', c.getPayment);
router.post('/payments/:id/verify', c.verifyCard);
router.post('/payments/:id/authorize', c.authorizePayment);
router.post('/payments/:id/capture', c.capturePayment);
router.post('/payments/:id/cancel', c.cancelPayment);
router.post('/payments/:id/refunds', c.refundPayment);
// Settlements
router.post('/settlements', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createSettlement);
router.get('/settlements', c.listSettlements);
router.post('/settlements/:id/hold', requireRoles('ADMIN', 'SUPER_ADMIN'), c.holdSettlement);
router.post('/settlements/:id/release', requireRoles('ADMIN', 'SUPER_ADMIN'), c.releaseSettlement);
router.post('/settlements/:id/settle', requireRoles('ADMIN', 'SUPER_ADMIN'), c.settleSettlement);
// Settlement schedules
router.post('/settlement-schedules', requireRoles('ADMIN', 'SUPER_ADMIN'), c.upsertSchedule);
router.get('/settlement-schedules', c.listSchedules);
// Chargebacks
router.post('/chargebacks', c.openChargeback);
router.post('/chargebacks/:id/resolve', requireRoles('ADMIN', 'SUPER_ADMIN'), c.resolveChargeback);
router.get('/chargebacks', c.listChargebacks);
// Audit trail + onboarding config
router.get('/attempts', c.listAttempts);
router.patch('/onboarding', requireRoles('ADMIN', 'SUPER_ADMIN'), c.updateOnboarding);
export { router as externalGiftCardPaymentRoutes };
