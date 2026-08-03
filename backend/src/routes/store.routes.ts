import { Router } from 'express';
import * as vendorStoreController from '../controllers/vendorStore.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// All store-settings routes require an authenticated vendor (ownership is
// enforced inside the service — a vendor can only touch their own settings).
router.use(authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'));

router.get('/settings', vendorStoreController.getStoreSettings);
router.put('/settings', vendorStoreController.updateStoreSettings);
router.get('/settings/:category', vendorStoreController.getStoreSettingsCategory);
router.put('/settings/:category', vendorStoreController.updateStoreSettingsCategory);

export { router as storeRoutes };
