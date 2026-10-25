import express, { Router } from 'express';
import * as c from '../controllers/vendorPayout.controller.js';
import { captureRawBody } from '../middleware/rawBody.middleware.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

// ============================================================
// Session 38 — Automatic Vendor Payout routes
//
// Mounted at /api/v1/vendor-payouts.
//
// The provider webhook is mounted FIRST and is intentionally unauthenticated:
// bank rails cannot carry a WMPC JWT. Its authenticity comes from the adapter's
// signature verification (per-provider HMAC/shared secret), and every receipt is
// persisted before any settlement state is touched. Everything below
// `router.use(authenticate)` requires a real session.
//
// Operator surfaces (approve / release / retry / cancel / sweep / policy) are
// SUPER_ADMIN or ADMIN only. A vendor may read its own dashboard and payouts
// and confirm delivery/completion only as the ORDER CUSTOMER — never as the
// vendor, and never to change its own payout status.
// ============================================================

const router = Router();

// --- public: verified provider callbacks (signature-enforced in the adapter) ---
router.post('/webhooks/:provider', express.raw({ type: '*/*', limit: '2mb' }), captureRawBody, c.payoutWebhook);

router.use(authenticate);

// --- reads (vendor sees its own; admins see all) ---
router.get('/dashboard', c.dashboard);
router.get('/earnings', c.earnings);
router.get('/settlements', c.listSettlements);
router.get('/settlements/:id', c.settlementDetail);
router.get('/settlements/:id/ledger', requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'), c.settlementLedger);

// --- authenticated delivery / completion confirmations (customer or admin) ---
router.post('/orders/:orderId/confirm-delivery', c.deliveryConfirmation);
router.post('/orders/:orderId/confirm-completion', c.completionConfirmation);

// --- operator actions on a payout ---
router.post('/settlements/:id/approve', requireRoles('ADMIN', 'SUPER_ADMIN'), c.approve);
router.post('/settlements/:id/release', requireRoles('ADMIN', 'SUPER_ADMIN'), c.release);
router.post('/settlements/:id/retry', requireRoles('ADMIN', 'SUPER_ADMIN'), c.retry);
router.post('/settlements/:id/cancel', requireRoles('ADMIN', 'SUPER_ADMIN'), c.cancel);
// Holding money back needs a written reason and is audited; releasing it is the
// same authority that approved it in the first place.
router.post('/settlements/:id/hold', requireRoles('ADMIN', 'SUPER_ADMIN'), c.hold);
router.post('/settlements/:id/sync-funding', requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'), c.syncFunding);

// --- finance oversight (funding source, liabilities, unreconciled work) ---
router.get('/finance', requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'), c.financeDashboard);
router.get('/funding', requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'), c.fundingAccounts);
router.put('/funding/balance', requireRoles('SUPER_ADMIN'), c.setProviderBalance);
router.post('/reconcile', requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'), c.reconcile);

// --- engine operations (Super Admin) ---
router.post('/run-sweep', requireRoles('SUPER_ADMIN'), c.runSweep);
router.get('/policy', requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'), c.getPolicy);
router.put('/policy', requireRoles('SUPER_ADMIN'), c.updatePolicy);

export { router as vendorPayoutRoutes };
