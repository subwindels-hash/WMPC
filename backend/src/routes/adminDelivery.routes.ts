import { Router } from 'express';
import * as adminDeliveryController from '../controllers/adminDelivery.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

// ---- Read-only operational surfaces: ADMIN and SUPER_ADMIN ----
const adminOnly = requireRoles('ADMIN', 'SUPER_ADMIN');
// ---- Sensitive configuration (provider credentials, enable/disable,
//      platform-wide policy): SUPER_ADMIN only, per WMPC permission doctrine.
const superAdminOnly = requireRoles('SUPER_ADMIN');

router.get('/dashboard', adminOnly, adminDeliveryController.dashboard);
router.get('/shipments', adminOnly, adminDeliveryController.listShipments);
router.get('/exceptions', adminOnly, adminDeliveryController.listShipments);
router.get('/audit', adminOnly, adminDeliveryController.auditTrail);
router.get('/webhooks/health', adminOnly, adminDeliveryController.webhookHealth);
router.get('/billing', adminOnly, adminDeliveryController.listBilling);
router.get('/returns', adminOnly, adminDeliveryController.listReturns);

router.post('/shipments/:shipmentId/sync', adminOnly, adminDeliveryController.syncShipment);
router.post('/shipments/:shipmentId/cancel', adminOnly, adminDeliveryController.cancelShipment);
router.post('/shipments/:shipmentId/ready-for-pickup', adminOnly, adminDeliveryController.markReadyForPickup);
router.post('/exceptions/:exceptionId/resolve', adminOnly, adminDeliveryController.resolveException);
router.post('/sweeps/deadlines', adminOnly, adminDeliveryController.sweepDeadlines);
router.post('/sweeps/uncollected', adminOnly, adminDeliveryController.sweepUncollected);

// Provider configuration
router.get('/providers', adminOnly, adminDeliveryController.listProviders);
router.get('/providers/:providerId/readiness', adminOnly, adminDeliveryController.providerReadiness);
router.post('/providers', superAdminOnly, adminDeliveryController.createProvider);
router.patch('/providers/:providerId', superAdminOnly, adminDeliveryController.updateProvider);

// Zones + pricing rules (commercial configuration)
router.get('/zones', adminOnly, adminDeliveryController.listZones);
router.post('/zones', superAdminOnly, adminDeliveryController.upsertZone);
router.get('/pricing-rules', adminOnly, adminDeliveryController.listRules);
router.post('/pricing-rules', superAdminOnly, adminDeliveryController.upsertRule);

// Platform delivery policy
router.get('/policy', adminOnly, adminDeliveryController.getPolicy);
router.patch('/policy', superAdminOnly, adminDeliveryController.updatePolicy);

// Pickup network
router.get('/pickup-locations', adminOnly, adminDeliveryController.listPickupLocations);
router.post('/pickup-locations', superAdminOnly, adminDeliveryController.createPickupLocation);
// Verifying a point is what makes it PROMISABLE to customers, so it uses the
// verification permission rather than the broad operational one.
router.post('/pickup-locations/:locationId/verify', adminOnly, adminDeliveryController.verifyPickupLocation);
router.post('/pickup-locations/:locationId/suspend', adminOnly, adminDeliveryController.suspendPickupLocation);

// Provider invoices + reconciliation
router.post('/billing/invoices', adminOnly, adminDeliveryController.recordInvoice);
router.post('/billing/:billingId/reconcile', adminOnly, adminDeliveryController.reconcileBilling);

export { router as adminDeliveryRoutes };
