import { Router } from 'express';
import * as shipmentController from '../controllers/shipment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';

const router = Router();

// Public tracking
router.get('/track/:trackingNumber', shipmentController.track);
router.get('/:id', shipmentController.getShipment);

// Customer / vendor
router.get('/order/:orderId', authenticate, shipmentController.getByOrder);

// Vendor
router.post('/', authenticate, requirePermission('orders', 'update'), shipmentController.createShipment);
router.post('/:id/assign', authenticate, requirePermission('orders', 'update'), shipmentController.assignDriver);
router.get('/vendor/all', authenticate, requirePermission('orders', 'read'), shipmentController.vendorShipments);

// Delivery staff
router.get('/driver/jobs', authenticate, shipmentController.deliveryJobs);
router.put('/:id/status', authenticate, shipmentController.updateStatus);
router.post('/:id/proof', authenticate, shipmentController.uploadProof);

export { router as shipmentRoutes };
