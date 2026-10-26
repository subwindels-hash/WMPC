import { Router } from 'express';
import * as c from '../controllers/giftCardStore.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { giftCardRedemptionLimiter } from '../middleware/rateLimit.middleware.js';

// ============================================================
// WMPC Gift Card store routes — mounted at /api/v1/gift-cards/store
// (before the legacy platform router, whose `:id`-style paths never collide
// with this prefix).
//
// Ordering matters: literal public paths are registered first, the
// authenticated buyer surface second, and the admin surface last under
// `/admin` with `authenticate + requireRoles('ADMIN','SUPER_ADMIN')`.
// ============================================================

const router = Router();

// ---- public ----
router.get('/catalogue', optionalAuthenticate, c.getCatalogue);
router.get('/themes', c.getThemeLibrary);
router.get('/designs/:id/front.png', c.getDesignPreviewFront);
router.get('/designs/:id/back.png', c.getDesignPreviewBack);
router.get('/verify/:reference', c.verifyCard);
router.post('/verify', giftCardRedemptionLimiter, c.verifyCardByReferencePost);

// ---- signed payment / refund webhook (no session; HMAC verified) ----
router.post('/webhooks/payment', c.webhook);

// ---- admin (mounted before buyer /:id routes so literals win) ----
router.use('/admin', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));
router.get('/admin/catalogue', c.adminCatalogue);
router.post('/admin/catalogue/seed', c.adminSeedCatalogue);
router.post('/admin/denominations', c.adminCreateDenomination);
// Re-derive the per-currency ladders from the current audited exchange rates.
// Registered before `/admin/denominations/:id` so the literal path always wins.
router.post('/admin/denominations/refresh', authenticate, requireRoles('SUPER_ADMIN'), c.adminRefreshDenominationLadders);
router.patch('/admin/denominations/:id', c.adminUpdateDenomination);
router.post('/admin/regions', c.adminUpsertRegion);
router.post('/admin/fx-policies', c.adminUpsertFxPolicy);
// ---- gift-card FX console (rates, provenance, ladder comparison) ----
router.get('/admin/fx', c.adminFxStatus);
router.put('/admin/fx', authenticate, requireRoles('SUPER_ADMIN'), c.adminUpdateFxConfig);
router.post('/admin/fx/refresh', authenticate, requireRoles('SUPER_ADMIN'), c.adminRefreshFxRates);
// Premium finishes: which finishes are on offer and whether customers may choose
// an administrator-approved alternative. The read mirrors the public catalogue
// (no new information); changing it is super-admin only.
router.get('/admin/design', c.adminGetDesign);
router.put('/admin/design', authenticate, requireRoles('SUPER_ADMIN'), c.adminUpdateDesign);
router.get('/admin/orders', c.adminOrders);
router.get('/admin/cards', c.adminCards);
router.get('/admin/cards/:id', c.adminCardDetail);
router.post('/admin/cards/:id/suspend', c.adminSuspend);
router.post('/admin/cards/:id/unsuspend', c.adminUnsuspend);
router.post('/admin/cards/:id/cancel', c.adminCancel);
router.post('/admin/cards/:id/reveal', giftCardRedemptionLimiter, c.adminReveal);

// ---- authenticated buyer ----
router.use(authenticate);
router.post('/quote', c.quote);
router.post('/purchase', c.purchase);
router.get('/mine', c.myCards);
router.get('/cards/:id', c.cardPackage);
router.get('/cards/:id/front.png', c.cardFrontPng);
router.get('/cards/:id/back.png', c.cardBackPng);
router.get('/cards/:id/qr.png', c.cardQrPng);
router.get('/cards/:id/barcode.png', c.cardBarcodePng);
router.post('/cards/:id/reveal', giftCardRedemptionLimiter, c.revealCardCredentials);
router.post('/cards/:id/redeem-to-wallet', giftCardRedemptionLimiter, c.redeemToWallet);
router.post('/redeem-code-to-wallet', giftCardRedemptionLimiter, c.redeemCodeToWallet);
router.post('/claim', giftCardRedemptionLimiter, c.claim);
router.get('/orders/:orderId', c.purchaseByOrder);
router.get('/orders/:orderId/receipt', c.orderReceipt);

export { router as giftCardStoreRoutes };
