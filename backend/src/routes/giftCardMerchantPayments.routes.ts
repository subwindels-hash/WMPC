import { Router } from 'express';
import * as c from '../controllers/giftCardMerchantApi.controller.js';
import { giftCardMerchantAuthMiddleware } from '../middleware/giftCardMerchantAuth.middleware.js';

// ============================================================
// WMPC Gift Card Merchant Network — external payment API
//
// Mounted at /api/v1/gift-cards/payments. Authenticated by merchant
// client credentials (NOT WMPC user JWTs) — these are external
// merchants accepting WMPC Gift Cards on their own checkouts.
//
// The flow: create intent → authorize (balance hold) → capture
// (redemption + ledger + settlement). Void/expiry releases the hold.
// Refunds restore value per WMPC policy. Webhooks are signed and
// retried; every operation is idempotent via Idempotency-Key.
// ============================================================

const router = Router();
router.use(giftCardMerchantAuthMiddleware);

// Literal paths MUST precede the parametric /:intentId route.
router.post('/intents', c.createIntent);
router.post('/authorize', c.authorizePayment);
router.get('/payments', c.listMyPayments);
router.get('/intents', c.listMyIntents);
router.get('/webhook-events', c.listMyWebhookEvents);
router.post('/payments/:paymentId/refund', c.refundPayment);
router.post('/:intentId/capture', c.capturePayment);
router.post('/:intentId/void', c.voidAuthorization);
router.get('/:intentId', c.getPaymentStatus);

export { router as giftCardMerchantPaymentsRoutes };
