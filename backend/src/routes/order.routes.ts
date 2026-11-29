import { Router } from 'express';
import * as orderController from '../controllers/order.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate);

// Customer/Vendor: create and view orders
router.post('/', orderController.createOrder);
router.get('/', orderController.listOrders);
router.get('/:id/receipt', orderController.getOrderReceipt);
router.post('/:id/cancel', orderController.cancelOrder);
router.post('/:id/confirm-delivery', orderController.confirmOrderDelivery);
router.get('/:id', orderController.getOrder);

// Vendor/Admin: update order status
router.put(
  '/:id/status',
  requireRoles('VENDOR', 'ADMIN', 'SUPER_ADMIN'),
  orderController.updateOrderStatus
);

export { router as orderRoutes };
