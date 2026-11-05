import { Router } from 'express';
import * as shipmentController from '../controllers/shipment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rateLimiter } from '../middleware/rateLimit.middleware.js';
import { requirePermission, requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public tracking
router.get('/track/:trackingNumber', rateLimiter, shipmentController.track);
router.get('/:id', authenticate, shipmentController.getShipment);

// Customer / vendor
router.get('/order/:orderId', authenticate, shipmentController.getByOrder);

// Vendor
router.post('/', authenticate, requirePermission('orders', 'update'), shipmentController.createShipment);
router.post('/:id/assign', authenticate, requirePermission('orders', 'update'), shipmentController.assignDriver);
router.get('/vendor/all', authenticate, requirePermission('orders', 'read'), shipmentController.vendorShipments);

// Delivery staff — the driver job list is a DELIVERY-role surface: other
// authenticated roles must not reach it at all (the service additionally
// scopes rows to shipments assigned to the caller).
router.get('/driver/jobs', authenticate, requireRoles('DELIVERY'), shipmentController.deliveryJobs);
router.put('/:id/status', authenticate, shipmentController.updateStatus);
router.post('/:id/proof', authenticate, shipmentController.uploadProof);

export { router as shipmentRoutes };
