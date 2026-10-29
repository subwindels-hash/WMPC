import { Router } from 'express';
import * as vendorDeliveryController from '../controllers/vendorDelivery.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Every vendor route is VENDOR-scoped (an admin needing vendor actions uses
// the admin surface). Cross-vendor access is refused in the service layer.
router.use(authenticate, requireRoles('VENDOR'));

router.get('/orders', vendorDeliveryController.listFulfilments);
router.get('/performance', vendorDeliveryController.performance);
// Cross-vendor reads are refused inside lifecycle.listOrderShipments.
router.get('/orders/:orderId/tracking', vendorDeliveryController.orderTracking);

router.post('/orders/:groupId/accept', vendorDeliveryController.acceptOrder);
router.post('/orders/:groupId/reject', vendorDeliveryController.rejectOrder);
router.post('/orders/:groupId/prepared', vendorDeliveryController.markPrepared);
router.post('/orders/:groupId/ready', vendorDeliveryController.markReady);
router.post('/orders/:groupId/dispatch', vendorDeliveryController.dispatch);

router.get('/shipments/:shipmentId', vendorDeliveryController.shipmentDetail);
router.post('/shipments/:shipmentId/waybill', vendorDeliveryController.recordWaybill);
router.get('/shipments/:shipmentId/label', vendorDeliveryController.label);
router.post('/shipments/:shipmentId/cancel', vendorDeliveryController.cancelShipment);
router.post('/shipments/:shipmentId/exceptions', vendorDeliveryController.raiseException);
router.post('/exceptions/:exceptionId/resolve', vendorDeliveryController.resolveException);
router.get('/track/:trackingNumber', vendorDeliveryController.trackByNumber);

router.get('/returns', vendorDeliveryController.listReturns);
router.post('/returns/:returnId/arrange', vendorDeliveryController.arrangeReturn);
router.post('/returns/:returnId/receive', vendorDeliveryController.receiveReturn);
router.post('/returns/:returnId/inspect', vendorDeliveryController.inspectReturn);

export { router as vendorDeliveryRoutes };
