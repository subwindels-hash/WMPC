import { Router } from 'express';
import * as monetizationController from '../controllers/monetization.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public reads (storefront)
// optionalAuthenticate so signed-in customers get audience-targeted banners
// while guests still see the public (ALL/GUESTS) inventory.
router.get('/banners', optionalAuthenticate, monetizationController.listBanners);
router.get('/featured', monetizationController.listFeatured);

// Vendor: feature own product
router.post('/featured/quote', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), monetizationController.quoteFeatured);
router.post('/featured', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), monetizationController.createFeatured);

// Admin: banner management
router.get('/admin/banners', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), monetizationController.adminListBanners);
router.post('/admin/banners', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), monetizationController.createBanner);
router.put('/admin/banners/:id', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), monetizationController.updateBanner);
router.delete('/admin/banners/:id', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), monetizationController.deleteBanner);

export { router as monetizationRoutes };
