// ============================================================
// WMPC Flight Booking Platform — admin routes (/api/v1/admin/flights)
//
// Permission doctrine (matches the delivery admin surface):
//   ADMIN        — operational reads, booking recovery, refund decisions,
//                  reconciliation and reporting.
//   SUPER_ADMIN  — supplier configuration, credentials, markup policy.
// ============================================================

import { Router } from 'express';
import * as controller from '../controllers/adminFlight.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

const adminOnly = requireRoles('ADMIN', 'SUPER_ADMIN');
const superAdminOnly = requireRoles('SUPER_ADMIN');

router.get('/dashboard', adminOnly, controller.dashboard);
router.get('/bookings', adminOnly, controller.listBookings);
router.get('/bookings/:bookingRef', adminOnly, controller.getBooking);
router.post('/bookings/:bookingRef/retry', adminOnly, controller.retryFulfilment);
router.post('/bookings/:bookingRef/tickets', adminOnly, controller.recordTickets);

router.get('/requests', adminOnly, controller.listRefundRequests);
router.post('/requests/:requestId/decision', adminOnly, controller.decideRefund);
router.post('/requests/:requestId/complete-refund', adminOnly, controller.completeRefund);

router.get('/suppliers', adminOnly, controller.listSuppliers);
router.get('/adapters', adminOnly, controller.supplierAdapterCatalogue);
router.patch('/suppliers/:code', superAdminOnly, controller.updateSupplier);
router.put('/suppliers/:code/credentials', superAdminOnly, controller.saveCredentials);
router.post('/suppliers/:code/test', adminOnly, controller.testConnection);
router.post('/suppliers/:code/verify', superAdminOnly, controller.probeCoverage);

router.post('/payments/reconcile', adminOnly, controller.reconcilePendingPayments);
router.get('/transactions', adminOnly, controller.listSupplierTransactions);
router.post('/transactions/:transactionId/reconcile', adminOnly, controller.reconcileTransaction);

router.get('/reports/revenue', adminOnly, controller.revenueReport);
router.get('/reports/failures', adminOnly, controller.failureReport);

router.get('/markup-rules', adminOnly, controller.listMarkupRules);
router.post('/markup-rules', superAdminOnly, controller.createMarkupRule);
router.patch('/markup-rules/:ruleId', superAdminOnly, controller.updateMarkupRule);
router.delete('/markup-rules/:ruleId', superAdminOnly, controller.deleteMarkupRule);

export { router as adminFlightRoutes };
