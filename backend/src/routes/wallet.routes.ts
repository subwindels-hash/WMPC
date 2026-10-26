import { Router } from 'express';
import * as walletController from '../controllers/wallet.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { giftCardRedemptionLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

router.use(authenticate);

// ---- User wallet routes ----
router.get('/', walletController.getMyWallet);
router.post('/fund', walletController.fundMyWallet);
router.post('/withdraw', walletController.withdraw);
router.get('/transactions', walletController.getTransactions);
// WMPC Gift Card → this account's wallet (code or owned card id).
router.post('/redeem-gift-card', giftCardRedemptionLimiter, walletController.redeemGiftCard);

// ---- Admin wallet routes ----
router.get(
  '/stats',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  walletController.getWalletStats
);
router.get(
  '/:userId',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  walletController.getUserWallet
);
router.post(
  '/:userId/freeze',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  walletController.freezeWallet
);
router.post(
  '/:userId/unfreeze',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  walletController.unfreezeWallet
);
// Session 2 Deep Batch 2 — balance reconciliation (drift report, read-only)
router.get(
  '/:userId/reconcile',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  walletController.reconcileUserWallet
);

export { router as walletRoutes };
