import { Router } from 'express';
import * as monetizationController from '../controllers/monetization.controller.js';
import * as promoCarouselController from '../controllers/promoShoppingCarousel.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { imageUpload } from '../middleware/upload.middleware.js';

const router = Router();

// Public reads (storefront)
router.get('/banners', monetizationController.listBanners);
router.get('/featured', monetizationController.listFeatured);

// Vendor: feature own product
router.post('/featured/quote', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), monetizationController.quoteFeatured);
router.post('/featured', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), monetizationController.createFeatured);

// Promotional shopping carousel — WEB marketplace homepage only.
// The carousel is a `banner_ads` placement (HOMEPAGE_CAROUSEL), so these routes
// live with the rest of the promotional inventory rather than in a new module.
// Public read: active cards inside their window, in display order.
router.get('/promotions', promoCarouselController.listCards);

// Admin: banner management
router.get('/admin/banners', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), monetizationController.adminListBanners);
router.post('/admin/banners', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), monetizationController.createBanner);
router.delete('/admin/banners/:id', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), monetizationController.deleteBanner);

// Admin: promotional carousel cards (create / edit / remove / reorder / preview).
// Literal paths are registered BEFORE '/:id' so they are never shadowed.
router.get('/admin/promotions', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'), promoCarouselController.adminListCards);
router.get('/admin/promotions/preview', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), promoCarouselController.previewCards);
router.post('/admin/promotions/media', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), imageUpload.single('file'), promoCarouselController.uploadCardImage);
router.put('/admin/promotions/order', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), promoCarouselController.reorderCards);
router.post('/admin/promotions', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), promoCarouselController.createCard);
router.put('/admin/promotions/:id', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), promoCarouselController.updateCard);
router.delete('/admin/promotions/:id', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), promoCarouselController.removeCard);

export { router as monetizationRoutes };
