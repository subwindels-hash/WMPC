import { Router } from 'express';
import * as foodController from '../controllers/food.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public: food vendors with an active menu (homepage quick-order rail + /food)
router.get('/vendors', foodController.listFoodVendors);

// Public: a vendor's food menu (store page)
router.get('/vendors/:vendorId/menu', foodController.getVendorMenu);

// Public: the vendor's contact card — published phone number + chat availability
router.get('/vendors/:vendorId/profile', foodController.getFoodVendorProfile);

// Authenticated shopper: request any dish, delivered to the vendor via chat
router.post('/vendors/:vendorId/requests', authenticate, foodController.createFoodRequest);

// Vendor-only: manage menus / categories / dishes + kitchen workflow
router.use(authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'));

router.get('/menus', foodController.listMyMenus);
router.post('/menus', foodController.createMenu);
router.post('/menu-categories', foodController.createMenuCategory);
router.post('/dishes', foodController.createDish);

router.get('/kitchen', foodController.listKitchenQueue);
router.put('/kitchen/:orderId/advance', foodController.advanceKitchenOrder);

export { router as foodRoutes };
