import { Router } from 'express';
import * as c from '../controllers/privateSecurity.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

/**
 * Private Security Hire — regulated Professional Services category.
 *
 * Discovery reads are public but only ever surface providers whose licence
 * verification is APPROVED and unexpired in a launched country. Every
 * mutation is authenticated; provider verification review, country policy
 * and report handling are ADMIN/SUPER_ADMIN only and audited in the service.
 */
const router = Router();

// Public discovery
router.get('/catalog', c.catalog);
router.get('/providers', c.providers);
router.get('/providers/:vendorId', c.provider);
router.get('/listings', c.listings);

router.use(authenticate);

// Provider (vendor) self-service
router.get('/verification/me', c.myVerification);
router.post('/verification/apply', c.apply);
router.post('/verification/documents', c.addDocument);
router.delete('/verification/documents/:documentId', c.removeDocument);
router.put('/listings/:productId/detail', c.upsertListingDetail);
router.get('/vendor/open-requests', c.openRequests);
router.get('/vendor/quotes', c.myQuotes);
router.post('/requests/:requestId/quotes', c.submitQuote);
router.post('/quotes/:quoteId/withdraw', c.withdrawQuote);

// Customer hire requests + quotes
router.post('/requests', c.createRequest);
router.get('/requests/mine', c.myRequests);
router.get('/requests/:requestId', optionalAuthenticate, c.getRequest);
router.post('/requests/:requestId/cancel', c.cancelRequest);
router.post('/quotes/:quoteId/reject', c.rejectQuote);
router.post('/quotes/:quoteId/accept', c.acceptQuote);

// Assignments (booking lifecycle bound to the existing order/escrow rails)
router.get('/assignments/mine', c.myAssignments);
router.post('/assignments/:assignmentId/start', c.startAssignment);
router.post('/assignments/:assignmentId/claim-completion', c.claimCompletion);
router.post('/assignments/:assignmentId/reject-claim', c.rejectClaim);
router.post('/assignments/:assignmentId/confirm-completion', c.confirmCompletion);
router.post('/assignments/:assignmentId/cancel', c.cancelAssignment);
router.post('/assignments/:assignmentId/dispute', c.disputeAssignment);

// Safety reporting (any signed-in user)
router.post('/reports', c.reportProvider);

// Admin / Super Admin governance
router.get('/admin/policies', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminPolicies);
router.put('/admin/policies', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminUpsertPolicy);
router.get('/admin/verifications', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminVerifications);
router.get('/admin/verifications/:vendorId', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminVerification);
router.post('/admin/verifications/:vendorId/review', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminReviewVerification);
router.post('/admin/documents/:documentId/review', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminReviewDocument);
router.post('/admin/expire-sweep', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminExpireSweep);
router.get('/admin/assignments', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminAssignments);
router.get('/admin/requests', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminRequests);
router.get('/admin/reports', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminReports);
router.post('/admin/reports/:reportId/resolve', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminResolveReport);
router.get('/admin/analytics', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminAnalytics);

export { router as privateSecurityRoutes };
