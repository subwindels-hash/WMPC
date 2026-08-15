import { Router } from 'express';
import * as c from '../controllers/giftCardPlatform.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

// ============================================================
// WMPC — Gift Card Super Admin Console (STEP 8 / Part XXII)
//
// Role-gated management surface for gift card generation, bulk
// creation and redemption monitoring. Per the v3.0 spec, gift card
// issuance is Super Admin controlled; ADMIN is included for the
// platform-admin workflows.
//
// Mounted at /api/v1/gift-cards/admin (see routes/index.ts) so the
// existing public/purchase surface under /api/v1/gift-cards is
// untouched.
// ============================================================

const router = Router();
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));

// Dashboard summary (counts, outstanding balance, redemption rate)
router.get('/summary', c.adminSummary);

// Redemption monitoring
router.get('/redemptions', c.listRedemptions);

// Delivery monitoring + queue drain
router.get('/distributions', c.listDistributions);
router.post('/distributions/process', c.processQueuedDistributions);

// Fraud monitoring
router.get('/security-checks', c.listSecurityChecks);

// Generation & bulk creation (reuse the existing handlers)
router.get('/templates', c.listTemplates);
router.post('/templates', c.createTemplate);
router.get('/batches', c.listBatches);
router.post('/batches', c.createBatch);
router.get('/cards', c.listCards);

// First-party controls: lock / unlock / cancel (with refund), ownership
// transfer console and redemption-attempt monitoring. Every mutation is
// audit-logged by the service.
router.post('/cards/:id/lock', c.lockCard);
router.post('/cards/:id/unlock', c.unlockCard);
router.post('/cards/:id/cancel', c.cancelCard);
// PIN administration + corporate issuance + breakage (session 35 continuation)
router.post('/cards/:id/pin/reset', c.resetCardPinAdmin);
router.post('/cards/:id/pin/unlock', c.unlockCardPinAdmin);
router.post('/corporate-issuances', c.requestCorporateIssuance);
router.post('/corporate-issuances/:id/approve', c.approveCorporateIssuance);
router.post('/corporate-issuances/:id/reject', c.rejectCorporateIssuance);
router.get('/corporate-issuances', c.listCorporateIssuances);
router.post('/corporate-programs/:id/kyc', c.setProgramKyc);
router.post('/breakage/forecast', c.forecastBreakage);
router.get('/breakage/forecasts', c.listBreakageForecasts);
router.get('/transfers', c.listTransfersAdmin);
router.get('/attempts', c.listAttemptsAdmin);

// Expiration & terms policy (admin-configurable; audited)
router.get('/policy', c.getGiftCardPolicy);
router.post('/policy', c.updateGiftCardPolicy);
// Gift Card → WMPC Wallet settlement console: settlements, reconciliation
// and admin-only compensating reversals.
router.get('/wallet-redemptions', c.listWalletRedemptionsAdmin);
router.get('/wallet-redemptions/reconcile', c.reconcileWalletRedemptionsAdmin);
router.post('/wallet-redemptions/:id/reverse', c.reverseWalletRedemptionAdmin);

export { router as giftCardAdminRoutes };
