import { Router } from 'express';
import * as c from '../controllers/catalog.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public reads
router.get('/brands', c.listBrands);
router.get('/brands/:id', c.getBrand);
router.get('/tags', c.listTags);
router.get('/tags/trending', c.trendingTags);
router.get('/collections', c.listCollections);
router.get('/media/:productId', c.listMedia);
router.get('/pricing/:productId', c.listPricingRules);
router.get('/pricing/:productId/final', c.finalPrice);
router.get('/approval/:productId/history', c.statusHistory);
router.get('/approval/pending', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), c.pendingReview);

// Vendor protected
router.use(authenticate);
router.post('/brands', requireRoles('ADMIN', 'SUPER_ADMIN', 'VENDOR'), c.createBrand);
router.put('/brands/:id', requireRoles('ADMIN', 'SUPER_ADMIN'), c.updateBrand);
router.delete('/brands/:id', requireRoles('ADMIN', 'SUPER_ADMIN'), c.deleteBrand);
router.post('/tags', c.createTag);
router.post('/collections', c.createCollection);
router.get('/inventory/:productId', c.getInventory);
router.post('/inventory/:productId/adjust', c.adjustInventory);
router.post('/media/:productId', c.addMedia);
router.get('/seo/:productId', c.getSeo);
router.put('/seo/:productId', c.updateSeo);
router.post('/pricing/:productId/rules', c.createPricingRule);
router.post('/approval/:productId/transition', c.transitionStatus);
router.post('/approval/:productId/admin', requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminApprove);

export { router as catalogRoutes };
