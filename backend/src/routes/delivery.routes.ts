import { Router } from 'express';
import * as deliveryController from '../controllers/delivery.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rateLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

// ---- Public (no account required) ----
// Tracking number is the credential, exactly like the legacy /shipments/track.
router.get('/track/:trackingNumber', rateLimiter, deliveryController.trackShipment);
router.get('/pickup-points', deliveryController.pickupPoints);

// ---- Customer (authenticated) ----
router.use(authenticate);

// Delivery quotes + options for checkout. The fee shown at checkout is the
// amount stored on the quote this returns.
router.post('/quotes', deliveryController.createQuote);
router.post('/options', deliveryController.listOptions);
router.get('/quotes/:quoteRef', deliveryController.getQuote);

// Tracking / shipment reads
router.get('/orders/:orderId/tracking', deliveryController.trackOrder);
router.get('/orders/:orderId/shipments', deliveryController.orderShipments);
router.post('/shipments/:shipmentId/delivery-code', deliveryController.requestDeliveryCode);
// Handover confirmation: the customer's 6-digit code closes the delivery.
// Attempts are limited and audited in the service layer.
router.post('/shipments/:shipmentId/confirm-delivery', deliveryController.confirmDelivery);
// Signature / photo proof of delivery. The service restricts this to the
// assigned courier or an operator; a vendor can never call it successfully.
router.post('/shipments/:shipmentId/confirm-evidence', deliveryController.confirmDeliveryWithEvidence);
router.get('/pickup-parcels', deliveryController.myPickupParcels);

// Address book
router.get('/addresses', deliveryController.listAddresses);
router.post('/addresses', deliveryController.createAddress);
router.patch('/addresses/:id', deliveryController.updateAddress);
router.delete('/addresses/:id', deliveryController.deleteAddress);

// Returns / reverse logistics
router.get('/returns/eligibility/:orderId', deliveryController.returnEligibility);
router.post('/returns', deliveryController.requestReturn);
router.get('/returns', deliveryController.listReturns);
router.get('/returns/:id', deliveryController.getReturn);

export { router as deliveryRoutes };
