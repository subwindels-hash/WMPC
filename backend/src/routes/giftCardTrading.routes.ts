import { Router } from 'express';
import * as c from '../controllers/giftCardTrading.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { giftCardRedemptionLimiter } from '../middleware/rateLimit.middleware.js';
import { guardSupportSession } from '../middleware/security.middleware.js';

const router = Router();

// Provider callbacks are intentionally public at the HTTP-auth layer because
// providers cannot hold WMPC JWTs. Each endpoint is protected by strict raw-body
// signature validation, timestamp replay window, event-id uniqueness, and
// idempotent state processing in the service.
router.post('/webhooks/providers/:provider', c.providerWebhook);
router.post('/webhooks/payouts/:gateway', c.payoutWebhook);

router.use(authenticate);

// Customer Gift Card Trading
router.get('/products', c.products);
router.post('/quotes', giftCardRedemptionLimiter, c.createQuote);
router.post('/redemptions', giftCardRedemptionLimiter, c.submitRedemption);
router.get('/redemptions', c.myRedemptions);
router.get('/redemptions/:id', c.myRedemption);

// Verified bank accounts and withdrawals reuse WMPC Wallet + WalletLedger.
router.get('/payouts/banks', c.banks);
router.get('/payouts/bank-accounts', c.myBankAccounts);
// Session 40 — a payout destination can never be added or changed while an
// administrator holds an account-assistance session.
router.post(
  '/payouts/bank-accounts',
  giftCardRedemptionLimiter,
  guardSupportSession('CHANGE_PAYOUT_DESTINATION'),
  c.addBankAccount,
);
router.get('/payouts/withdrawability', c.myWithdrawability);
router.get('/payouts/withdrawals', c.myWithdrawals);
router.post(
  '/payouts/withdrawals',
  giftCardRedemptionLimiter,
  guardSupportSession('INITIATE_WITHDRAWAL'),
  c.initiateWithdrawal,
);
router.post('/payouts/withdrawals/:id/verify', giftCardRedemptionLimiter, c.verifyWithdrawal);

// Admin and Super Admin management; backend role gate is the security boundary.
const admin = Router();
admin.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));
admin.get('/providers', c.adminProviders);
admin.post('/providers', requireRoles('SUPER_ADMIN'), c.adminSaveProvider);
admin.patch('/providers/:id', requireRoles('SUPER_ADMIN'), c.adminSaveProvider);
admin.put('/providers/:id/secrets', requireRoles('SUPER_ADMIN'), c.adminProviderSecrets);
admin.post('/providers/:id/test', requireRoles('SUPER_ADMIN'), c.adminTestProvider);
admin.post('/providers/:id/sync', requireRoles('SUPER_ADMIN'), c.adminSyncProvider);
admin.get('/products', c.adminProducts);
admin.post('/products', requireRoles('SUPER_ADMIN'), c.adminUpsertProduct);
admin.patch('/products/:id', requireRoles('SUPER_ADMIN'), c.adminUpsertProduct);
admin.get('/redemptions', c.adminRedemptions);
admin.post('/redemptions/:id/transition', c.adminTransition);
admin.get('/reconciliation', c.adminReconciliation);
admin.post('/reconciliation/run', requireRoles('SUPER_ADMIN'), c.adminReconciliation);
admin.get('/payouts/withdrawals', c.adminWithdrawals);
admin.post('/payouts/reconciliation/run', requireRoles('SUPER_ADMIN'), c.adminReconcileWithdrawals);

// Session 39 — instant redemption & withdrawal operations. Reading the policy
// and the queues is a finance-oversight action; changing money-movement rules
// is restricted to SUPER_ADMIN and audited.
admin.get('/withdrawal-policy', requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminWithdrawalPolicy);
admin.put('/withdrawal-policy', requireRoles('SUPER_ADMIN'), c.adminSaveWithdrawalPolicy);
admin.post('/withdrawals/pause', requireRoles('SUPER_ADMIN'), c.adminWithdrawalPause);
admin.get('/withdrawals/summary', requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminWithdrawalSummary);
admin.get('/withdrawals/queue', requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminWithdrawalQueue);
admin.post('/withdrawals/:id/review', requireRoles('SUPER_ADMIN', 'ADMIN'), c.adminReviewWithdrawal);
admin.post('/withdrawals/:id/retry', requireRoles('SUPER_ADMIN'), c.adminRetryWithdrawal);
admin.post('/withdrawals/process-now', requireRoles('SUPER_ADMIN'), c.adminProcessWithdrawals);
router.use('/admin', admin);

export { router as giftCardTradingRoutes };
