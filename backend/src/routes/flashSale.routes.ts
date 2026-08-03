import { Router } from 'express';
import * as flashSaleController from '../controllers/flashSale.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public: active flash deals
router.get('/', flashSaleController.listFlashSales);

// Vendor: manage flash sales on own products
router.post('/', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), flashSaleController.createFlashSale);
router.delete('/:productId', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), flashSaleController.stopFlashSale);

export { router as flashSaleRoutes };
